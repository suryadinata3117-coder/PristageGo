"""
Prestige Laundry - Runner Script
Initializes relational database, seeds demo data if necessary, and launches Uvicorn server.
"""

import sys
import os
from pathlib import Path
import uvicorn

# Ensure project root is in sys.path
PROJECT_ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(PROJECT_ROOT))

from app.seed import seed_all
from app.database import DB_FILE

def main():
    print("=" * 60)
    print(" PRESTIGE LAUNDRY - Self-Service Laundry Mobile Application")
    print("=" * 60)
    
    # 1. Initialize & Seed Database
    print(f"[*] Checking database file at: {DB_FILE}")
    seed_all()

    # 2. Print Demo Credentials
    print("-" * 60)
    print(" [AKUN DEMO UNTUK PENGUJIAN]:")
    print("  1. OWNER     : 081122334455 atau owner@prestigelaundry.id | Sandi: owner123")
    print("  2. STAFF     : 081298765432 atau staff@prestigelaundry.id | Sandi: staff123")
    print("  3. CUSTOMER  : 081234567890 atau andi@gmail.com           | Sandi: cust123")
    print("-" * 60)
    print(" [SERVER ADDRESS]: http://127.0.0.1:8000")
    print("=" * 60)

    # 3. Start Uvicorn Server
    uvicorn.run("app.main:app", host="127.0.0.1", port=8000, reload=True)

if __name__ == "__main__":
    main()
