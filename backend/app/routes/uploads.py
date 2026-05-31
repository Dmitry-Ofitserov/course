from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
import os
from pathlib import Path


router = APIRouter(prefix="/uploads", tags=["uploads"])

UPLOADS_DIR = Path(__file__).parent.parent.parent / "uploads"

@router.get("/problems/{filename}")
async def get_problem_image(filename: str):
    if ".." in filename or "/" in filename:
        raise HTTPException(status_code=400, detail="Invalid filename")
    
    file_path = UPLOADS_DIR / "problems" / filename
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Image not found")
    
    return FileResponse(file_path)

@router.get("/correct-solutions/{solution_type}/{filename}")
async def get_correct_solution_file(
    solution_type: str,  
    filename: str
):
    if ".." in filename or "/" in filename:
        raise HTTPException(status_code=400, detail="Invalid filename")
    
    if solution_type not in ["analytical", "spreadsheet"]:
        raise HTTPException(status_code=400, detail="Invalid solution type")
    
    
    file_path = UPLOADS_DIR / "correct-solutions" / solution_type / filename
    
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    
    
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