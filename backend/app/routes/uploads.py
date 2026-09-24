from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
import mimetypes
import os
from pathlib import Path


router = APIRouter(prefix="/uploads", tags=["uploads"])

UPLOADS_DIR = Path(__file__).parent.parent.parent / "uploads"

@router.get("/user-solutions/{login}/{filename}")
async def get_user_solution_file(login: str, filename: str):
    if any(bad in part for part in (login, filename) for bad in ("..", "/", "\\")):
        raise HTTPException(status_code=400, detail="Недопустимый путь")

    file_path = UPLOADS_DIR / "user-solutions" / login / filename
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Файл не найден")

    return FileResponse(file_path)


@router.get("/problems/{filename}")
async def get_problem_image(filename: str):
    if ".." in filename or "/" in filename:
        raise HTTPException(status_code=400, detail="Недопустимое имя файла")
    
    file_path = UPLOADS_DIR / "problems" / filename
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Изображение не найдено")
    
    return FileResponse(file_path)

CONDITION_MEDIA_TYPES = {
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".xls": "application/vnd.ms-excel",
    ".ods": "application/vnd.oasis.opendocument.spreadsheet",
    ".csv": "text/csv",
    ".txt": "text/plain",
    ".pdf": "application/pdf",
}


@router.get("/problem-files/{filename}")
async def get_problem_condition_file(filename: str, name: str | None = None):
    if ".." in filename or "/" in filename or "\\" in filename:
        raise HTTPException(status_code=400, detail="Недопустимое имя файла")

    file_path = UPLOADS_DIR / "problem-files" / filename
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Файл не найден")

    media_type = CONDITION_MEDIA_TYPES.get(Path(filename).suffix.lower(), "application/octet-stream")
    download_name = Path(name).name if name else filename
    return FileResponse(file_path, filename=download_name, media_type=media_type)


@router.get("/test-files/{filename}")
async def get_test_condition_file(filename: str, name: str | None = None):
    if ".." in filename or "/" in filename or "\\" in filename:
        raise HTTPException(status_code=400, detail="Недопустимое имя файла")

    file_path = UPLOADS_DIR / "test-files" / filename
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Файл не найден")

    extension = Path(filename).suffix.lower()
    media_type = CONDITION_MEDIA_TYPES.get(extension) or mimetypes.guess_type(filename)[0] or "application/octet-stream"
    if name is None:
        return FileResponse(file_path, media_type=media_type)
    return FileResponse(file_path, filename=Path(name).name or filename, media_type=media_type)


@router.get("/board/{filename}")
async def get_board_image(filename: str):
    if ".." in filename or "/" in filename or "\\" in filename:
        raise HTTPException(status_code=400, detail="Недопустимое имя файла")

    file_path = UPLOADS_DIR / "board" / filename
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Изображение не найдено")

    return FileResponse(file_path)


@router.get("/theory/{filename}")
async def get_theory_image(filename: str):
    if ".." in filename or "/" in filename or "\\" in filename:
        raise HTTPException(status_code=400, detail="Недопустимое имя файла")

    file_path = UPLOADS_DIR / "theory" / filename
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Изображение не найдено")

    return FileResponse(file_path)


@router.get("/tooltips/{filename}")
async def get_tooltip_image(filename: str):
    if ".." in filename or "/" in filename or "\\" in filename:
        raise HTTPException(status_code=400, detail="Недопустимое имя файла")

    file_path = UPLOADS_DIR / "tooltips" / filename
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Изображение не найдено")

    return FileResponse(file_path)


@router.get("/test-solutions/{solution_type}/{filename}")
async def get_test_solution_file(solution_type: str, filename: str):
    if ".." in filename or "/" in filename or "\\" in filename:
        raise HTTPException(status_code=400, detail="Недопустимое имя файла")
    if solution_type not in ("analytical", "spreadsheet"):
        raise HTTPException(status_code=400, detail="Недопустимый тип решения")

    file_path = UPLOADS_DIR / "test-solutions" / solution_type / filename
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Файл не найден")

    return FileResponse(file_path)


@router.get("/correct-solutions/{solution_type}/{filename}")
async def get_correct_solution_file(
    solution_type: str,  
    filename: str
):
    if ".." in filename or "/" in filename:
        raise HTTPException(status_code=400, detail="Недопустимое имя файла")
    
    if solution_type not in ["analytical", "spreadsheet"]:
        raise HTTPException(status_code=400, detail="Недопустимый тип решения")
    
    
    file_path = UPLOADS_DIR / "correct-solutions" / solution_type / filename
    
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Файл не найден")
    
    
    media_type = "application/octet-stream"
    if filename.endswith(('.jpg', '.jpeg', '.png', '.gif', '.webp')):
        media_type = "image/jpeg" if filename.endswith('.jpg') else "image/png"
    elif filename.endswith(('.xlsx', '.xls')):
        media_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    
    return FileResponse(
        file_path,
        filename=filename,  
        media_type=media_type
    )