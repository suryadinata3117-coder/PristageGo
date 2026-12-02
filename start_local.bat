@echo off
title Prestige Laundry - Local Server
color 0A

echo ===================================================================
echo             PRESTIGE LAUNDRY - SISTEM INFORMASI & KASIR
echo ===================================================================
echo.
echo Menjalankan server lokal di http://localhost:8000...
echo.

start "" http://localhost:8000
python run.py

pause
