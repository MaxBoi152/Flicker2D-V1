@echo off
setlocal DisableDelayedExpansion
pushd "%~dp0" || exit /b 1
set "CSC=%SystemRoot%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if not exist "%CSC%" set "CSC=%SystemRoot%\Microsoft.NET\Framework\v4.0.30319\csc.exe"
if not exist "%CSC%" (
  echo Windows .NET Framework 4.8 is required. See README.md for setup.
  goto failed
)
"%CSC%" /nologo /target:winexe /optimize+ /out:FlickerLauncher.exe /reference:System.Windows.Forms.dll /reference:System.Drawing.dll windows\Launcher.cs
if errorlevel 1 goto failed
if /i "%~1"=="--compile-only" goto done
start "" "FlickerLauncher.exe"
:done
popd
exit /b 0
:failed
echo Extract the whole ZIP to a writable folder and close any running launcher before retrying.
pause
popd
exit /b 1
