from typing import Any, Dict

from fastapi import APIRouter, Depends, HTTPException
import asyncpg

from ..schemas import BatchRequest, SubmitRequest
from ..database import get_db 

import json
from math import ceil
from datetime import datetime, timezone

router = APIRouter(prefix="/api/problems", tags=["problems"])

@router.post("/batch")
async def get_problems_batch(request: BatchRequest, conn: asyncpg.Connection = Depends(get_db)):
    if not request.problem_ids:
        return {"problems": {}}
    problem_attempts_rows = await conn.fetch(
        "SELECT id, content, task_tree_id, position FROM problem_variations WHERE task_tree_id = ANY($1::int[])",
        request.problem_ids
    )
    problem_attempts_ids = [attempt["id"] for attempt in problem_attempts_rows]
    problems_progress = await conn.fetch(
        "SELECT progress, task_tree_id FROM user_progress WHERE task_tree_id = ANY($1::int[]) AND user_id = 1",
        request.problem_ids,
    )
    attempts_solutions = await conn.fetch(
        "SELECT attempt_id, code, analytical, spreadsheet, answer, submission_time FROM user_solutions WHERE user_id = 1 AND attempt_id = ANY($1::int[])",
        problem_attempts_ids,
    )
    problems_progress = { problem["task_tree_id"]: problem["progress"] for problem in problems_progress }
    attempts_solutions = { attempt["attempt_id"]: attempt for attempt in attempts_solutions }

    problems = {}
    for row in problem_attempts_rows:
        problem_id = row["task_tree_id"]
        attempt_id = row["id"]
        position = row["position"]

        try:
            parsed_content = row["content"]
        except json.JSONDecodeError:
            parsed_content = {"text": row["content"]}

        problem_progress = problems_progress[problem_id]
        problem_progress = round(problem_progress) if problem_progress%1 >= 0.8 else problem_progress//1
        attempt_is_solved = problem_progress > position
        print("attempt_information:", problem_id, position, attempts_solutions[attempt_id] if attempt_id in attempts_solutions else [])
        attempt_solutions = {"analytical": attempts_solutions[attempt_id]["analytical"], "spreadsheet": attempts_solutions[attempt_id]["spreadsheet"], "code": attempts_solutions[attempt_id]["code"]} if attempt_id in attempts_solutions else {"analytical": [], "spreadsheet": [], "code": ""}

        variation = {
            "id": row["id"],
            "content": {
                "text": parsed_content["text"],
                "correctSolutions": {
                    "analytical": {
                        "len": len(parsed_content["solutions"].get("analytical", [])),
                        "content": parsed_content["solutions"].get("analytical", []) if attempt_is_solved else []
                    },
                    "spreadsheet": {
                        "len": len(parsed_content["solutions"].get("spreadsheet", [])),
                        "content": parsed_content["solutions"].get("spreadsheet", []) if attempt_is_solved else []
                    },
                    "code": {
                        "len": len(parsed_content["solutions"].get("code", [])),
                        "content": parsed_content["solutions"].get("code", []) if attempt_is_solved else []
                    },
                } if "solutions" in parsed_content  else {
                    "analytical": {
                        "len": 0,
                        "content": [],
                    },
                    "spreadsheet": {
                        "len": 0,
                        "content": [],
                    },
                    "code": {
                        "len": 0,
                        "content": [],
                    },
                },
                "userSolutions": attempt_solutions,
                "correctAnswer": parsed_content["answer"] if attempt_is_solved else [],
                "userAnswer": attempts_solutions[attempt_id]["answer"] if attempt_id in attempts_solutions else [],
                "submissionTime": attempts_solutions[attempt_id]["submission_time"] if attempt_id in attempts_solutions else None,

            }
        }

        if problem_id not in problems:
            problems[problem_id] = []

        while len(problems[problem_id]) < position:
            problems[problem_id].append(None)

        problems[problem_id][position-1] = variation 
    #print("all problems are ready to be fetched!", problems)
    return {"problems": problems}


