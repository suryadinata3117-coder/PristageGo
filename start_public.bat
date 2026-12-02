@echo off
title Prestige Laundry - Server & Cloudflare Tunnel
color 0B

echo ===================================================================
echo             PRESTIGE LAUNDRY - SERVER & ONLINE TUNNEL
echo ===================================================================
echo.
echo [1/2] Menjalankan server backend FastAPI (Port 8000)...
start "Prestige Laundry Server" cmd /k "cd /d %~dp0 && python run.py"

echo.
echo Menunggu 4 detik agar server aktif sempurna...
timeout /t 4 /nobreak >nul

echo.
echo [2/2] Mengaktifkan Cloudflare Tunnel untuk akses publik (HTTPS)...
echo.
echo ===================================================================
echo   Perhatikan baris berikut pada terminal ini:
echo   "Your quick Tunnel has been created! Visit it at (https://...)"
echo   Salin link *.trycloudflare.com tersebut dan buka di browser HP!
echo ===================================================================
echo.

"%~dp0cloudflared.exe" tunnel --url http://127.0.0.1:8000

pause
