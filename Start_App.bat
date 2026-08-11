@echo off
title Smart Lost & Found Management System
echo ========================================================
echo   Starting Smart Lost & Found Management System
echo ========================================================
echo.
set PATH=C:\Program Files\nodejs;%PATH%
cd /d "%~dp0"
echo Opening browser at http://localhost:3000...
start http://localhost:3000
echo.
echo Server log output:
echo --------------------------------------------------------
npm start
pause
