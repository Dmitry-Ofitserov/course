from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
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