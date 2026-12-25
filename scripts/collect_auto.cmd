@echo off
rem Unattended run of collect.py for Task Scheduler (no pause). Resumes where it stopped.
cd /d "%~dp0.."
set PYTHONIOENCODING=utf-8
echo. >> data\collect_auto.log
echo ===== %date% %time% ===== >> data\collect_auto.log
"D:\Consumer Tension Fabric\YT Transcripts\yt-transcripts\.venv\Scripts\python.exe" -u scripts\collect.py >> data\collect_auto.log 2>&1
