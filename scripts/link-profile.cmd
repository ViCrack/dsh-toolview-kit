@echo off
set "LINK=%USERPROFILE%\.dsh\profiles\desktop\node_modules\dsh-toolview-kit"
for %%I in ("%~dp0..") do set "TARGET=%%~fI"
if exist "%LINK%" rmdir "%LINK%"
mklink /J "%LINK%" "%TARGET%"
