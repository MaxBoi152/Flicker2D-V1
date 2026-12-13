@echo off
setlocal DisableDelayedExpansion
pushd "%~dp0" || exit /b 1
set "GAME_BIN=flicker2d"
set "LINK_NAME=Flicker2D Demo"
set "GAME_ARGS=demo"
set "LOCK_FLAG=--locked"
where cargo.exe >nul 2>&1 || (
  echo Rust is required. Install Rust and the C++ build tools listed in README.md.
  goto failed
)
cargo.exe build --release %LOCK_FLAG% --bin "%GAME_BIN%" --target-dir target
if errorlevel 1 goto failed
set "GAME_EXE=%CD%\target\release\%GAME_BIN%.exe"
if not exist "%GAME_EXE%" (
  echo Expected Windows executable not found. Check your Cargo target settings.
  goto failed
)
echo Built "%GAME_EXE%"
powershell.exe -NoProfile -NonInteractive -Command ^
  "$ErrorActionPreference='Stop';" ^
  "$desktop=[Environment]::GetFolderPath('DesktopDirectory');" ^
  "if (!$desktop) {throw 'Desktop folder unavailable'};" ^
  "$path=Join-Path $desktop ($env:LINK_NAME+'.lnk');" ^
  "$shell=New-Object -ComObject WScript.Shell;" ^
  "$link=$shell.CreateShortcut($path);" ^
  "if ((Test-Path -LiteralPath $path) -and ($link.TargetPath -ne $env:GAME_EXE -or [string]$link.Arguments -ne [string]$env:GAME_ARGS)) {throw ('Another shortcut already exists: '+$path)};" ^
  "$link.TargetPath=$env:GAME_EXE; $link.WorkingDirectory=Split-Path -Parent $env:GAME_EXE;" ^
  "$link.Arguments=[string]$env:GAME_ARGS; $link.Save(); Write-Host ('Desktop shortcut: '+$path)"
if errorlevel 1 goto failed
popd
exit /b 0
:failed
popd
exit /b 1
