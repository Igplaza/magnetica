@echo off
chcp 65001 >nul
title MAGNETICA | MRI Simulation Workstation
cd /d "%~dp0"

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [ERROR] Node.js no esta instalado. Descargue Node.js LTS desde https://nodejs.org/
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Primera ejecucion detectada. Instalando dependencias...
  call npm install
  if %errorlevel% neq 0 (
    echo [ERROR] No se pudieron instalar las dependencias.
    pause
    exit /b 1
  )
)

echo Iniciando MAGNETICA MRI Simulation Workstation en http://localhost:5173 ...
start "" cmd /c "timeout /t 3 /nobreak >nul && start http://localhost:5173"
call npm run dev -- --port 5173 --host 127.0.0.1
pause