@router.post("/{problem_id}/submit")
async def submit_problem_answer(
    problem_id: int,
    request: SubmitRequest, 
    conn: asyncpg.Connection = Depends(get_db)
):
    def compare_answers(user_answer: list[str], correct_answer: list) -> bool:
        if len(user_answer) != len(correct_answer):
            return False
        
        for x, y in zip(user_answer, correct_answer):
            try:
                if isinstance(y, int) and int(x.strip()) != y:
                    return False
                elif isinstance(y, str) and x.strip().lower() != y.strip().lower():
                    return False
            except ValueError:
                return False
        
        return True
    
    def format_solutions(solutions: Dict[str, Any]) -> Dict[str, Any]:
        formatted = {}
        for key, value in solutions.items():
            formatted[key] = {
                "len": len(value),
                "content": value
            }
        return formatted

    last_attempt_position = await conn.fetchval(
        "SELECT MAX(position) FROM problem_variations WHERE task_tree_id = $1",
        problem_id
    )
    submission_time = await conn.fetchval(
        "SELECT submission_time FROM user_solutions WHERE user_id = 1 AND attempt_id = $1",
        request.attempt_position
    )
    problem_progress_rows = await conn.fetchrow(
        "SELECT progress, solved_attempt, last_attempts FROM user_progress WHERE task_tree_id = $1 AND user_id = 1",
        problem_id
    )
    problem_progress = problem_progress_rows["progress"]
    problem_solved_attempt = problem_progress_rows["solved_attempt"]
    problem_last_attempts = problem_progress_rows["last_attempts"]
    content_json = await conn.fetchval(
        "SELECT content FROM problem_variations WHERE task_tree_id = $1 AND position = $2",
        problem_id, request.attempt_position
    )
    correct_answer = content_json["answer"]
    correct_solutions = content_json["solutions"]
    print("correct_answer:", correct_answer, "user_answer:", request.answer)
    print("problem_progress:", problem_progress, problem_solved_attempt, problem_last_attempts)
    if request.attempt_position != problem_progress or request.attempt_position > last_attempt_position:
        print("invalid attempt accessed!", request.attempt_position, problem_progress)
        return {
            "status": "wrong attempt", 
            "isCorrect": -1, 
            "submissionTime": submission_time,
        }
    
    if submission_time:
        time_since_last = datetime.now(timezone.utc) - submission_time
        if time_since_last.total_seconds() < 60:
            return {
                "status": "timeout",
                "is_correct": -1,
                "submissionTime": submission_time,
            }
    
    is_correct = None
    if compare_answers(request.answer, correct_answer):
        is_correct = 1
    elif request.attempt_position < last_attempt_position:
        is_correct = 0
    else:
        is_correct = 2

    if is_correct != 2: problem_progress += 1
    if is_correct == 1 and (problem_solved_attempt == 0 or problem_solved_attempt == None): problem_solved_attempt = problem_progress - 1
    if is_correct == 2: 
        if problem_last_attempts != None: 
            problem_last_attempts += 1
        else:
            problem_last_attempts = 1

    await conn.execute("""
        UPDATE user_progress
        SET progress = $1, solved_attempt = $2, last_attempts = $3
        WHERE user_id = 1 AND task_tree_id = $4            
    """, problem_progress, problem_solved_attempt, problem_last_attempts, problem_id)
    
    await conn.execute("""
        INSERT INTO user_solutions (user_id, attempt_id, answer, submission_time)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (user_id, attempt_id)
        DO UPDATE SET answer = $3, submission_time = $4
    """, 1, request.attempt_position, request.answer, datetime.now(timezone.utc))
    
    if is_correct == 1:
        print("answer is correct! Returning solutions and the answer")
        
        return { 
            "status": "successful",
            "isCorrect": 1, 
            "answer": correct_answer, 
            "solutions": format_solutions(correct_solutions),
            "submissionTime": submission_time,
        }
    elif is_correct == 0:
        print("answer is not correct! But it's not last so still returning correct answer and solutions")
        return {
            "status" : "successful",
            "isCorrect": 0,
            "answer": correct_answer,
            "solutions": format_solutions(correct_solutions),
            "submissionTime": submission_time,
        }
    else:
        print("answer is not correct! It's the last attempt so only sending status")
        return {
            "status": "successful",
            "isCorrect": 2,
            "submissionTime": submission_time,
        }

