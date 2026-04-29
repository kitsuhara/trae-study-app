import os
import uuid
from pathlib import Path

from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

from pdf_parser import pdf_to_markdown
from ai_service import generate_quiz

app = FastAPI(title="PDF智能出题小程序")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

_quizzes: dict = {}

FRONTEND_DIR = Path(__file__).parent.parent / "frontend"


@app.get("/")
async def index():
    return FileResponse(FRONTEND_DIR / "index.html")


@app.post("/api/upload")
async def upload_pdf(file: UploadFile = File(...)):
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="请上传PDF文件")

    content = await file.read()
    if len(content) > 50 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="文件大小不能超过50MB")

    try:
        markdown = pdf_to_markdown(content)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"PDF解析失败: {str(e)}")

    if not markdown.strip():
        raise HTTPException(status_code=400, detail="无法从PDF中提取文字内容")

    quiz_id = str(uuid.uuid4())
    _quizzes[quiz_id] = {"markdown": markdown, "questions": None}

    return {
        "quiz_id": quiz_id,
        "markdown": markdown,
        "char_count": len(markdown),
    }


@app.post("/api/generate/{quiz_id}")
async def generate_questions(quiz_id: str):
    if quiz_id not in _quizzes:
        raise HTTPException(status_code=404, detail="未找到该PDF记录，请重新上传")

    quiz = _quizzes[quiz_id]
    if not quiz["markdown"].strip():
        raise HTTPException(status_code=400, detail="PDF内容为空，无法生成题目")

    try:
        result = generate_quiz(quiz["markdown"])
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"AI生成题目失败: {str(e)}")

    questions = result.get("questions", [])
    if not questions:
        raise HTTPException(status_code=500, detail="AI未能生成有效题目，请重试")

    _quizzes[quiz_id]["questions"] = questions

    return {
        "quiz_id": quiz_id,
        "total": len(questions),
        "choice_count": sum(1 for q in questions if q.get("type") == "choice"),
        "judge_count": sum(1 for q in questions if q.get("type") == "judge"),
        "questions": questions,
    }


@app.get("/api/quiz/{quiz_id}")
async def get_quiz(quiz_id: str):
    if quiz_id not in _quizzes:
        raise HTTPException(status_code=404, detail="未找到该测验")
    return _quizzes[quiz_id]


app.mount("/", StaticFiles(directory=str(FRONTEND_DIR)), name="frontend")
