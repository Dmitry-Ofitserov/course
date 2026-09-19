from fastapi import APIRouter, HTTPException, Depends, status
from fastapi_users import exceptions
from ..schemas import (
    UserProgressResponse, UserCreate, UserRead, LastLocationUpdate,
    PasswordChange, PasswordReset,
)
from ..database import get_db
from ..levels import pending_controls, raise_variation_level, real_level
from ..auth.backend import current_active_user, current_teacher
from ..auth.manager import get_user_manager, UserManager
from ..auth.models import User
from ..scoring import compute_scores
import asyncpg

router = APIRouter(prefix="/users", tags=["users"])


@router.get("/students")
async def list_students(
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    rows = await conn.fetch(
        "SELECT id, login FROM users WHERE role = 'student' ORDER BY login"
    )
    return {"students": [dict(row) for row in rows]}


@router.get("/leaderboard")
async def leaderboard(
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    students = await conn.fetch(
        "SELECT id, login FROM users WHERE role = 'student' ORDER BY login"
    )
    subs = await conn.fetch(
        "SELECT user_id, MAX(submission_time) AS last_submission FROM user_solutions GROUP BY user_id"
    )
    last_map = {row["user_id"]: row["last_submission"] for row in subs}

    entries = []
    for student in students:
        progress = await _compute_user_progress(conn, student["id"])
        primary, secondary = compute_scores(progress["userProgress"]["tasks"])
        entries.append({
            "id": student["id"],
            "login": student["login"],
            "primaryScore": primary,
            "secondaryScore": secondary,
            "lastSubmission": last_map.get(student["id"]),
        })

    entries.sort(key=lambda e: (e["primaryScore"], e["secondaryScore"]), reverse=True)
    return {"leaderboard": entries}


@router.patch("/me/last-location")
async def update_last_location(
    payload: LastLocationUpdate,
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    if payload.task_id is None and payload.level is None:
        return {"status": "ok"}

    current = await conn.fetchval(
        "SELECT last_location FROM users WHERE id = $1", user.id
    )
    loc = list(current) if current is not None else []
    while len(loc) < 5:
        loc.append(None)

    if payload.task_id is not None:
        loc[0] = payload.task_id
    if payload.level is not None and len(payload.level) == 4:
        loc[1], loc[2], loc[3], loc[4] = payload.level

    await conn.execute(
        "UPDATE users SET last_location = $1::int[] WHERE id = $2", loc, user.id
    )
    return {"status": "ok"}


@router.post("", response_model=UserRead, status_code=status.HTTP_201_CREATED)
@router.post("/", response_model=UserRead, status_code=status.HTTP_201_CREATED)
async def create_student(
    user_create: UserCreate,
    teacher: User = Depends(current_teacher),
    user_manager=Depends(get_user_manager),
):
    user_create.role = "student"
    user_create.is_superuser = False
    try:
        created = await user_manager.create(user_create, safe=True)
    except exceptions.UserAlreadyExists:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Пользователь с таким логином уже существует",
        )
    return created


@router.patch("/me/password")
async def change_my_password(
    payload: PasswordChange,
    user: User = Depends(current_active_user),
    user_manager: UserManager = Depends(get_user_manager),
    conn: asyncpg.Connection = Depends(get_db),
):
    verified, _ = user_manager.password_helper.verify_and_update(
        payload.current_password, user.hashed_password
    )
    if not verified:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Неверный текущий пароль",
        )
    hashed = user_manager.password_helper.hash(payload.new_password)
    await conn.execute("UPDATE users SET password = $1 WHERE id = $2", hashed, user.id)
    return {"status": "ok"}


@router.patch("/{user_id}/password")
async def reset_student_password(
    user_id: int,
    payload: PasswordReset,
    teacher: User = Depends(current_teacher),
    user_manager: UserManager = Depends(get_user_manager),
    conn: asyncpg.Connection = Depends(get_db),
):
    target = await conn.fetchrow("SELECT role FROM users WHERE id = $1", user_id)
    if target is None or target["role"] != "student":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ученик не найден")
    hashed = user_manager.password_helper.hash(payload.new_password)
    await conn.execute("UPDATE users SET password = $1 WHERE id = $2", hashed, user_id)
    return {"status": "ok"}


@router.get("/me/progress", response_model=UserProgressResponse)
async def read_my_progress(
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    return await _compute_user_progress(conn, user.id, user.role == "teacher")


@router.get("/{user_id}/progress", response_model=UserProgressResponse)
async def read_user_progress(
    user_id: int,
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db)
):
    if user.id != user_id and user.role != "teacher":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Доступ запрещён")
    return await _compute_user_progress(conn, user_id, user.role == "teacher")


async def _compute_user_progress(conn: asyncpg.Connection, user_id: int, include_hidden: bool = False):
    tree_nodes = await conn.fetch("""
        SELECT id, parent_id, title, position, is_hidden
        FROM task_tree
        ORDER BY position, id
    """)
    if not tree_nodes:
        return {"userProgress": {"tasks": {}}}
    tree_nodes = dict((node['id'], node) for node in tree_nodes)

    progress_rows = await conn.fetch("""
        SELECT task_tree_id, progress, solved_attempt, last_attempts
        FROM user_progress
        WHERE user_id = $1
    """, user_id)
    progress_rows = dict((node["task_tree_id"], node) for node in progress_rows)

    topics_rows = await conn.fetch("""
        SELECT id, title
        FROM topics
        ORDER BY id
    """)
    topics_has_task_tree_rows = await conn.fetch('''
        SELECT topic_id, task_tree_id
        FROM topics_has_task_tree 
        ORDER BY topic_id, task_tree_id
    ''')
    topic_names_dict = dict((row['id'], row["title"]) for row in topics_rows)
    topics_dict = {}
    for topic in topics_has_task_tree_rows:
        problem = tree_nodes[topic["task_tree_id"]]
        variation = tree_nodes[problem["parent_id"]]
        task = tree_nodes[variation["parent_id"]]
        dict_key = f"{task["position"]} {variation["position"]}"
        if dict_key not in topics_dict:
            topics_dict[dict_key] = {}
        if topic["topic_id"] not in topics_dict[dict_key]:
            topics_dict[dict_key][topic["topic_id"]] = { "id": topic["topic_id"], "title": topic_names_dict[topic["topic_id"]], "problems": [] }
        topics_dict[dict_key][topic["topic_id"]]["problems"].append(topic["task_tree_id"])

    task_nodes = [node for node in tree_nodes.values() if node['parent_id'] == None]
    variation_nodes = [node for node in tree_nodes.values()
                       if node['parent_id'] != None and tree_nodes[node['parent_id']] in task_nodes
                       and (include_hidden or not node["is_hidden"])]
    problem_nodes = dict((
        variation_node["id"], 
        sorted(
            [problem_node for problem_node in tree_nodes.values() if problem_node['parent_id'] != None and tree_nodes[problem_node['parent_id']]["id"] == variation_node["id"]],
            key = lambda x: x["position"]
        ))
        for variation_node in variation_nodes)

    progress_dict = {}
    for task_node in task_nodes:
        task_key = task_node["position"]
        progress_dict[task_key] = {"variations": {}, "title": task_node["title"]}
    for variation_node in variation_nodes:
        variation_key = variation_node['position']
        task_key = tree_nodes[variation_node["parent_id"]]["position"]
        problems = [[], [], []]
        controls = [[], [], []]
        topics = [[], [], []]
        current_level = 1
        is_control = False
        dict_key = f"{task_key} {variation_key}"

        for problem_node in problem_nodes[variation_node['id']]:
            title = problem_node["title"]
            if title:
                if title.startswith("lvl"):
                    current_level = int(problem_node["title"][3])
                    is_control = False
                elif title == "control":
                    is_control = True
            if not include_hidden and problem_node["is_hidden"]:
                continue
            problem_dict = {
                "id": problem_node["id"],
                "is_hidden": problem_node["is_hidden"],
                "progress": progress_rows[problem_node["id"]]["progress"] if problem_node["id"] in progress_rows else 1,
                "solvedAttempt": progress_rows[problem_node["id"]]["solved_attempt"] if problem_node["id"] in progress_rows and progress_rows[problem_node["id"]]["solved_attempt"] != None else 0,
                "lastAttempts": progress_rows[problem_node["id"]]["last_attempts"] if problem_node["id"] in progress_rows and progress_rows[problem_node["id"]]["last_attempts"] != None else 0,
            }
            if not is_control:
                problems[current_level-1].append(problem_dict)
            else:
                controls[current_level-1].append(problem_dict)
        
        if dict_key in topics_dict:
            for topic_id, topic in topics_dict[dict_key].items():
                topic_problems = topic["problems"]
                for topic_problem in topic_problems:
                    if topic_problem in [p["id"] for p in problems[0]]:
                        topics[0].append(topic)
                        break
                    elif topic_problem in [p["id"] for p in problems[1]]:
                        topics[1].append(topic)
                        break
                    elif topic_problem in [p["id"] for p in problems[2]]:
                        topics[2].append(topic)
                        break
            for level_idx in range(3):
                if topics[level_idx]:
                    level_problem_ids = {p["id"] for p in problems[level_idx]}
                    topics[level_idx].sort(key=lambda topic: (
                        min(tree_nodes[problem_id]["position"] 
                            for problem_id in topic["problems"] 
                            if problem_id in level_problem_ids),
                        max(tree_nodes[problem_id]["position"] 
                            for problem_id in topic["problems"] 
                            if problem_id in level_problem_ids)
                    ))

        stored_level = int(progress_rows[variation_node["id"]]["progress"]) if variation_node["id"] in progress_rows else 0
        visible_controls = [
            [control["solvedAttempt"] for control in level_controls if not control["is_hidden"]]
            for level_controls in controls
        ]
        actual_level = real_level(visible_controls)
        current_level = max(stored_level, actual_level)
        if actual_level > stored_level:
            await raise_variation_level(conn, user_id, variation_node["id"], actual_level)
        progress_dict[task_key]["variations"][variation_key] = {
            "id": variation_node["id"],
            "is_hidden": variation_node["is_hidden"],
            "title": variation_node["title"],
            "curlvl": current_level,
            "realLevel": actual_level,
            "pendingControls": pending_controls(visible_controls, current_level),
            "levels": {
                "lvl1": {
                    "problems": problems[0],
                    "controls": controls[0],
                    "topics": topics[0],
                },
                "lvl2": {
                    "problems": problems[1],
                    "controls": controls[1],
                    "topics": topics[1],
                },
                "lvl3": {
                    "problems": problems[2],
                    "controls": controls[2],
                    "topics": topics[2],
                },
            }
        }

    return {"userProgress": {"tasks": progress_dict}}