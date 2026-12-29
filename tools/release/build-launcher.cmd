@echo off
setlocal
set "compiler=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if not exist "%compiler%" (
  echo Rebuilding the launcher requires the Windows .NET Framework compiler.
  exit /b 1
)
"%compiler%" /nologo /target:exe /optimize+ /warnaserror+ "/out:%~dp0..\..\BLUEWATER-v1.exe" "%~dp0Launcher.cs"
exit /b %errorlevel%
