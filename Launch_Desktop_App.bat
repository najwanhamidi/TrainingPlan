@echo off
cd /d "%~dp0"
where py >nul 2>nul && (py desktop\app.py & goto :eof)
where python >nul 2>nul && (python desktop\app.py & goto :eof)
echo Python 3 was not found. Install it from https://www.python.org/downloads/ and tick "Add Python to PATH".
pause
