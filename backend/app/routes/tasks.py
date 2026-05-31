from fastapi import APIRouter, HTTPException, Depends
from ..schemas import ProblemListResponse, TaskListResponse, TopicListResponse, VariationListResponse
from .. database import get_db
import asyncpg


router = APIRouter(prefix="/tasks", tags=["tasks"])

@router.get("/", response_model=TaskListResponse)
async def get_tasks(
    conn: asyncpg.Connection = Depends(get_db)
):
    tasks = await conn.fetch(
        '''SELECT tasks.id as task_id, tasks.name as task_name, variations.variation_order, variations.name as variation_name, topics.level, topic_order, topics.name as topic_name 
        FROM tasks 
        LEFT JOIN variations ON tasks.id = variations.task_id
        LEFT JOIN topics ON variations.task_id = topics.task_id AND variations.variation_order = topics.variation_order
        ORDER BY id'''
    )
    if not tasks:
        raise HTTPException(status_code=404, detail="No tasks found")
    tasks = [dict(task) for task in tasks]
    return {"tasks": tasks}

@router.get("{task_id}/variations/{variation_order}", response_model=VariationListResponse)
async def get_task_variations(
    task_id: int,
    conn: asyncpg.Connection = Depends(get_db)
):
    variations = await conn.fetchval(
        "SELECT * FROM variations WHERE task_id = $1",
        task_id
    )
    if not variations:
        raise HTTPException(status_code=404, detail="No variations found")
    return {"variations": variations}

@router.get("/{task_id}/topics", response_model=TopicListResponse)
async def get_task_topics(
    task_id: int,
    conn: asyncpg.Connection = Depends(get_db)
):
    topics = await conn.fetchval(
        "SELECT * FROM topics WHERE task_id = $1",
        task_id
    )
    if not topics:
        raise HTTPException(status_code=404, detail="No topics found")
    return {"topics": topics}
    
@router.get("/{task_id}/variations/{variation_order}/levels/{level}", response_model=ProblemListResponse)
async def get_task_level_problems(
    task_id: int,
    variation_order: int,
    level: int,
    conn: asyncpg.Connection = Depends(get_db)
):
    problems = await conn.fetchval(
        '''SELECT * FROM problems 
        WHERE task_id = $1 AND variation_order = $2 AND level = $3
        ORDER BY problem_order''',
        task_id, variation_order, level
    )
    if not problems:
        raise HTTPException(status_code=404, detail="No problems found")
    return {"problems": problems}




