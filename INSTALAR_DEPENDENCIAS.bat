@echo off
chcp 65001 >nul
title MAGNETICA | Instalacion de Dependencias
cd /d "%~dp0"

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [ERROR] Node.js no esta instalado. Descargue Node.js LTS desde https://nodejs.org/
  pause
  exit /b 1
)

echo Instalando dependencias locales de MAGNETICA...
call npm install
if %errorlevel% neq 0 (
  echo [ERROR] Fallo la instalacion de dependencias.
  pause
  exit /b 1
)

echo.
echo [OK] Dependencias instaladas correctamente. Ya puede ejecutar INICIAR_SIMULADOR.bat
pause
