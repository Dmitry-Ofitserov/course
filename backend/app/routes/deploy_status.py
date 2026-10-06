import json
import os
from pathlib import Path

from fastapi import APIRouter, Depends

from ..auth.backend import current_teacher
from ..auth.models import User

router = APIRouter(prefix="/api/deploy", tags=["deploy"])

STATUS_FILE = Path(os.getenv("DEPLOY_STATUS_FILE", "/app/deploy-status/status.json"))
FIELDS = ("state", "at", "release", "subject", "step", "message", "tail", "log")
STATES = {"ok", "failed", "rolled_back"}


def read_status(path: Path | None = None) -> dict | None:
    try:
        data = json.loads((path or STATUS_FILE).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    if not isinstance(data, dict) or data.get("state") not in STATES:
        return None
    return {key: data.get(key) for key in FIELDS}


@router.get("/status")
async def deploy_status(teacher: User = Depends(current_teacher)):
    return {"status": read_status()}
