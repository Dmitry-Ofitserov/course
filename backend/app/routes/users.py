from fastapi import APIRouter, HTTPException, Depends
from ..schemas import UserProgressResponse
from ..database import get_db
import asyncpg

router = APIRouter(prefix="/users", tags=["users"])

@router.get("/{user_id}/progress", response_model=UserProgressResponse)
async def read_user_progress(
    user_id: int,
    conn: asyncpg.Connection = Depends(get_db)
):
    tree_nodes = await conn.fetch("""
        SELECT id, parent_id, title, position
        FROM task_tree
        ORDER BY position, id
    """)
    if not tree_nodes:
        return {"userProgress": {"tasks": {}}}
    tree_nodes = dict((node['id'], node) for node in tree_nodes)
    print("tree_nodes length:", len(tree_nodes))

    progress_rows = await conn.fetch("""
        SELECT task_tree_id, progress, solved_attempt, last_attempts
        FROM user_progress
        WHERE user_id = $1
    """, user_id)
    progress_rows = dict((node["task_tree_id"], node) for node in progress_rows)
    print("progress_rows:", progress_rows)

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
            topics_dict[dict_key][topic["topic_id"]] = { "title": topic_names_dict[topic["topic_id"]], "problems": [] }
        topics_dict[dict_key][topic["topic_id"]]["problems"].append(topic["task_tree_id"])
    print("topics fetched:", topics_dict)

    task_nodes = [node for node in tree_nodes.values() if node['parent_id'] == None]
    variation_nodes = [node for node in tree_nodes.values() if node['parent_id'] != None and tree_nodes[node['parent_id']] in task_nodes]
    problem_nodes = dict((
        variation_node["id"], 
        sorted(
            [problem_node for problem_node in tree_nodes.values() if problem_node['parent_id'] != None and tree_nodes[problem_node['parent_id']]["id"] == variation_node["id"]],
            key = lambda x: x["position"]
        ))
        for variation_node in variation_nodes)
    print("task_nodes:", task_nodes, "\nvariation_nodes:", variation_nodes, "\nproblem_nodes:", problem_nodes)

    progress_dict = {}
    for task_node in task_nodes:
        task_key = task_node["position"]
        progress_dict[task_key] = {"variations": {}, "title": task_node["title"]}
    print("added tasks:", progress_dict)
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
            problem_dict = {
                "id": problem_node["id"], 
                "progress": progress_rows[problem_node["id"]]["progress"] if problem_node["id"] in progress_rows else 1,
                "solvedAttempt": progress_rows[problem_node["id"]]["solved_attempt"] if problem_node["id"] in progress_rows and progress_rows[problem_node["id"]]["solved_attempt"] != None else 0,
                "lastAttempts": progress_rows[problem_node["id"]]["last_attempts"] if problem_node["id"] in progress_rows and progress_rows[problem_node["id"]]["last_attempts"] != None else 0,
            }
            title = problem_node["title"]
            if title:
                if title.startswith("lvl"):
                    current_level = int(problem_node["title"][3])
                    is_control = False
                elif title == "control":
                    is_control = True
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
        print("sorted topics:", topics)

        current_level = int(progress_rows[variation_node["id"]]["progress"]) if variation_node["id"] in progress_rows else 0
        progress_dict[task_key]["variations"][variation_key] = {
            "title": variation_node["title"],
            "curlvl": current_level,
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
    print("added variations and problems + progress:", progress_dict)

    
    return {"userProgress": {"tasks": progress_dict}}