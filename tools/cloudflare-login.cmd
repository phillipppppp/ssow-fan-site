@echo off
rem ============================================================
rem  The login at Cloudflare, once, for putting the room online where
rem  whales see each other. Double-click it only when it is needed.
rem
rem  Cloudflare's own page asks in the browser. We only ask for what the
rem  room needs, not for everything the tool could ask for. Windows keeps
rem  the login for this user, outside of this folder. Nothing goes online
rem  and nothing is changed by this.
rem
rem  Take it back: tools\cloudflare-login.cmd out
rem ============================================================
setlocal
title Cloudflare login for Whale World
set WRANGLER_SEND_METRICS=false
set WRANGLER_HIDE_BANNER=true
set TOOL=npx -y wrangler@4.177.0
cd /d "%~dp0..\cloudflare\whale-town"
if /i "%~1"=="out" (
    call %TOOL% logout
    pause
    exit /b
)
echo.
echo  This opens Cloudflare's own page in your browser.
echo.
echo  Before you press Allow, look at three things:
echo    1. The address begins with  https://dash.cloudflare.com/
echo    2. The app is called  Wrangler,  and the account is yours
echo    3. It only asks to see your account and your user info, and to
echo       see and change Workers, and to stay logged in
echo.
echo  Does it ask for anything else, like DNS, billing, email or databases?
echo  Then don't press Allow. Close the page and tell Claude.
echo.
echo  If this window asks afterwards to install "skills", answer n for no.
echo.
echo  This window never needs your password or a code.
echo.
pause
call %TOOL% login --use-keyring --scopes account:read user:read workers:write workers_scripts:write
echo.
if errorlevel 1 (echo  That didn't work. Nothing has changed. Tell Claude what it says above.) else (echo  Done. Nothing is online yet. You can close this window.)
echo.
pause
