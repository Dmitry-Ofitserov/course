from pydantic import BaseModel, ConfigDict
from fastapi_users.schemas import CreateUpdateDictModel
from typing import List, Optional, Dict, Any
from datetime import datetime


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    login: str
    role: str
    is_active: bool
    is_superuser: bool
    is_verified: bool
    last_location: Optional[List[Optional[int]]] = None
    is_anonymous: bool = False


class PrivacyUpdate(BaseModel):
    is_anonymous: bool


class LastLocationUpdate(BaseModel):
    task_id: Optional[int] = None
    level: Optional[List[int]] = None


class PasswordChange(BaseModel):
    current_password: str
    new_password: str


class PasswordReset(BaseModel):
    new_password: str


class UserCreate(CreateUpdateDictModel):
    login: str
    password: str
    role: str = "student"
    is_active: Optional[bool] = True
    is_verified: Optional[bool] = True
    is_superuser: Optional[bool] = False


class UserUpdate(CreateUpdateDictModel):
    password: Optional[str] = None
    login: Optional[str] = None
    role: Optional[str] = None
    is_active: Optional[bool] = None
    is_verified: Optional[bool] = None
    is_superuser: Optional[bool] = None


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
    problem_ids: Optional[List[int]] = None
    user_id: Optional[int] = None
    task: Optional[int] = None
    variation: Optional[int] = None
    level: Optional[int] = None


class CodeSaveRequest(BaseModel):
    attempt_position: int
    code: str
    base_updated_at: datetime | None = None


class SolutionFilesUpdate(BaseModel):
    solution_type: str
    attempt_position: int
    files: List[str]


class HiddenUpdate(BaseModel):
    is_hidden: bool


class ContentUpdate(BaseModel):
    text: str
    answer: List[Any]
    solutions: Dict[str, List[Any]]
    files: List[str] = []
    session_uploads: Optional[Dict[str, List[str]]] = None


class ContentFilesCleanup(BaseModel):
    analytical: List[str] = []
    spreadsheet: List[str] = []
    condition: List[str] = []

class SubmitRequest(BaseModel):
    attempt_position: int
    answer: List[str]


class AttemptResetRequest(BaseModel):
    attempt_position: int
    student_id: int
