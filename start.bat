@echo off
REM QA-Академия — запуск на Windows: двойной клик по файлу
chcp 65001 >nul
cd /d "%~dp0"

where python >nul 2>nul
if errorlevel 1 (
  echo Не найден Python. Установите его с https://www.python.org/downloads/
  echo При установке отметьте галочку "Add Python to PATH".
  pause
  exit /b 1
)

echo Запускаю QA-Академию…
start "" http://localhost:8787
python server.py
pause
