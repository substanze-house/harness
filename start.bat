@echo off
setlocal
cd /d "%~dp0"

echo.
echo ============================================
echo   Depadua House - one-click dev
echo ============================================
echo.

:: Pre-flight checks
where node >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js not found. Install from https://nodejs.org
    pause
    exit /b 1
)

where pnpm >nul 2>nul
if errorlevel 1 (
    echo [INFO] pnpm not found, installing v9...
    call npm install -g pnpm@9
    if errorlevel 1 (
        echo [ERROR] Could not install pnpm
        pause
        exit /b 1
    )
)

:: Ensure pnpm-workspace.yaml is valid
> pnpm-workspace.yaml echo packages:
>> pnpm-workspace.yaml echo   - "."

:: Ensure .npmrc allows esbuild
> .npmrc echo only-built-dependencies[]=esbuild

:: Ensure package.json has pnpm.onlyBuiltDependencies (it does in v5+)
findstr /c:"onlyBuiltDependencies" package.json >nul 2>nul
if errorlevel 1 (
    echo [WARN] package.json missing pnpm.onlyBuiltDependencies - the v5+ zip has it. If you see this, redownload.
)

:: Install deps
echo [1/2] Installing dependencies...
call pnpm install
if errorlevel 1 (
    echo.
    echo [ERROR] pnpm install failed. See above.
    pause
    exit /b 1
)

:: Run
echo.
echo [2/2] Starting Depadua House...
echo       First run takes 3-7 min (Rust compile).
echo.
call pnpm tauri:dev
if errorlevel 1 (
    echo.
    echo [ERROR] tauri:dev failed. See above.
    pause
    exit /b 1
)

echo.
echo ============================================
echo   tauri:dev finished. Press any key to close.
echo ============================================
pause >nul

endlocal
