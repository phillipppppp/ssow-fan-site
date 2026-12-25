@echo off
title Login for the SSoW indexer
powershell -NoProfile -STA -ExecutionPolicy Bypass -File "%~dp0world-login.ps1"
pause
