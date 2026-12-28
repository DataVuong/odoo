@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo [1/4] Dang khoi dong PostgreSQL va Redis (Docker)...
docker compose up -d postgres redis
if errorlevel 1 (
  echo.
  echo [LOI] Khong ket noi duoc Docker. Hay mo Docker Desktop len truoc roi chay lai file nay!
  pause
  exit /b 1
)

echo [2/4] Dang mo Backend NestJS (port 4000)...
start "ERP Backend (4000)" cmd /k "pnpm.cmd --filter @erp/backend start:prod"

echo [3/4] Dang mo Frontend Next.js (port 3000)...
start "ERP Frontend (3000)" cmd /k "pnpm.cmd --filter @erp/frontend start"

echo [4/4] Cho he thong san sang va mo trinh duyet...
timeout /t 4 /nobreak >nul
start http://localhost:3000/login

echo.
echo Hoan tat! Tai khoan dang nhap: admin@erp.local / Admin@123456
echo De tat he thong, hay chay file stop-erp.bat
pause
