"""
Prestige Laundry - Database Engine & Relational Schema
Using SQLite with Foreign Keys enabled, WAL mode, and connection helpers.
Includes automated migration for new payment, shelf, and service type fields.
"""

import sqlite3
import os
from datetime import datetime
from pathlib import Path
from typing import Generator
from contextlib import contextmanager

# Database file path
DB_DIR = Path(__file__).resolve().parent.parent
DB_FILE = DB_DIR / "prestige_laundry.db"

def get_db_connection() -> sqlite3.Connection:
    """Create and return a configured SQLite connection with foreign keys and dict-like rows."""
    conn = sqlite3.connect(str(DB_FILE), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    return conn

@contextmanager
def get_db() -> Generator[sqlite3.Connection, None, None]:
    """Context manager for handling database connections and transactions safely."""
    conn = get_db_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

def auto_migrate(conn: sqlite3.Connection):
    """Safely apply schema migrations to existing database tables."""
    cursor = conn.cursor()

    # Helper to check if column exists
    def column_exists(table_name: str, col_name: str) -> bool:
        cursor.execute(f"PRAGMA table_info({table_name});")
        cols = [row["name"] for row in cursor.fetchall()]
        return col_name in cols

    # 1. Machines table migrations
    if not column_exists("machines", "maintenance_scheduled_at"):
        cursor.execute("ALTER TABLE machines ADD COLUMN maintenance_scheduled_at TEXT;")
    if not column_exists("machines", "maintenance_notes"):
        cursor.execute("ALTER TABLE machines ADD COLUMN maintenance_notes TEXT;")
    if not column_exists("machines", "standard_maintenance_hours"):
        cursor.execute("ALTER TABLE machines ADD COLUMN standard_maintenance_hours REAL DEFAULT 500;")
    if not column_exists("machines", "total_hours_used"):
        cursor.execute("ALTER TABLE machines ADD COLUMN total_hours_used REAL DEFAULT 0;")

    # 1b. Create maintenance_requests table if it doesn't exist
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS maintenance_requests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        machine_id INTEGER NOT NULL REFERENCES machines(id),
        requested_by INTEGER NOT NULL REFERENCES users(id),
        reason TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','done')),
        scheduled_at TEXT,
        approved_by INTEGER REFERENCES users(id),
        owner_notes TEXT,
        is_auto INTEGER DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    );
    """)
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_maint_req_machine ON maintenance_requests(machine_id);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_maint_req_status ON maintenance_requests(status);")

    # Fix soap deduct trigger to 'order_create' so it deducts on order creation (60 ml = 2 pcs @ 30ml)
    cursor.execute("""
        UPDATE inventory SET deduct_trigger = 'order_create', deduct_amount = 60.0, unit = 'ml',
        notes = 'Deterjen cair – 1 pcs = 30 ml, 2 pcs (60 ml) per proses'
        WHERE item_code = 'INV-DET'
    """)

    # 2. Services table migrations
    if not column_exists("services", "service_type"):
        cursor.execute("ALTER TABLE services ADD COLUMN service_type TEXT DEFAULT 'wash_and_dry';")
    if not column_exists("services", "is_self_service"):
        cursor.execute("ALTER TABLE services ADD COLUMN is_self_service INTEGER DEFAULT 0;")
    if not column_exists("services", "processes"):
        cursor.execute("ALTER TABLE services ADD COLUMN processes TEXT DEFAULT 'cuci,kering,setrika,lipat';")
    if not column_exists("services", "process_time_cuci"):
        cursor.execute("ALTER TABLE services ADD COLUMN process_time_cuci INTEGER DEFAULT 45;")
    if not column_exists("services", "process_time_kering"):
        cursor.execute("ALTER TABLE services ADD COLUMN process_time_kering INTEGER DEFAULT 45;")
    if not column_exists("services", "process_time_setrika_per_kg"):
        cursor.execute("ALTER TABLE services ADD COLUMN process_time_setrika_per_kg INTEGER DEFAULT 15;")
    if not column_exists("services", "process_time_lipat_per_kg"):
        cursor.execute("ALTER TABLE services ADD COLUMN process_time_lipat_per_kg INTEGER DEFAULT 5;")
    if not column_exists("services", "tracking_steps"):
        cursor.execute("ALTER TABLE services ADD COLUMN tracking_steps TEXT;")

    # 3. Transactions table migrations
    if not column_exists("transactions", "payment_method"):
        cursor.execute("ALTER TABLE transactions ADD COLUMN payment_method TEXT DEFAULT 'cash';")
    if not column_exists("transactions", "payment_status"):
        cursor.execute("ALTER TABLE transactions ADD COLUMN payment_status TEXT DEFAULT 'unpaid';")
    if not column_exists("transactions", "shelf_number"):
        cursor.execute("ALTER TABLE transactions ADD COLUMN shelf_number TEXT;")
    if not column_exists("transactions", "delay_reason"):
        cursor.execute("ALTER TABLE transactions ADD COLUMN delay_reason TEXT;")
    if not column_exists("transactions", "is_delayed"):
        cursor.execute("ALTER TABLE transactions ADD COLUMN is_delayed INTEGER DEFAULT 0;")

def init_db():
    """Initialize relational database tables, indexes, and auto-migrate existing tables."""
    with get_db() as conn:
        cursor = conn.cursor()

        # 1. Users Table
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            phone TEXT UNIQUE NOT NULL,
            email TEXT UNIQUE,
            name TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL CHECK(role IN ('owner', 'staff', 'customer')),
            is_active INTEGER DEFAULT 1,
            created_at TEXT NOT NULL
        );
        """)
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);")

        # 2. Machines Table
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS machines (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            machine_code TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            machine_type TEXT NOT NULL CHECK(machine_type IN ('washer', 'dryer', 'washer_dryer')),
            capacity_kg REAL NOT NULL DEFAULT 7.0,
            status TEXT NOT NULL CHECK(status IN ('available', 'in_use', 'maintenance')) DEFAULT 'available',
            is_active INTEGER DEFAULT 1,
            maintenance_scheduled_at TEXT,
            maintenance_notes TEXT,
            created_at TEXT NOT NULL
        );
        """)
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_machines_code ON machines(machine_code);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_machines_status ON machines(status);")

        # 3. Services Table
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS services (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            service_code TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            duration_minutes INTEGER NOT NULL,
            price REAL NOT NULL,
            price_unit TEXT NOT NULL CHECK(price_unit IN ('per_load', 'per_kg')) DEFAULT 'per_load',
            service_type TEXT NOT NULL CHECK(service_type IN ('wash_and_dry', 'wash_only', 'dry_only')) DEFAULT 'wash_and_dry',
            is_self_service INTEGER DEFAULT 0,
            processes TEXT DEFAULT 'cuci,kering,setrika,lipat',
            process_time_cuci INTEGER DEFAULT 45,
            process_time_kering INTEGER DEFAULT 45,
            process_time_setrika_per_kg INTEGER DEFAULT 15,
            process_time_lipat_per_kg INTEGER DEFAULT 5,
            tracking_steps TEXT,
            description TEXT,
            is_active INTEGER DEFAULT 1,
            created_at TEXT NOT NULL
        );
        """)
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_services_code ON services(service_code);")

        # 4. Transactions Table
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS transactions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            transaction_code TEXT UNIQUE NOT NULL,
            customer_id INTEGER NOT NULL REFERENCES users(id),
            staff_id INTEGER REFERENCES users(id),
            machine_id INTEGER REFERENCES machines(id),
            service_id INTEGER NOT NULL REFERENCES services(id),
            weight_kg REAL NOT NULL DEFAULT 0.0,
            total_cost REAL NOT NULL DEFAULT 0.0,
            status TEXT NOT NULL CHECK(
                status IN ('Waiting', 'Machine Assigned', 'Washing', 'Drying', 'Completed', 'Ready for Pickup', 'Picked Up')
            ) DEFAULT 'Waiting',
            payment_method TEXT NOT NULL DEFAULT 'cash',
            payment_status TEXT NOT NULL DEFAULT 'unpaid',
            shelf_number TEXT,
            delay_reason TEXT,
            is_delayed INTEGER DEFAULT 0,
            start_time TEXT NOT NULL,
            estimated_completion_time TEXT NOT NULL,
            completed_at TEXT,
            picked_up_at TEXT,
            notes TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        """)
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_transactions_code ON transactions(transaction_code);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_transactions_customer ON transactions(customer_id);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_transactions_status ON transactions(status);")

        # 5. Status Logs Table (Audit trail of every phase change)
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS status_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            transaction_id INTEGER NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
            status TEXT NOT NULL,
            notes TEXT,
            created_by INTEGER REFERENCES users(id),
            created_at TEXT NOT NULL
        );
        """)
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_logs_tx ON status_logs(transaction_id);")

        # 6. Notifications Table (In-app and push notification persistence)
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS notifications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            transaction_id INTEGER REFERENCES transactions(id) ON DELETE SET NULL,
            title TEXT NOT NULL,
            message TEXT NOT NULL,
            is_read INTEGER DEFAULT 0,
            created_at TEXT NOT NULL
        );
        """)
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_notifications_read ON notifications(is_read);")

        # 7. Google Integration Settings Table (Owner-Only)
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS google_integration (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            owner_email TEXT,
            spreadsheet_name TEXT,
            spreadsheet_url TEXT,
            webhook_url TEXT,
            drive_folder_id TEXT,
            auto_sync_enabled INTEGER DEFAULT 1,
            sync_on_status_change INTEGER DEFAULT 1,
            last_synced_at TEXT,
            last_sync_status TEXT,
            last_sync_message TEXT,
            updated_at TEXT NOT NULL
        );
        """)

        # Ensure single settings row exists
        cursor.execute("SELECT COUNT(*) FROM google_integration;")
        if cursor.fetchone()[0] == 0:
            cursor.execute("""
            INSERT INTO google_integration (
                id, owner_email, spreadsheet_name, spreadsheet_url, webhook_url,
                drive_folder_id, auto_sync_enabled, sync_on_status_change,
                last_synced_at, last_sync_status, last_sync_message, updated_at
            ) VALUES (
                1, 'owner@prestigelaundry.id', 'Prestige Laundry - Rekap Operasional', '', '',
                '', 1, 1, NULL, 'Belum Terhubung', 'Silakan masukkan Webhook URL Google Apps Script Anda.', datetime('now')
            );
            """)

        # 8. Google Periods Table — Multi-period archive for Owner
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS google_periods (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            period_name TEXT NOT NULL,
            owner_email TEXT NOT NULL,
            spreadsheet_name TEXT NOT NULL,
            spreadsheet_url TEXT DEFAULT '',
            webhook_url TEXT NOT NULL DEFAULT '',
            date_from TEXT NOT NULL,
            date_to TEXT,
            is_active INTEGER DEFAULT 0,
            auto_sync_enabled INTEGER DEFAULT 1,
            sync_on_status_change INTEGER DEFAULT 1,
            last_synced_at TEXT,
            last_sync_status TEXT DEFAULT 'Belum Terhubung',
            last_sync_message TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        """)

        # 9. Shelves Table (Kelola Rak)
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS shelves (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            shelf_code TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            shelf_type TEXT DEFAULT 'shelf',
            capacity INTEGER DEFAULT 1,
            notes TEXT,
            is_active INTEGER DEFAULT 1,
            created_at TEXT NOT NULL
        );
        """)
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_shelves_code ON shelves(shelf_code);")

        # 10. Inventory Supplies Table (Kelola Persediaan)
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS inventory (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            item_code TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            category TEXT NOT NULL,
            current_stock REAL NOT NULL DEFAULT 0.0,
            min_stock_alert REAL NOT NULL DEFAULT 10.0,
            unit TEXT NOT NULL DEFAULT 'ml',
            deduct_trigger TEXT DEFAULT 'wash',
            deduct_amount REAL DEFAULT 0.0,
            deduct_mode TEXT DEFAULT 'per_load',
            cost_per_unit REAL DEFAULT 0.0,
            notes TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        """)
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_inventory_code ON inventory(item_code);")

        # 11. Inventory Logs Table
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS inventory_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            inventory_id INTEGER REFERENCES inventory(id),
            change_type TEXT NOT NULL,
            amount REAL NOT NULL,
            current_stock_after REAL NOT NULL,
            transaction_id INTEGER REFERENCES transactions(id),
            user_id INTEGER REFERENCES users(id),
            notes TEXT,
            created_at TEXT NOT NULL
        );
        """)
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_inv_logs_inv ON inventory_logs(inventory_id);")

        # Auto-seed default shelves if table is brand new
        cursor.execute("SELECT COUNT(*) FROM shelves;")
        if cursor.fetchone()[0] == 0:
            now_iso = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            default_shelves = [
                ('A-01', 'Rak A-01 (Kemeja & Pakaian Atas)', 'shelf', 1, 'Kapasitas 1 keranjang'),
                ('A-02', 'Rak A-02 (Kemeja & Pakaian Atas)', 'shelf', 1, 'Kapasitas 1 keranjang'),
                ('A-03', 'Rak A-03 (Celana & Jeans)', 'shelf', 1, 'Kapasitas 1 keranjang'),
                ('B-01', 'Rak B-01 (Bedcover & Selimut)', 'shelf', 2, 'Kapasitas muatan besar'),
                ('B-02', 'Rak B-02 (Bedcover & Selimut)', 'shelf', 2, 'Kapasitas muatan besar'),
                ('H-01', 'Gantungan H-01 (Jas & Dress)', 'hanger', 5, 'Gantungan hanger rapi'),
                ('H-02', 'Gantungan H-02 (Gamis & Kebaya)', 'hanger', 5, 'Gantungan hanger rapi')
            ]
            for s_code, s_name, s_type, s_cap, s_notes in default_shelves:
                cursor.execute("""
                INSERT INTO shelves (shelf_code, name, shelf_type, capacity, notes, is_active, created_at)
                VALUES (?, ?, ?, ?, ?, 1, ?)
                """, (s_code, s_name, s_type, s_cap, s_notes, now_iso))

        # Auto-seed default inventory supplies if table is brand new
        cursor.execute("SELECT COUNT(*) FROM inventory;")
        if cursor.fetchone()[0] == 0:
            now_iso = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            default_items = [
                ('INV-DET', 'Sabun Cuci (Deterjen Cair)', 'chemical', 15000.0, 1800.0, 'ml', 'wash', 60.0, 'per_load', 'Deterjen cair – 1 pcs = 30 ml, 2 pcs per proses'),
                ('INV-SFT', 'Pewangi Laundry (Softener)', 'chemical', 10000.0, 1500.0, 'ml', 'wash', 35.0, 'per_load', 'Pelembut dan pewangi serat kain'),
                ('INV-PRF', 'Pewangi Semprot (Finishing Spray)', 'chemical', 5000.0, 800.0, 'ml', 'complete', 15.0, 'per_kg', 'Parfum semprot premium saat setrika & packing'),
                ('INV-PLS', 'Plastik Packing Laundry', 'packaging', 300.0, 50.0, 'lembar', 'complete', 1.0, 'per_order', 'Plastik kemasan tebal kedap udara'),
                ('INV-PPR', 'Kertas Print Nota Thermal', 'stationery', 25.0, 5.0, 'roll', 'order_create', 1.0, 'per_order', 'Kertas struk kasir thermal 80mm/58mm'),
                ('INV-GAS', 'Gas LPG Mesin Dryer', 'energy', 80.0, 15.0, 'kg', 'dry', 0.25, 'per_load', 'Gas pemanas tabung pengering komersial')
            ]
            for i_code, i_name, i_cat, i_stock, i_alert, i_unit, i_trig, i_deduct, i_mode, i_notes in default_items:
                cursor.execute("""
                INSERT INTO inventory (
                    item_code, name, category, current_stock, min_stock_alert,
                    unit, deduct_trigger, deduct_amount, deduct_mode, cost_per_unit, notes, created_at, updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0.0, ?, ?, ?)
                """, (i_code, i_name, i_cat, i_stock, i_alert, i_unit, i_trig, i_deduct, i_mode, i_notes, now_iso, now_iso))

        # Run auto-migrations for existing databases
        auto_migrate(conn)

if __name__ == "__main__":
    init_db()
    print("Database initialized successfully at", DB_FILE)

