@echo off
chcp 65001 >nul
echo ========================================
echo   PDF智能出题小程序 - 启动中...
echo ========================================
echo.
cd /d "%~dp0backend"
python -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload
pause
