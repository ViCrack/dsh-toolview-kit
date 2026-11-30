@echo off
set "LINK=%USERPROFILE%\.dsh\profiles\desktop\node_modules\dsh-shell-terminal-card"
set "TARGET=/path/to/dsh-toolview-kit"
if exist "%LINK%" rmdir "%LINK%"
mklink /J "%LINK%" "%TARGET%"
