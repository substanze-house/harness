@echo off
REM SUBSTANZE - lanzador local de la copia aislada.
REM Node, pnpm y Rust viven fuera del repo (C:\SubstanzeHouse\tools y %USERPROFILE%\.cargo).
setlocal
set "PATH=C:\SubstanzeHouse\tools\node;C:\SubstanzeHouse\tools\pnpm;%USERPROFILE%\.cargo\bin;%PATH%"
cd /d "%~dp0"

if /i "%~1"=="install" (
  call pnpm.cmd install
  exit /b %errorlevel%
)
if /i "%~1"=="build" (
  call pnpm.cmd build
  exit /b %errorlevel%
)
if /i "%~1"=="web" (
  call pnpm.cmd dev
  exit /b %errorlevel%
)
if /i "%~1"=="tauri" (
  call pnpm.cmd tauri dev
  exit /b %errorlevel%
)
if /i "%~1"=="dist" (
  call pnpm.cmd tauri build
  exit /b %errorlevel%
)
if /i "%~1"=="test" (
  call pnpm.cmd exec tsx --test tests/*.test.ts
  exit /b %errorlevel%
)
if /i "%~1"=="cli" (
  node scripts\cli.mjs %2 %3 %4 %5
  exit /b %errorlevel%
)

rem Sin argumentos: lanzar el CLI (herramienta principal).
node scripts\cli.mjs %1 %2 %3 %4 %5
exit /b %errorlevel%
