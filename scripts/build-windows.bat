@echo off
setlocal enabledelayedexpansion

echo ==========================================================
echo   AFTER FREAM - Windows Native Build Launcher (MSVC)
echo ==========================================================

rem Optionally initialize Visual Studio 2022 Build Tools Developer Environment if present
set "VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
if exist "%VSWHERE%" (
  for /f "usebackq tokens=*" %%i in (`"%VSWHERE%" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath`) do (
    set "VSINSTALL=%%i"
  )
  if defined VSINSTALL (
    if exist "!VSINSTALL!\VC\Auxiliary\Build\vcvars64.bat" (
      call "!VSINSTALL!\VC\Auxiliary\Build\vcvars64.bat" >nul
    )
  )
)

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0build-windows.ps1"
if errorlevel 1 (
  echo.
  echo [ERROR] AFTER FREAM build failed. Review the log above.
  pause
  exit /b 1
)

echo.
echo [SUCCESS] AFTER FREAM installers are ready.
pause
endlocal
