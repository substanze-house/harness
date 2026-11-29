@echo off
:: Lanzador limpio para modo desarrollo de Substance (Depadua House).
:: Repone el PATH con las rutas de cargo/node/pnpm y arranca tauri:dev.
:: Pensado para ejecutarse desde el acceso directo del escritorio.

setlocal
cd /d "%~dp0"

set "PATH=%USERPROFILE%\.cargo\bin;%APPDATA%\npm;%ProgramFiles%\nodejs;%LOCALAPPDATA%\pnpm;%PATH%"

start "" pnpm tauri:dev

endlocal
