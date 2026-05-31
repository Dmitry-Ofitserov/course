from pydantic import BaseModel
from typing import List, Optional, Dict, Any

class UserProgressResponse(BaseModel):
    userProgress: Dict[str, Any]

class Task(BaseModel):
    task_id: int
    task_name: str
    variation_order: int
    variation_name: str
    level: int
    topic_order: int
    topic_name: str


class TaskListResponse(BaseModel):
    tasks: List[Task]

class Variation(BaseModel):
    task_id: int
    variation_order: int
    name: str

class VariationListResponse(BaseModel):
    variations: List[Variation]

class Topic(BaseModel):
    task_id: int
    variation_order: int
    level: int
    topic_order: int
    name: str

class TopicListResponse(BaseModel):
    topics: List[Topic]

class Problem(BaseModel):
    id: int
    problem_order: int

class ProblemListResponse(BaseModel):
    problems: List[Problem]

class Version(BaseModel):
    description: str
    answer: Optional[str] = None
    solution: Optional[str] = None

class VersionResponse(BaseModel):
    version: Version

class BatchRequest(BaseModel):
    problem_ids: List[int]

class SubmitRequest(BaseModel):
    attempt_position: int
    answer: List[str]
