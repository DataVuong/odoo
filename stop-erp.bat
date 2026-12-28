@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo Dang tat Backend va Frontend...
taskkill /FI "WINDOWTITLE eq ERP Backend (4000)*" /T /F >nul 2>&1
taskkill /FI "WINDOWTITLE eq ERP Frontend (3000)*" /T /F >nul 2>&1

echo Dang dung PostgreSQL va Redis (Docker)...
docker compose down

echo Da dung toan bo he thong!
pause
