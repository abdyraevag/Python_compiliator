@echo off
title Python EDU IDE - Windows Setup
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0electron\build-windows.ps1"
if errorlevel 1 (
    echo.
    echo [ERROR] Setup failed. See the details above.
    pause
    exit /b 1
)
