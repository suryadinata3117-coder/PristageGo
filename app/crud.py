"""
Prestige Laundry - CRUD and Business Logic Engine
Interacts directly with relational SQLite database, enforcing foreign keys and ACID transactions.
"""

import sqlite3
from datetime import datetime, timedelta
from typing import Optional, List, Dict, Any
from app.database import get_db
from app.models import (
    LaundryStatus, STATUS_FLOW, STATUS_LABELS_ID, STATUS_DESCRIPTIONS_ID,
    MachineStatus
)

# --- USERS CRUD ---

def create_user(
    name: str,
    phone: str,
    password_hash: str,
    role: str = "customer",
    email: Optional[str] = None
) -> int:
    """Create a new user record and return user ID."""
    now_iso = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(
            """
            INSERT INTO users (name, phone, email, password_hash, role, is_active, created_at)
            VALUES (?, ?, ?, ?, ?, 1, ?)
            """,
            (name.strip(), phone.strip(), email.strip() if email else None, password_hash, role, now_iso)
        )
        return cursor.lastrowid

def get_user_by_id(user_id: int) -> Optional[Dict[str, Any]]:
    """Retrieve user dictionary by ID."""
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM users WHERE id = ?", (user_id,))
        row = cursor.fetchone()
        return dict(row) if row else None

def get_user_by_phone_or_email(identifier: str) -> Optional[Dict[str, Any]]:
    """Find active user by either phone number or email."""
    ident = identifier.strip()
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT * FROM users WHERE (phone = ? OR email = ?) LIMIT 1",
            (ident, ident)
        )
        row = cursor.fetchone()
        return dict(row) if row else None

def get_all_users(role: Optional[str] = None) -> List[Dict[str, Any]]:
    """Get all users, optionally filtered by role."""
    with get_db() as conn:
        cursor = conn.cursor()
        if role:
            cursor.execute("SELECT * FROM users WHERE role = ? ORDER BY id DESC", (role,))
        else:
            cursor.execute("SELECT * FROM users ORDER BY id DESC")
        return [dict(r) for r in cursor.fetchall()]

def update_user(user_id: int, updates: Dict[str, Any]) -> bool:
    """Update user fields dynamically."""
    if not updates:
        return False
    fields = []
    values = []
    for k, v in updates.items():
        if v is not None:
            fields.append(f"{k} = ?")
            values.append(v)
    if not fields:
        return False
    values.append(user_id)
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(f"UPDATE users SET {', '.join(fields)} WHERE id = ?", tuple(values))
        return cursor.rowcount > 0

def delete_user(user_id: int) -> bool:
    """Safely delete or soft-delete user account."""
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("DELETE FROM users WHERE id = ?", (user_id,))
        return cursor.rowcount > 0


# --- MACHINES CRUD ---


def create_machine(
    machine_code: str,
    name: str,
    machine_type: str,
    capacity_kg: float = 7.0,
    status: str = "available",
    standard_maintenance_hours: float = 500.0,
    maintenance_scheduled_at: Optional[str] = None,
    maintenance_notes: Optional[str] = None
) -> int:
    """Register a new laundry machine."""
    now_iso = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(
            """
            INSERT INTO machines (
                machine_code, name, machine_type, capacity_kg, status,
                standard_maintenance_hours, total_hours_used,
                maintenance_scheduled_at, maintenance_notes, is_active, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, 1, ?)
            """,
            (
                machine_code.upper().strip(), name.strip(), machine_type, capacity_kg, status,
                standard_maintenance_hours, maintenance_scheduled_at, maintenance_notes, now_iso
            )
        )
        return cursor.lastrowid

def get_all_machines(only_active: bool = True) -> List[Dict[str, Any]]:
    """Fetch laundry machines list."""
    with get_db() as conn:
        cursor = conn.cursor()
        sql = "SELECT * FROM machines"
        if only_active:
            sql += " WHERE is_active = 1"
        sql += " ORDER BY machine_code ASC"
        cursor.execute(sql)
        res = []
        for r in cursor.fetchall():
            d = dict(r)
            d["total_operational_hours"] = float(d.get("total_hours_used") or 0.0)
            res.append(d)
        return res

def get_machine_by_id(machine_id: int) -> Optional[Dict[str, Any]]:
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM machines WHERE id = ?", (machine_id,))
        row = cursor.fetchone()
        if not row:
            return None
        d = dict(row)
        d["total_operational_hours"] = float(d.get("total_hours_used") or 0.0)
        return d

def update_machine(machine_id: int, updates: Dict[str, Any]) -> bool:
    fields = []
    values = []
    for k, v in updates.items():
        if v is not None:
            fields.append(f"{k} = ?")
            values.append(v)
    if not fields:
        return False
    values.append(machine_id)
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(f"UPDATE machines SET {', '.join(fields)} WHERE id = ?", tuple(values))
        return cursor.rowcount > 0

def delete_machine(machine_id: int) -> bool:
    """Delete a machine by ID."""
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("DELETE FROM machines WHERE id = ?", (machine_id,))
        return cursor.rowcount > 0

def set_machine_status(machine_id: int, status: str):
    """Update machine operational state."""
    with get_db() as conn:
        cursor = conn.cursor()
        if status == "available":
            cursor.execute("UPDATE machines SET status = ?, maintenance_scheduled_at = NULL, maintenance_notes = NULL WHERE id = ?", (status, machine_id))
        else:
            cursor.execute("UPDATE machines SET status = ? WHERE id = ?", (status, machine_id))

def complete_machine_maintenance(machine_id: int) -> Optional[Dict[str, Any]]:
    """Mark machine maintenance as finished and return to available."""
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("UPDATE machines SET status = 'available', maintenance_scheduled_at = NULL, maintenance_notes = NULL WHERE id = ?", (machine_id,))
    return get_machine_by_id(machine_id)

def schedule_machine_maintenance(
    machine_id: int,
    maintenance_scheduled_at: Optional[str] = None,
    scheduled_at: Optional[str] = None,
    maintenance_notes: Optional[str] = None,
    notes: Optional[str] = None,
    set_status_maintenance: bool = True
) -> Optional[Dict[str, Any]]:
    """Schedule maintenance for a machine and optionally mark it maintenance status."""
    actual_time = maintenance_scheduled_at or scheduled_at
    actual_notes = maintenance_notes or notes
    with get_db() as conn:
        cursor = conn.cursor()
        status_val = "maintenance" if set_status_maintenance else "available"
        cursor.execute(
            """
            UPDATE machines 
            SET maintenance_scheduled_at = ?, maintenance_notes = ?, status = ?
            WHERE id = ?
            """,
            (actual_time, actual_notes, status_val, machine_id)
        )
    return get_machine_by_id(machine_id)


# --- SERVICES CRUD ---

def create_service(
    service_code: str,
    name: str,
    duration_minutes: int,
    price: float,
    price_unit: str = "per_load",
    service_type: str = "wash_and_dry",
    is_self_service: bool = False,
    processes: str = "cuci,kering,setrika,lipat",
    process_time_cuci: int = 45,
    process_time_kering: int = 45,
    process_time_setrika_per_kg: int = 15,
    process_time_lipat_per_kg: int = 5,
    tracking_steps: Optional[str] = None,
    description: Optional[str] = None
) -> int:
    """Create a new laundry service package with granular process duration policies and custom tracking steps."""
    now_iso = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(
            """
            INSERT INTO services (
                service_code, name, duration_minutes, price, price_unit,
                service_type, is_self_service, processes, process_time_cuci,
                process_time_kering, process_time_setrika_per_kg, process_time_lipat_per_kg,
                tracking_steps, description, is_active, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
            """,
            (
                service_code.upper().strip(), name.strip(), duration_minutes,
                price, price_unit, service_type, 1 if is_self_service else 0,
                processes, process_time_cuci, process_time_kering,
                process_time_setrika_per_kg, process_time_lipat_per_kg,
                tracking_steps, description, now_iso
            )
        )
        return cursor.lastrowid

def get_all_services(only_active: bool = True) -> List[Dict[str, Any]]:
    with get_db() as conn:
        cursor = conn.cursor()
        sql = "SELECT * FROM services"
        if only_active:
            sql += " WHERE is_active = 1"
        sql += " ORDER BY id ASC"
        cursor.execute(sql)
        return [dict(r) for r in cursor.fetchall()]

def get_service_by_id(service_id: int) -> Optional[Dict[str, Any]]:
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM services WHERE id = ?", (service_id,))
        row = cursor.fetchone()
        return dict(row) if row else None

def update_service(service_id: int, updates: Dict[str, Any]) -> bool:
    fields = []
    values = []
    for k, v in updates.items():
        if v is not None:
            fields.append(f"{k} = ?")
            if k == "is_self_service":
                values.append(1 if v else 0)
            else:
                values.append(v)
    if not fields:
        return False
    values.append(service_id)
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(f"UPDATE services SET {', '.join(fields)} WHERE id = ?", tuple(values))
        return cursor.rowcount > 0

def delete_service(service_id: int) -> bool:
    """Owner deletes or deactivates a service package."""
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("UPDATE services SET is_active = 0 WHERE id = ?", (service_id,))
        return cursor.rowcount > 0


# --- TRANSACTIONS CRUD ---

def generate_transaction_code() -> str:
    """Generate clean, unique transaction code like PL-260915-001."""
    today_str = datetime.now().strftime("%y%m%d")
    prefix = f"PL-{today_str}-"
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT COUNT(*) FROM transactions WHERE transaction_code LIKE ?",
            (f"{prefix}%",)
        )
        count = cursor.fetchone()[0]
        return f"{prefix}{count + 1:03d}"

def calculate_laundry_duration(service_or_type: Any, weight_kg: float = 1.0, is_iron: bool = True) -> int:
    """
    Kalkulasi estimasi pengerjaan laundry terinci berdasarkan kebijakan paket:
    - Cuci rata: 45 menit (atau setting paket)
    - Pengering: 45 menit (atau setting paket)
    - Setrika dan lipat: 15 menit per kilo (atau setting paket)
    - Lipat saja: 5 menit per kilo (atau setting paket)
    """
    w = max(1.0, float(weight_kg or 1.0))
    if isinstance(service_or_type, dict):
        processes = (service_or_type.get("processes") or "cuci,kering,setrika,lipat").lower()
        t_cuci = int(service_or_type.get("process_time_cuci") or 45) if "cuci" in processes else 0
        t_kering = int(service_or_type.get("process_time_kering") or 45) if "kering" in processes else 0
        t_setrika = int(service_or_type.get("process_time_setrika_per_kg") or 15) if "setrika" in processes else 0
        t_lipat = int(service_or_type.get("process_time_lipat_per_kg") or 5) if ("lipat" in processes and "setrika" not in processes) else 0
        total = t_cuci + t_kering + int(t_setrika * w) + int(t_lipat * w)
        return max(15, total)

    service_type = str(service_or_type)
    if service_type == "dry_only":
        return 45 + int(5 * w)
    elif service_type == "wash_only":
        return 45 + int(5 * w)
    else:
        iron_and_fold = int(15 * w) if is_iron else int(5 * w)
        return 45 + 45 + iron_and_fold

def calculate_completion_time(start_dt: datetime, duration_minutes: int) -> str:
    """Calculate estimated completion timestamp string."""
    estimated_dt = start_dt + timedelta(minutes=duration_minutes)
    return estimated_dt.strftime("%Y-%m-%d %H:%M:%S")


def calculate_total_cost(service: Dict[str, Any], weight_kg: float) -> float:
    """Compute total cost based on pricing unit (per load or per kg)."""
    price = float(service["price"])
    if service.get("price_unit") == "per_kg":
        calc_weight = max(1.0, weight_kg)
        return round(price * calc_weight, 0)
    # Default per load / flat cycle
    return price

def create_transaction(
    customer_id: int,
    staff_id: Optional[int],
    service_id: int,
    machine_id: Optional[int] = None,
    weight_kg: float = 0.0,
    payment_method: str = "cash",
    payment_status: str = "unpaid",
    notes: Optional[str] = None,
    start_time_str: Optional[str] = None,
    estimated_completion_time: Optional[str] = None
) -> Dict[str, Any]:
    """
    Create a new laundry transaction:
    - Auto-generates unique transaction code
    - Computes cost based on service
    - Uses custom estimated time or calculates from service duration
    - Sets initial status to 'Waiting' or 'Machine Assigned' (if machine provided)
    - Records initial audit log
    - Updates machine status to 'in_use' if machine is assigned
    - Sends clear initial notification to customer
    """
    service = get_service_by_id(service_id)
    if not service:
        raise ValueError("Layanan laundry tidak ditemukan.")

    now = datetime.now()
    if start_time_str:
        try:
            start_dt = datetime.strptime(start_time_str, "%Y-%m-%d %H:%M:%S")
        except ValueError:
            start_dt = now
    else:
        start_dt = now

    formatted_start = start_dt.strftime("%Y-%m-%d %H:%M:%S")
    calc_dur = calculate_laundry_duration(service, weight_kg)

    if estimated_completion_time:
        estimated_str = estimated_completion_time
    else:
        # Queue-aware ETA: count how many orders are currently waiting/in-progress
        with get_db() as conn_q:
            cursor_q = conn_q.cursor()
            cursor_q.execute(
                """
                SELECT t.weight_kg, srv.duration_minutes, srv.process_time_cuci,
                       srv.process_time_kering, srv.process_time_setrika_per_kg,
                       srv.process_time_lipat_per_kg, srv.processes, srv.service_type
                FROM transactions t
                JOIN services srv ON t.service_id = srv.id
                WHERE t.status IN ('Waiting', 'Machine Assigned', 'Washing', 'Drying', 'Completed')
                ORDER BY t.id ASC
                """
            )
            queue_rows = cursor_q.fetchall()
        # Each queued order adds (its duration / 2) as overlap buffer (assume parallel machines)
        total_queue_minutes = 0
        for qr in queue_rows:
            q_service = dict(qr)
            q_dur = calculate_laundry_duration(q_service, float(qr["weight_kg"] or 1))
            total_queue_minutes += max(0, q_dur // 2)  # partial overlap due to multiple machines
        effective_start = start_dt + timedelta(minutes=total_queue_minutes)
        estimated_str = calculate_completion_time(effective_start, calc_dur)

    total_cost = calculate_total_cost(service, weight_kg)
    tx_code = generate_transaction_code()

    # Initial status
    initial_status = LaundryStatus.MACHINE_ASSIGNED.value if machine_id else LaundryStatus.WAITING.value
    now_iso = now.strftime("%Y-%m-%d %H:%M:%S")

    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(
            """
            INSERT INTO transactions (
                transaction_code, customer_id, staff_id, machine_id, service_id,
                weight_kg, total_cost, status, payment_method, payment_status,
                start_time, estimated_completion_time, is_delayed,
                notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
            """,
            (
                tx_code, customer_id, staff_id, machine_id, service_id,
                weight_kg, total_cost, initial_status, payment_method, payment_status,
                formatted_start, estimated_str,
                notes, now_iso, now_iso
            )
        )
        tx_id = cursor.lastrowid

        # Insert audit status log
        log_note = f"Catatan khusus: {notes}" if notes else f"Transaksi dibuat dengan status awal: {initial_status}"
        cursor.execute(
            """
            INSERT INTO status_logs (transaction_id, status, notes, created_by, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (tx_id, initial_status, log_note, staff_id, now_iso)
        )

        # If machine assigned, mark it in_use
        if machine_id:
            cursor.execute(
                "UPDATE machines SET status = 'in_use' WHERE id = ?",
                (machine_id,)
            )

        # Notify customer about new transaction (Clear & reassuring)
        cursor.execute(
            """
            INSERT INTO notifications (user_id, transaction_id, title, message, is_read, created_at)
            VALUES (?, ?, ?, ?, 0, ?)
            """,
            (
                customer_id,
                tx_id,
                "Pesanan Laundry Diterima",
                f"Pesanan {tx_code} ({service['name']}) telah diterima. Perkiraan selesai: {estimated_str}.",
                now_iso
            )
        )

    tx_record = get_transaction_by_id(tx_id)
    dispatch_google_sync(tx_record, event_type="TRANSACTION_CREATED")
    return tx_record

def update_transaction_status(
    transaction_id: int,
    new_status: str,
    updated_by_user_id: Optional[int] = None,
    notes: Optional[str] = None,
    machine_id: Optional[int] = None,
    shelf_number: Optional[str] = None,
    payment_status: Optional[str] = None
) -> Tuple[Dict[str, Any], Optional[Dict[str, Any]]]:
    """
    Update laundry status and trigger:
    - Audit log entry
    - Machine status release/occupation
    - Push notification ONLY when status is 'Ready for Pickup' (with shelf info) or 'Picked Up'
      (Keeps customer mental model clean and free of spam notifications)
    - Completion timestamps
    """
    tx = get_transaction_by_id(transaction_id)
    if not tx:
        raise ValueError("Transaksi tidak ditemukan.")

    now_iso = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    assigned_machine_id = machine_id if machine_id is not None else tx.get("machine_id")

    fields = ["status = ?", "updated_at = ?"]
    values = [new_status, now_iso]

    if machine_id is not None:
        fields.append("machine_id = ?")
        values.append(machine_id)

    if shelf_number is not None and shelf_number.strip():
        fields.append("shelf_number = ?")
        values.append(shelf_number.strip())

    if payment_status is not None:
        fields.append("payment_status = ?")
        values.append(payment_status)

    if notes is not None and notes.strip():
        fields.append("notes = ?")
        values.append(notes.strip())

    if new_status == LaundryStatus.COMPLETED.value:
        fields.append("completed_at = ?")
        values.append(now_iso)
    elif new_status == LaundryStatus.PICKED_UP.value:
        fields.append("picked_up_at = ?")
        values.append(now_iso)

    values.append(transaction_id)

    notification_payload = None

    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(f"UPDATE transactions SET {', '.join(fields)} WHERE id = ?", tuple(values))

        # Insert into status logs
        log_note = notes or STATUS_DESCRIPTIONS_ID.get(new_status, f"Status diperbarui menjadi {new_status}")
        if shelf_number:
            log_note += f" (Nomor Rak: {shelf_number.strip()})"
        cursor.execute(
            """
            INSERT INTO status_logs (transaction_id, status, notes, created_by, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (transaction_id, new_status, log_note, updated_by_user_id, now_iso)
        )

        # Machine status management & automatic freeing of previous machine
        prev_machine_id = tx.get("machine_id")
        if machine_id is not None and prev_machine_id and prev_machine_id != machine_id:
            # Automatic freeing of previously used washer when dryer is assigned
            cursor.execute("UPDATE machines SET status = 'available' WHERE id = ? AND status != 'maintenance'", (prev_machine_id,))

        if new_status in [LaundryStatus.WASHING.value, LaundryStatus.DRYING.value, LaundryStatus.MACHINE_ASSIGNED.value]:
            if assigned_machine_id:
                cursor.execute("UPDATE machines SET status = 'in_use' WHERE id = ? AND status != 'maintenance'", (assigned_machine_id,))
        elif new_status in [LaundryStatus.COMPLETED.value, LaundryStatus.READY_FOR_PICKUP.value, LaundryStatus.PICKED_UP.value]:
            # Release machine
            if assigned_machine_id:
                cursor.execute("UPDATE machines SET status = 'available' WHERE id = ? AND status != 'maintenance'", (assigned_machine_id,))
            if prev_machine_id:
                cursor.execute("UPDATE machines SET status = 'available' WHERE id = ? AND status != 'maintenance'", (prev_machine_id,))

        # Notification Trigger — Focused notifications only to reduce customer mental load
        if new_status == LaundryStatus.READY_FOR_PICKUP.value:
            current_shelf = shelf_number or tx.get("shelf_number")
            shelf_info = f" di {current_shelf}" if current_shelf else ""
            title = "🔔 Cucian Anda Siap Diambil!"
            msg = f"Hore! Cucian Anda ({tx['transaction_code']}) telah rapi & siap diambil{shelf_info} di outlet Prestige Laundry."
            
            cursor.execute(
                """
                INSERT INTO notifications (user_id, transaction_id, title, message, is_read, created_at)
                VALUES (?, ?, ?, ?, 0, ?)
                """,
                (tx["customer_id"], transaction_id, title, msg, now_iso)
            )
            notif_id = cursor.lastrowid
            notification_payload = {
                "id": notif_id,
                "user_id": tx["customer_id"],
                "transaction_id": transaction_id,
                "transaction_code": tx["transaction_code"],
                "title": title,
                "message": msg,
                "is_read": False,
                "created_at": now_iso,
                "status": new_status,
                "shelf_number": current_shelf,
                "is_ready_for_pickup": True
            }
        elif new_status == LaundryStatus.PICKED_UP.value:
            title = "✅ Cucian Telah Diambil"
            msg = f"Terima kasih telah menggunakan layanan Prestige Laundry! Pesanan {tx['transaction_code']} telah diserahkan."
            cursor.execute(
                """
                INSERT INTO notifications (user_id, transaction_id, title, message, is_read, created_at)
                VALUES (?, ?, ?, ?, 0, ?)
                """,
                (tx["customer_id"], transaction_id, title, msg, now_iso)
            )
            notif_id = cursor.lastrowid
            notification_payload = {
                "id": notif_id,
                "user_id": tx["customer_id"],
                "transaction_id": transaction_id,
                "transaction_code": tx["transaction_code"],
                "title": title,
                "message": msg,
                "is_read": False,
                "created_at": now_iso,
                "status": new_status,
                "is_ready_for_pickup": False
            }

    updated_tx = get_transaction_by_id(transaction_id)
    dispatch_google_sync(updated_tx, event_type="STATUS_CHANGED")
    return updated_tx, notification_payload

def update_transaction_shelf(
    transaction_id: int,
    shelf_number: str,
    staff_id: Optional[int] = None,
    updated_by_user_id: Optional[int] = None
) -> Tuple[Dict[str, Any], Optional[Dict[str, Any]]]:
    """Assign or update storage shelf number for completed laundry and advance to Ready for Pickup."""
    user_id = staff_id or updated_by_user_id
    return update_transaction_status(
        transaction_id=transaction_id,
        new_status="Ready for Pickup",
        shelf_number=shelf_number,
        updated_by_user_id=user_id,
        notes=f"Disimpan di {shelf_number.strip()}"
    )

def update_transaction_payment(
    transaction_id: int,
    payment_method: str = "cash",
    payment_status: str = "paid",
    staff_id: Optional[int] = None
) -> Dict[str, Any]:
    """1-Click cashier payment settlement or payment status update."""
    now_iso = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(
            "UPDATE transactions SET payment_method = ?, payment_status = ?, updated_at = ? WHERE id = ?",
            (payment_method, payment_status, now_iso, transaction_id)
        )
        pay_label = "LUNAS" if payment_status == "paid" else "BELUM LUNAS"
        cursor.execute(
            """
            INSERT INTO status_logs (transaction_id, status, notes, created_by, created_at)
            VALUES (?, (SELECT status FROM transactions WHERE id = ?), ?, ?, ?)
            """,
            (transaction_id, transaction_id, f"Status pembayaran diperbarui: {pay_label} ({payment_method.upper()})", staff_id, now_iso)
        )
    return get_transaction_by_id(transaction_id)

def notify_transaction_delay(
    transaction_id: int,
    new_estimated_completion_time: str,
    delay_reason: str = "",
    reason: Optional[str] = None,
    staff_id: Optional[int] = None,
    staff_user_id: Optional[int] = None
) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    """
    Staff alerts customer about operational delay and updates estimation:
    - Updates estimated_completion_time, delay_reason, is_delayed = 1
    - Creates status log
    - Dispatches instant high-priority notification to customer
    """
    actual_reason = reason or delay_reason
    user_id = staff_id or staff_user_id

    tx = get_transaction_by_id(transaction_id)
    if not tx:
        raise ValueError("Transaksi tidak ditemukan.")

    now_iso = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(
            """
            UPDATE transactions 
            SET estimated_completion_time = ?, delay_reason = ?, is_delayed = 1, updated_at = ?
            WHERE id = ?
            """,
            (new_estimated_completion_time, actual_reason.strip(), now_iso, transaction_id)
        )

        log_msg = f"Keterlambatan diinformasikan: {actual_reason.strip()}. Estimasi baru: {new_estimated_completion_time}"
        cursor.execute(
            """
            INSERT INTO status_logs (transaction_id, status, notes, created_by, created_at)
            VALUES (?, (SELECT status FROM transactions WHERE id = ?), ?, ?, ?)
            """,
            (transaction_id, transaction_id, log_msg, user_id, now_iso)
        )

        title = "⚠️ Pemberitahuan Keterlambatan Cucian"
        msg = f"Mohon maaf, cucian Anda ({tx['transaction_code']}) sedikit tertunda karena: {actual_reason.strip()}. Estimasi siap: {new_estimated_completion_time}."
        cursor.execute(
            """
            INSERT INTO notifications (user_id, transaction_id, title, message, is_read, created_at)
            VALUES (?, ?, ?, ?, 0, ?)
            """,
            (tx["customer_id"], transaction_id, title, msg, now_iso)
        )
        notif_id = cursor.lastrowid

    notif_payload = {
        "id": notif_id,
        "user_id": tx["customer_id"],
        "transaction_id": transaction_id,
        "transaction_code": tx["transaction_code"],
        "title": title,
        "message": msg,
        "is_read": False,
        "created_at": now_iso,
        "is_delayed": True,
        "new_estimated_completion_time": new_estimated_completion_time
    }

    updated_tx = get_transaction_by_id(transaction_id)
    dispatch_google_sync(updated_tx, event_type="DELAY_ALERT")
    return updated_tx, notif_payload

def get_transaction_by_id(transaction_id: int) -> Optional[Dict[str, Any]]:
    """Fetch complete transaction details with customer, machine, and service joins."""
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT 
                t.*,
                c.name as customer_name, c.phone as customer_phone,
                s.name as staff_name,
                m.machine_code, m.name as machine_name, m.machine_type,
                srv.name as service_name, srv.duration_minutes as service_duration,
                srv.service_type, srv.is_self_service, srv.tracking_steps as service_tracking_steps
            FROM transactions t
            LEFT JOIN users c ON t.customer_id = c.id
            LEFT JOIN users s ON t.staff_id = s.id
            LEFT JOIN machines m ON t.machine_id = m.id
            LEFT JOIN services srv ON t.service_id = srv.id
            WHERE t.id = ?
            """,
            (transaction_id,)
        )
        row = cursor.fetchone()
        if not row:
            return None
        res = dict(row)
        res["status_label_id"] = STATUS_LABELS_ID.get(res["status"], res["status"])
        res["is_self_service"] = bool(res.get("is_self_service", False))
        res["is_delayed"] = bool(res.get("is_delayed", False))
        
        # Fetch status audit logs
        cursor.execute(
            """
            SELECT sl.*, u.name as created_by_name
            FROM status_logs sl
            LEFT JOIN users u ON sl.created_by = u.id
            WHERE sl.transaction_id = ?
            ORDER BY sl.id ASC
            """,
            (transaction_id,)
        )
        res["logs"] = [dict(l) for l in cursor.fetchall()]
        return res

def get_transaction_by_code(transaction_code: str) -> Optional[Dict[str, Any]]:
    """Fetch transaction by unique code."""
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT id FROM transactions WHERE transaction_code = ?", (transaction_code.strip(),))
        row = cursor.fetchone()
        if not row:
            return None
        return get_transaction_by_id(row["id"])

def get_all_transactions(
    customer_id: Optional[int] = None,
    status: Optional[str] = None,
    limit: int = 100
) -> List[Dict[str, Any]]:
    """Query transactions with optional filtering."""
    with get_db() as conn:
        cursor = conn.cursor()
        sql = """
            SELECT 
                t.*,
                c.name as customer_name, c.phone as customer_phone,
                s.name as staff_name,
                m.machine_code, m.name as machine_name, m.machine_type,
                srv.name as service_name, srv.duration_minutes as service_duration,
                srv.service_type, srv.is_self_service, srv.tracking_steps as service_tracking_steps
            FROM transactions t
            LEFT JOIN users c ON t.customer_id = c.id
            LEFT JOIN users s ON t.staff_id = s.id
            LEFT JOIN machines m ON t.machine_id = m.id
            LEFT JOIN services srv ON t.service_id = srv.id
            WHERE 1=1
        """
        params = []
        if customer_id:
            sql += " AND t.customer_id = ?"
            params.append(customer_id)
        if status:
            sql += " AND t.status = ?"
            params.append(status)
        sql += " ORDER BY t.id DESC LIMIT ?"
        params.append(limit)

        cursor.execute(sql, tuple(params))
        rows = cursor.fetchall()
        results = []
        for r in rows:
            d = dict(r)
            d["status_label_id"] = STATUS_LABELS_ID.get(d["status"], d["status"])
            d["is_self_service"] = bool(d.get("is_self_service", False))
            d["is_delayed"] = bool(d.get("is_delayed", False))
            results.append(d)
        return results

def get_active_transactions(customer_id: Optional[int] = None) -> List[Dict[str, Any]]:
    """Return all transactions that are not yet Picked Up."""
    with get_db() as conn:
        cursor = conn.cursor()
        sql = """
            SELECT 
                t.*,
                c.name as customer_name, c.phone as customer_phone,
                s.name as staff_name,
                m.machine_code, m.name as machine_name, m.machine_type,
                srv.name as service_name, srv.duration_minutes as service_duration,
                srv.service_type, srv.is_self_service
            FROM transactions t
            LEFT JOIN users c ON t.customer_id = c.id
            LEFT JOIN users s ON t.staff_id = s.id
            LEFT JOIN machines m ON t.machine_id = m.id
            LEFT JOIN services srv ON t.service_id = srv.id
            WHERE t.status != 'Picked Up'
        """
        params = []
        if customer_id:
            sql += " AND t.customer_id = ?"
            params.append(customer_id)
        sql += " ORDER BY t.id DESC"
        cursor.execute(sql, tuple(params))
        rows = cursor.fetchall()
        results = []
        for r in rows:
            d = dict(r)
            d["status_label_id"] = STATUS_LABELS_ID.get(d["status"], d["status"])
            d["is_self_service"] = bool(d.get("is_self_service", False))
            d["is_delayed"] = bool(d.get("is_delayed", False))
            results.append(d)
        return results


# --- NOTIFICATIONS CRUD ---

def get_user_notifications(user_id: int, limit: int = 50) -> List[Dict[str, Any]]:
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT n.*, t.transaction_code
            FROM notifications n
            LEFT JOIN transactions t ON n.transaction_id = t.id
            WHERE n.user_id = ?
            ORDER BY n.id DESC LIMIT ?
            """,
            (user_id, limit)
        )
        return [dict(r) for r in cursor.fetchall()]

def mark_notification_read(notification_id: int, user_id: int) -> bool:
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(
            "UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?",
            (notification_id, user_id)
        )
        return cursor.rowcount > 0

def mark_all_notifications_read(user_id: int) -> bool:
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(
            "UPDATE notifications SET is_read = 1 WHERE user_id = ?",
            (user_id,)
        )
        return cursor.rowcount > 0

def get_unread_notification_count(user_id: int) -> int:
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT COUNT(*) FROM notifications WHERE user_id = ? AND is_read = 0",
            (user_id,)
        )
        return cursor.fetchone()[0]


# --- OPERATIONAL & REPORTS / DASHBOARD STATS ---

def get_operational_dashboard_stats() -> Dict[str, Any]:
    """Calculate operational KPIs and breakdown for Owner Dashboard."""
    today_prefix = datetime.now().strftime("%Y-%m-%d")
    month_prefix = datetime.now().strftime("%Y-%m")

    with get_db() as conn:
        cursor = conn.cursor()

        # Revenue today
        cursor.execute(
            "SELECT COALESCE(SUM(total_cost), 0) FROM transactions WHERE created_at LIKE ?",
            (f"{today_prefix}%",)
        )
        revenue_today = cursor.fetchone()[0]

        # Revenue this month
        cursor.execute(
            "SELECT COALESCE(SUM(total_cost), 0) FROM transactions WHERE created_at LIKE ?",
            (f"{month_prefix}%",)
        )
        revenue_month = cursor.fetchone()[0]

        # Total transactions today
        cursor.execute(
            "SELECT COUNT(*) FROM transactions WHERE created_at LIKE ?",
            (f"{today_prefix}%",)
        )
        tx_today = cursor.fetchone()[0]

        # Active transactions (in progress)
        cursor.execute(
            "SELECT COUNT(*) FROM transactions WHERE status NOT IN ('Picked Up', 'Waiting')"
        )
        tx_active = cursor.fetchone()[0]

        # Waiting queue
        cursor.execute(
            "SELECT COUNT(*) FROM transactions WHERE status = 'Waiting'"
        )
        tx_waiting = cursor.fetchone()[0]

        # Ready for pickup count
        cursor.execute(
            "SELECT COUNT(*) FROM transactions WHERE status = 'Ready for Pickup'"
        )
        tx_ready = cursor.fetchone()[0]

        # Machine statistics
        cursor.execute("SELECT status, COUNT(*) FROM machines GROUP BY status")
        machine_counts = {"available": 0, "in_use": 0, "maintenance": 0}
        for st, cnt in cursor.fetchall():
            machine_counts[st] = cnt

        cursor.execute("SELECT COUNT(*) FROM machines WHERE is_active = 1")
        total_machines = cursor.fetchone()[0]

        # Total customers
        cursor.execute("SELECT COUNT(*) FROM users WHERE role = 'customer' AND is_active = 1")
        total_customers = cursor.fetchone()[0]

        # Total staff
        cursor.execute("SELECT COUNT(*) FROM users WHERE role = 'staff' AND is_active = 1")
        total_staff = cursor.fetchone()[0]

        # Services popular breakdown
        cursor.execute(
            """
            SELECT s.name, COUNT(t.id) as count, COALESCE(SUM(t.total_cost), 0) as total_rev
            FROM services s
            LEFT JOIN transactions t ON s.id = t.service_id
            GROUP BY s.id
            ORDER BY count DESC
            """
        )
        services_breakdown = [
            {"service_name": r[0], "orders": r[1], "revenue": r[2]}
            for r in cursor.fetchall()
        ]

        # Status distribution
        cursor.execute(
            "SELECT status, COUNT(*) FROM transactions GROUP BY status"
        )
        status_counts = {st: 0 for st in [f.value for f in STATUS_FLOW]}
        for st, cnt in cursor.fetchall():
            status_counts[st] = cnt

        return {
            "revenue_today": revenue_today,
            "revenue_month": revenue_month,
            "transactions_today": tx_today,
            "transactions_active": tx_active,
            "transactions_waiting": tx_waiting,
            "transactions_ready": tx_ready,
            "total_machines": total_machines,
            "machines_available": machine_counts.get("available", 0),
            "machines_in_use": machine_counts.get("in_use", 0),
            "machines_maintenance": machine_counts.get("maintenance", 0),
            "total_customers": total_customers,
            "total_staff": total_staff,
            "services_breakdown": services_breakdown,
            "status_distribution": status_counts
        }


# ==========================================
# GOOGLE DRIVE & SPREADSHEET INTEGRATION
# ==========================================
import csv
import io
import json
import urllib.request
import urllib.error
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment

# ---- Multi-Period Archive Functions ----

def get_active_google_period() -> Optional[Dict[str, Any]]:
    """Return the currently active google_period row, or None if no periods exist."""
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM google_periods WHERE is_active = 1 ORDER BY id DESC LIMIT 1")
        row = cursor.fetchone()
        return dict(row) if row else None

def get_all_google_periods() -> List[Dict[str, Any]]:
    """Return all google_periods ordered newest first."""
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM google_periods ORDER BY id DESC")
        rows = cursor.fetchall()
        return [dict(r) for r in rows]

def create_google_period(period_name: str, owner_email: str, spreadsheet_name: str,
                         webhook_url: str, date_from: str,
                         spreadsheet_url: str = "",
                         auto_sync_enabled: bool = True,
                         sync_on_status_change: bool = True) -> Dict[str, Any]:
    """Create a new period and set it as the active one. Closes the previous active period."""
    now_iso = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    today = datetime.now().strftime("%Y-%m-%d")
    with get_db() as conn:
        cursor = conn.cursor()
        # Close the current active period
        cursor.execute(
            "UPDATE google_periods SET is_active = 0, date_to = ?, updated_at = ? WHERE is_active = 1",
            (today, now_iso)
        )
        # Insert new active period
        cursor.execute("""
        INSERT INTO google_periods
            (period_name, owner_email, spreadsheet_name, spreadsheet_url, webhook_url,
             date_from, date_to, is_active, auto_sync_enabled, sync_on_status_change,
             last_synced_at, last_sync_status, last_sync_message, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, NULL, 1, ?, ?, NULL, 'Belum Terhubung',
                'Periode baru dibuat. Uji koneksi untuk memulai sinkronisasi.', ?, ?)
        """, (
            period_name.strip(), owner_email.strip(), spreadsheet_name.strip(),
            spreadsheet_url.strip(), webhook_url.strip(), date_from,
            1 if auto_sync_enabled else 0, 1 if sync_on_status_change else 0,
            now_iso, now_iso
        ))
        new_id = cursor.lastrowid
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM google_periods WHERE id = ?", (new_id,))
        return dict(cursor.fetchone())

def activate_google_period(period_id: int) -> Dict[str, Any]:
    """Switch the active period to a specific past period (re-open archive)."""
    now_iso = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    today = datetime.now().strftime("%Y-%m-%d")
    with get_db() as conn:
        cursor = conn.cursor()
        # Deactivate current
        cursor.execute(
            "UPDATE google_periods SET is_active = 0, date_to = ?, updated_at = ? WHERE is_active = 1",
            (today, now_iso)
        )
        # Activate target
        cursor.execute(
            "UPDATE google_periods SET is_active = 1, date_to = NULL, updated_at = ? WHERE id = ?",
            (now_iso, period_id)
        )
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM google_periods WHERE id = ?", (period_id,))
        row = cursor.fetchone()
        if not row:
            raise ValueError(f"Periode ID {period_id} tidak ditemukan.")
        return dict(row)

def _update_period_sync_status(period_id: int, synced_at: str, status: str, message: str) -> None:
    """Internal helper: update sync status fields on a google_period row."""
    now_iso = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            UPDATE google_periods
            SET last_synced_at = ?, last_sync_status = ?, last_sync_message = ?, updated_at = ?
            WHERE id = ?
        """, (synced_at, status, message, now_iso, period_id))

def sync_period_transactions(period_id: int) -> Dict[str, Any]:
    """Bulk-push transactions from a specific period (filtered by date_from/date_to) to its Sheets webhook."""
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM google_periods WHERE id = ?", (period_id,))
        row = cursor.fetchone()
    if not row:
        raise ValueError(f"Periode ID {period_id} tidak ditemukan.")
    period = dict(row)
    webhook_url = (period.get("webhook_url") or "").strip()
    if not webhook_url:
        raise ValueError("Webhook URL belum diisi untuk periode ini.")

    date_from = period.get("date_from") or "2000-01-01"
    date_to = period.get("date_to") or datetime.now().strftime("%Y-%m-%d")

    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            SELECT t.*, u_cust.name AS customer_name, u_cust.phone AS customer_phone,
                   u_staff.name AS staff_name, s.name AS service_name,
                   m.machine_code, t.status AS status_label_id
            FROM transactions t
            LEFT JOIN users u_cust ON t.customer_id = u_cust.id
            LEFT JOIN users u_staff ON t.staff_id = u_staff.id
            LEFT JOIN services s ON t.service_id = s.id
            LEFT JOIN machines m ON t.machine_id = m.id
            WHERE DATE(t.created_at) BETWEEN ? AND ?
            ORDER BY t.created_at ASC
        """, (date_from, date_to))
        rows = cursor.fetchall()

    all_txs = [dict(r) for r in rows]
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    items = [{
        "timestamp": tx.get("created_at", now_str),
        "transaction_code": tx.get("transaction_code", ""),
        "customer_name": tx.get("customer_name", ""),
        "customer_phone": tx.get("customer_phone", ""),
        "service_name": tx.get("service_name", ""),
        "service_type": tx.get("service_type", "wash_and_dry"),
        "machine_code": tx.get("machine_code") or "-",
        "weight_kg": tx.get("weight_kg", 0.0),
        "total_cost": tx.get("total_cost", 0.0),
        "payment_method": tx.get("payment_method", "cash"),
        "payment_status": tx.get("payment_status", "unpaid"),
        "shelf_number": tx.get("shelf_number") or "-",
        "status": tx.get("status_label_id") or tx.get("status", ""),
        "estimated_completion_time": tx.get("estimated_completion_time", ""),
        "staff_name": tx.get("staff_name") or "Kasir"
    } for tx in all_txs]

    payload = {"event": "BULK_SYNC", "timestamp": now_str, "count": len(items), "items": items}
    req = urllib.request.Request(
        webhook_url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", "User-Agent": "PrestigeLaundry/1.0"}
    )
    with urllib.request.urlopen(req, timeout=10) as response:
        status_code = response.status
        _update_period_sync_status(period_id, now_str, "Terhubung",
                                   f"Sinkronisasi massal {len(items)} transaksi berhasil (HTTP {status_code}).")
        return {
            "success": True,
            "count": len(items),
            "period_name": period["period_name"],
            "message": f"Berhasil mengirim {len(items)} transaksi periode '{period['period_name']}' ke Google Spreadsheet."
        }

def get_google_integration_settings() -> Dict[str, Any]:
    """Retrieve Owner's Google Drive and Google Sheets integration settings."""
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM google_integration WHERE id = 1")
        row = cursor.fetchone()
        if not row:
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
            cursor.execute("SELECT * FROM google_integration WHERE id = 1")
            row = cursor.fetchone()
        return dict(row)

def save_google_integration_settings(updates: Dict[str, Any]) -> Dict[str, Any]:
    """Update Google integration credentials and sync switches."""
    fields = []
    values = []
    now_iso = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    for k in [
        "owner_email", "spreadsheet_name", "spreadsheet_url", "webhook_url",
        "drive_folder_id", "auto_sync_enabled", "sync_on_status_change",
        "last_synced_at", "last_sync_status", "last_sync_message"
    ]:
        if k in updates and updates[k] is not None:
            fields.append(f"{k} = ?")
            values.append(updates[k])
    fields.append("updated_at = ?")
    values.append(now_iso)

    values.append(1)  # Target row id = 1
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(f"UPDATE google_integration SET {', '.join(fields)} WHERE id = ?", tuple(values))
    return get_google_integration_settings()

def dispatch_google_sync(tx_data: Optional[Dict[str, Any]], event_type: str = "TRANSACTION_UPDATED") -> bool:
    """Dispatches transaction event to Google Spreadsheet via Apps Script Webhook.
    Prioritizes active google_period; falls back to google_integration settings."""
    if not tx_data:
        return False
    try:
        # Try active period first
        period = get_active_google_period()
        if period:
            webhook_url = (period.get("webhook_url") or "").strip()
            if event_type == "TRANSACTION_CREATED" and not period.get("auto_sync_enabled"):
                return False
            if event_type == "STATUS_CHANGED" and not period.get("sync_on_status_change"):
                return False
            use_period = True
        else:
            settings = get_google_integration_settings()
            webhook_url = (settings.get("webhook_url") or "").strip()
            if event_type == "TRANSACTION_CREATED" and not settings.get("auto_sync_enabled"):
                return False
            if event_type == "STATUS_CHANGED" and not settings.get("sync_on_status_change"):
                return False
            use_period = False

        if not webhook_url:
            return False

        now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        payload = {
            "event": event_type,
            "timestamp": now_str,
            "transaction_code": tx_data.get("transaction_code", ""),
            "customer_name": tx_data.get("customer_name", ""),
            "customer_phone": tx_data.get("customer_phone", ""),
            "service_name": tx_data.get("service_name", ""),
            "service_type": tx_data.get("service_type", "wash_and_dry"),
            "machine_code": tx_data.get("machine_code") or "-",
            "weight_kg": tx_data.get("weight_kg", 0.0),
            "total_cost": tx_data.get("total_cost", 0.0),
            "payment_method": tx_data.get("payment_method", "cash"),
            "payment_status": tx_data.get("payment_status", "unpaid"),
            "shelf_number": tx_data.get("shelf_number") or "-",
            "status": tx_data.get("status_label_id") or tx_data.get("status", ""),
            "start_time": tx_data.get("start_time", ""),
            "estimated_completion_time": tx_data.get("estimated_completion_time", ""),
            "staff_name": tx_data.get("staff_name") or "Kasir"
        }

        req = urllib.request.Request(
            webhook_url,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json", "User-Agent": "PrestigeLaundry/1.0"}
        )
        with urllib.request.urlopen(req, timeout=4) as response:
            status_code = response.status
            now_str2 = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            if use_period and period:
                _update_period_sync_status(period["id"], now_str2, "Terhubung",
                                           f"Sinkronisasi {event_type} berhasil (HTTP {status_code}).")
            else:
                save_google_integration_settings({
                    "last_synced_at": now_str2,
                    "last_sync_status": "Terhubung",
                    "last_sync_message": f"Sinkronisasi {event_type} berhasil (HTTP {status_code})."
                })
            return True
    except Exception as e:
        now_str2 = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        try:
            period = get_active_google_period()
            if period:
                _update_period_sync_status(period["id"], now_str2, "Gagal Sinkron", str(e)[:150])
            else:
                save_google_integration_settings({
                    "last_synced_at": now_str2,
                    "last_sync_status": "Gagal Sinkron",
                    "last_sync_message": str(e)[:150]
                })
        except Exception:
            pass
        return False

def sync_all_transactions_to_google() -> Dict[str, Any]:
    """Bulk pushes all transactions from SQLite to Google Spreadsheet."""
    settings = get_google_integration_settings()
    webhook_url = (settings.get("webhook_url") or "").strip()
    if not webhook_url:
        raise ValueError("URL Webhook Google Apps Script belum diisi di pengaturan Owner.")

    all_txs = get_all_transactions(limit=1000)
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    items = []
    for tx in reversed(all_txs):
        items.append({
            "timestamp": tx.get("created_at", now_str),
            "transaction_code": tx.get("transaction_code", ""),
            "customer_name": tx.get("customer_name", ""),
            "customer_phone": tx.get("customer_phone", ""),
            "service_name": tx.get("service_name", ""),
            "service_type": tx.get("service_type", "wash_and_dry"),
            "machine_code": tx.get("machine_code") or "-",
            "weight_kg": tx.get("weight_kg", 0.0),
            "total_cost": tx.get("total_cost", 0.0),
            "payment_method": tx.get("payment_method", "cash"),
            "payment_status": tx.get("payment_status", "unpaid"),
            "shelf_number": tx.get("shelf_number") or "-",
            "status": tx.get("status_label_id") or tx.get("status", ""),
            "estimated_completion_time": tx.get("estimated_completion_time", ""),
            "staff_name": tx.get("staff_name") or "Kasir"
        })

    payload = {
        "event": "BULK_SYNC",
        "timestamp": now_str,
        "count": len(items),
        "items": items
    }

    req = urllib.request.Request(
        webhook_url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", "User-Agent": "PrestigeLaundry/1.0"}
    )
    with urllib.request.urlopen(req, timeout=10) as response:
        status_code = response.status
        save_google_integration_settings({
            "last_synced_at": now_str,
            "last_sync_status": "Terhubung",
            "last_sync_message": f"Sinkronisasi massal {len(items)} transaksi berhasil (HTTP {status_code})."
        })
        return {
            "success": True,
            "count": len(items),
            "message": f"Berhasil mengirim {len(items)} transaksi ke Google Spreadsheet."
        }

def test_google_sheet_webhook(webhook_url: str) -> Dict[str, Any]:
    """Test webhook connectivity by sending a test payload."""
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    payload = {
        "event": "TEST_CONNECTION",
        "timestamp": now_str,
        "message": "Uji coba koneksi Prestige Laundry ke Google Spreadsheet.",
        "transaction_code": "PL-TEST-001",
        "customer_name": "Uji Coba Sistem",
        "customer_phone": "081200000000",
        "service_name": "Uji Koneksi Apps Script",
        "service_type": "wash_and_dry",
        "machine_code": "WS-TEST",
        "weight_kg": 5.0,
        "total_cost": 25000,
        "payment_method": "cash",
        "payment_status": "paid",
        "shelf_number": "Rak A-01",
        "status": "Tes Terhubung",
        "estimated_completion_time": now_str,
        "staff_name": "Sistem Admin"
    }

    req = urllib.request.Request(
        webhook_url.strip(),
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", "User-Agent": "PrestigeLaundry/1.0"}
    )
    with urllib.request.urlopen(req, timeout=8) as response:
        status_code = response.status
        save_google_integration_settings({
            "last_synced_at": now_str,
            "last_sync_status": "Terhubung",
            "last_sync_message": f"Uji coba koneksi berhasil (HTTP {status_code})."
        })
        return {
            "success": True,
            "status_code": status_code,
            "message": "Koneksi ke Google Apps Script berhasil! Baris tes telah dikirim ke Google Sheet."
        }

def generate_transactions_csv() -> str:
    """Generate clean CSV text of all transactions for live import in Google Sheets."""
    all_txs = get_all_transactions(limit=2000)
    output = io.StringIO()
    writer = csv.writer(output)

    writer.writerow([
        "Waktu Transaksi", "Kode Transaksi", "Nama Pelanggan", "No WhatsApp",
        "Paket Layanan", "Tipe Layanan", "Mesin", "Berat (Kg)", "Total Biaya (Rp)",
        "Metode Pembayaran", "Status Pembayaran", "No Rak",
        "Status Terkini", "Estimasi Selesai", "Kasir / Operator"
    ])

    for tx in all_txs:
        writer.writerow([
            tx.get("created_at", ""),
            tx.get("transaction_code", ""),
            tx.get("customer_name", ""),
            tx.get("customer_phone", ""),
            tx.get("service_name", ""),
            tx.get("service_type", "wash_and_dry"),
            tx.get("machine_code") or "-",
            tx.get("weight_kg", 0.0),
            int(tx.get("total_cost", 0.0)),
            (tx.get("payment_method") or "cash").upper(),
            "LUNAS" if tx.get("payment_status") == "paid" else "BELUM LUNAS",
            tx.get("shelf_number") or "-",
            tx.get("status_label_id") or tx.get("status", ""),
            tx.get("estimated_completion_time", ""),
            tx.get("staff_name") or "Kasir"
        ])

    return output.getvalue()

def generate_transactions_excel() -> bytes:
    """Generate styled Excel workbook (.xlsx) directly with openpyxl."""
    all_txs = get_all_transactions(limit=2000)
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Rekap Transaksi Laundry"

    headers = [
        "Waktu Transaksi", "Kode Transaksi", "Nama Pelanggan", "No WhatsApp",
        "Paket Layanan", "Tipe Layanan", "Mesin", "Berat (Kg)", "Total Biaya (Rp)",
        "Metode Pembayaran", "Status Pembayaran", "No Rak",
        "Status Terkini", "Estimasi Selesai", "Kasir / Operator"
    ]
    ws.append(headers)

    header_font = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
    header_fill = PatternFill(start_color="0284C7", end_color="0284C7", fill_type="solid")
    header_align = Alignment(horizontal="center", vertical="center")

    for col_idx in range(1, len(headers) + 1):
        cell = ws.cell(row=1, column=col_idx)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = header_align

    for tx in all_txs:
        ws.append([
            tx.get("created_at", ""),
            tx.get("transaction_code", ""),
            tx.get("customer_name", ""),
            tx.get("customer_phone", ""),
            tx.get("service_name", ""),
            tx.get("service_type", "wash_and_dry"),
            tx.get("machine_code") or "-",
            tx.get("weight_kg", 0.0),
            int(tx.get("total_cost", 0.0)),
            (tx.get("payment_method") or "cash").upper(),
            "LUNAS" if tx.get("payment_status") == "paid" else "BELUM LUNAS",
            tx.get("shelf_number") or "-",
            tx.get("status_label_id") or tx.get("status", ""),
            tx.get("estimated_completion_time", ""),
            tx.get("staff_name") or "Kasir"
        ])

    # Adjust column widths
    for col in ws.columns:
        max_len = 0
        col_letter = col[0].column_letter
        for cell in col:
            val = str(cell.value or "")
            if len(val) > max_len:
                max_len = len(val)
        ws.column_dimensions[col_letter].width = max(max_len + 3, 12)

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()

def generate_report_pdf() -> bytes:
    """Generate landscape PDF report of laundry transactions using ReportLab."""
    from reportlab.lib.pagesizes import landscape, A4
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib import colors

    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=landscape(A4),
        rightMargin=20,
        leftMargin=20,
        topMargin=20,
        bottomMargin=20
    )
    elements = []
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        'TitleStyle',
        parent=styles['Heading1'],
        fontSize=14,
        leading=18,
        textColor=colors.HexColor('#0f172a'),
        alignment=1
    )
    elements.append(Paragraph("<b>PRESTIGE LAUNDRY - REKAPITULASI LAPORAN DATA TRANSAKSI</b>", title_style))
    elements.append(Spacer(1, 10))

    txs = get_all_transactions(limit=500)
    data = [
        ["No", "Waktu", "Kode Order", "Pelanggan", "Layanan", "Berat (kg)", "Total (Rp)", "Bayar", "Status"]
    ]
    for idx, t in enumerate(txs):
        data.append([
            str(idx + 1),
            str(t.get("created_at", ""))[:16],
            str(t.get("transaction_code", "")),
            str(t.get("customer_name") or "Walk-in")[:15],
            str(t.get("service_name") or "-")[:15],
            f"{t.get('weight_kg', 0):.1f}" if t.get('weight_kg') else "-",
            f"Rp {int(t.get('total_cost') or t.get('total_amount') or 0):,}",
            "Lunas" if t.get("payment_status") == "paid" else "Belum",
            str(t.get("status", "")).upper()
        ])

    table = Table(data, colWidths=[25, 90, 80, 110, 110, 60, 90, 50, 70])
    table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#4f46e5')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, 0), 8),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('ALIGN', (6, 1), (6, -1), 'RIGHT'),
        ('ALIGN', (3, 1), (4, -1), 'LEFT'),
        ('BOTTOMPADDING', (0, 0), (-1, 0), 5),
        ('TOPPADDING', (0, 0), (-1, 0), 5),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#cbd5e1')),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#f8fafc')]),
        ('FONTNAME', (0, 1), (-1, -1), 'Helvetica'),
        ('FONTSIZE', (0, 1), (-1, -1), 7),
    ]))
    elements.append(table)
    doc.build(elements)
    return buffer.getvalue()


# ============================================================================
# SHELVES MANAGEMENT CRUD (KELOLA RAK)
# ============================================================================

def create_shelf(
    shelf_code: str,
    name: str,
    shelf_type: str = "shelf",
    capacity: int = 1,
    notes: Optional[str] = None
) -> int:
    """Create a new storage shelf or hanger location."""
    now_iso = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(
            """
            INSERT INTO shelves (shelf_code, name, shelf_type, capacity, notes, is_active, created_at)
            VALUES (?, ?, ?, ?, ?, 1, ?)
            """,
            (shelf_code.strip().upper(), name.strip(), shelf_type, capacity, notes, now_iso)
        )
        return cursor.lastrowid

def get_all_shelves(only_active: bool = True) -> List[Dict[str, Any]]:
    """Fetch all shelves with dynamic occupancy detection."""
    with get_db() as conn:
        cursor = conn.cursor()
        sql = "SELECT * FROM shelves"
        if only_active:
            sql += " WHERE is_active = 1"
        sql += " ORDER BY shelf_code ASC"
        cursor.execute(sql)
        shelves = [dict(r) for r in cursor.fetchall()]

        # Query all active transactions currently on a shelf
        cursor.execute(
            """
            SELECT t.shelf_number, t.transaction_code, c.name as customer_name
            FROM transactions t
            LEFT JOIN users c ON t.customer_id = c.id
            WHERE t.shelf_number IS NOT NULL AND t.shelf_number != ''
              AND t.status IN ('Ready for Pickup', 'Completed', 'Washing', 'Drying', 'Machine Assigned')
            """
        )
        occupied_map = {}
        for row in cursor.fetchall():
            shelf_key = row["shelf_number"].strip().upper()
            occupied_map[shelf_key] = {
                "transaction_code": row["transaction_code"],
                "customer_name": row["customer_name"]
            }

        for s in shelves:
            s_code = s["shelf_code"].strip().upper()
            s_name = s["name"].strip().upper()
            occ = occupied_map.get(s_code) or occupied_map.get(s_name)
            if occ:
                s["is_occupied"] = True
                s["active_transaction_code"] = occ["transaction_code"]
                s["active_customer_name"] = occ["customer_name"]
            else:
                s["is_occupied"] = False
                s["active_transaction_code"] = None
                s["active_customer_name"] = None

        return shelves

def get_shelf_by_id(shelf_id: int) -> Optional[Dict[str, Any]]:
    """Fetch single shelf by ID."""
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM shelves WHERE id = ?", (shelf_id,))
        row = cursor.fetchone()
        return dict(row) if row else None

def update_shelf(shelf_id: int, updates: Optional[Dict[str, Any]] = None, **kwargs) -> Optional[Dict[str, Any]]:
    """Update shelf details."""
    data = dict(updates or {})
    data.update(kwargs)
    if not data:
        return get_shelf_by_id(shelf_id)
    with get_db() as conn:
        cursor = conn.cursor()
        fields = []
        values = []
        for k, v in data.items():
            fields.append(f"{k} = ?")
            values.append(v)
        values.append(shelf_id)
        cursor.execute(f"UPDATE shelves SET {', '.join(fields)} WHERE id = ?", tuple(values))
    return get_shelf_by_id(shelf_id)

def delete_shelf(shelf_id: int) -> bool:
    """Delete a storage shelf."""
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("DELETE FROM shelves WHERE id = ?", (shelf_id,))
        return cursor.rowcount > 0


# ============================================================================
# INVENTORY SUPPLIES CRUD (KELOLA PERSEDIAAN BAHAN LAUNDRY)
# ============================================================================

def create_inventory_item(
    item_code: str,
    name: str,
    category: str,
    current_stock: float = 0.0,
    min_stock_alert: float = 10.0,
    unit: str = "ml",
    deduct_trigger: str = "wash",
    deduct_amount: float = 0.0,
    deduct_mode: str = "per_load",
    cost_per_unit: float = 0.0,
    notes: Optional[str] = None
) -> int:
    """Create a new laundry supply inventory item."""
    now_iso = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(
            """
            INSERT INTO inventory (
                item_code, name, category, current_stock, min_stock_alert,
                unit, deduct_trigger, deduct_amount, deduct_mode, cost_per_unit, notes, created_at, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                item_code.strip().upper(), name.strip(), category, current_stock,
                min_stock_alert, unit, deduct_trigger, deduct_amount, deduct_mode,
                cost_per_unit, notes, now_iso, now_iso
            )
        )
        inv_id = cursor.lastrowid
        # Record initial stock log
        if current_stock > 0:
            cursor.execute(
                """
                INSERT INTO inventory_logs (
                    inventory_id, change_type, amount, current_stock_after, notes, created_at
                )
                VALUES (?, 'initial_stock', ?, ?, 'Stok awal saat pendaftaran item', ?)
                """,
                (inv_id, current_stock, current_stock, now_iso)
            )
        return inv_id

def get_all_inventory() -> List[Dict[str, Any]]:
    """Fetch all laundry inventory supplies with stock health alerts."""
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM inventory ORDER BY category ASC, id ASC")
        rows = cursor.fetchall()
        items = []
        for r in rows:
            it = dict(r)
            stock = it["current_stock"]
            alert = it["min_stock_alert"]
            if stock <= 0:
                it["status"] = "empty" # Habis
            elif stock <= alert:
                it["status"] = "warning" # Menipis
            else:
                it["status"] = "safe" # Aman
            items.append(it)
        return items

def get_inventory_by_id(inv_id: int) -> Optional[Dict[str, Any]]:
    """Fetch single inventory item by ID."""
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM inventory WHERE id = ?", (inv_id,))
        row = cursor.fetchone()
        if not row:
            return None
        it = dict(row)
        if it["current_stock"] <= 0:
            it["status"] = "empty"
        elif it["current_stock"] <= it["min_stock_alert"]:
            it["status"] = "warning"
        else:
            it["status"] = "safe"
        return it

def update_inventory(inv_id: int, updates: Dict[str, Any]) -> bool:
    """Update inventory fields."""
    if not updates:
        return False
    updates["updated_at"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_db() as conn:
        cursor = conn.cursor()
        fields = []
        values = []
        for k, v in updates.items():
            fields.append(f"{k} = ?")
            values.append(v)
        values.append(inv_id)
        cursor.execute(f"UPDATE inventory SET {', '.join(fields)} WHERE id = ?", tuple(values))
        return cursor.rowcount > 0

def restock_inventory(
    inv_id: int,
    amount: Optional[float] = None,
    quantity: Optional[float] = None,
    user_id: Optional[int] = None,
    notes: Optional[str] = None,
    cost: Optional[float] = None
) -> Dict[str, Any]:
    """Add stock to an inventory supply with audit log."""
    actual_amount = amount if amount is not None else (quantity if quantity is not None else 0.0)
    now_iso = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT current_stock, unit, name FROM inventory WHERE id = ?", (inv_id,))
        row = cursor.fetchone()
        if not row:
            raise ValueError("Item persediaan tidak ditemukan.")
        
        current = row["current_stock"]
        new_stock = round(current + actual_amount, 2)

        cursor.execute("UPDATE inventory SET current_stock = ?, updated_at = ? WHERE id = ?", (new_stock, now_iso, inv_id))
        
        log_notes = notes or f"Penambahan stok +{actual_amount} {row['unit']}"
        if cost:
            log_notes += f" (Biaya: Rp {int(cost):,})"

        cursor.execute(
            """
            INSERT INTO inventory_logs (
                inventory_id, change_type, amount, current_stock_after, user_id, notes, created_at
            )
            VALUES (?, 'restock', ?, ?, ?, ?, ?)
            """,
            (inv_id, actual_amount, new_stock, user_id, log_notes, now_iso)
        )
        return {"id": inv_id, "name": row["name"], "previous_stock": current, "current_stock": new_stock, "unit": row["unit"]}

def update_inventory_consumption_policy(
    inv_id: int,
    deduct_amount: float,
    unit: str,
    deduct_mode: str = "per_load",
    deduct_trigger: str = "wash",
    min_stock_alert: Optional[float] = None
) -> Optional[Dict[str, Any]]:
    """Configure how much of this supply is deducted per order/process/cycle."""
    now_iso = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_db() as conn:
        cursor = conn.cursor()
        if min_stock_alert is not None:
            cursor.execute(
                """
                UPDATE inventory
                SET deduct_amount = ?, unit = ?, deduct_mode = ?, deduct_trigger = ?, min_stock_alert = ?, updated_at = ?
                WHERE id = ?
                """,
                (deduct_amount, unit, deduct_mode, deduct_trigger, min_stock_alert, now_iso, inv_id)
            )
        else:
            cursor.execute(
                """
                UPDATE inventory
                SET deduct_amount = ?, unit = ?, deduct_mode = ?, deduct_trigger = ?, updated_at = ?
                WHERE id = ?
                """,
                (deduct_amount, unit, deduct_mode, deduct_trigger, now_iso, inv_id)
            )
    return get_inventory_by_id(inv_id)

def adjust_inventory(
    inv_id: int,
    amount: float,
    user_id: Optional[int] = None,
    reason: Optional[str] = None
) -> Dict[str, Any]:
    """Manual adjustment / deduction / correction of stock."""
    now_iso = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT current_stock, unit, name FROM inventory WHERE id = ?", (inv_id,))
        row = cursor.fetchone()
        if not row:
            raise ValueError("Item persediaan tidak ditemukan.")

        current = row["current_stock"]
        new_stock = max(0.0, round(current + amount, 2)) # amount can be negative for deduction

        cursor.execute("UPDATE inventory SET current_stock = ?, updated_at = ? WHERE id = ?", (new_stock, now_iso, inv_id))

        cursor.execute(
            """
            INSERT INTO inventory_logs (
                inventory_id, change_type, amount, current_stock_after, user_id, notes, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (inv_id, 'manual_adjust' if amount < 0 else 'correction', amount, new_stock, user_id, reason or 'Penyesuaian stok manual', now_iso)
        )
        return {"id": inv_id, "name": row["name"], "previous_stock": current, "new_stock": new_stock, "unit": row["unit"]}

def get_inventory_logs(inv_id: Optional[int] = None, limit: int = 50) -> List[Dict[str, Any]]:
    """Query audit logs of inventory usage and restocks."""
    with get_db() as conn:
        cursor = conn.cursor()
        sql = """
            SELECT l.*, i.name as item_name, i.unit, u.name as user_name, t.transaction_code
            FROM inventory_logs l
            JOIN inventory i ON l.inventory_id = i.id
            LEFT JOIN users u ON l.user_id = u.id
            LEFT JOIN transactions t ON l.transaction_id = t.id
            WHERE 1=1
        """
        params = []
        if inv_id:
            sql += " AND l.inventory_id = ?"
            params.append(inv_id)
        sql += " ORDER BY l.id DESC LIMIT ?"
        params.append(limit)
        cursor.execute(sql, tuple(params))
        return [dict(r) for r in cursor.fetchall()]

def auto_deduct_inventory_for_transaction(
    transaction_id: int,
    trigger_event: Optional[str] = None,
    weight_kg: Optional[float] = None,
    user_id: Optional[int] = None,
    trigger: Optional[str] = None
) -> List[Dict[str, Any]]:
    """Automatically deduct laundry supplies when transaction hits specific process trigger."""
    ev = trigger_event or trigger or "order_create"
    now_iso = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    deductions = []
    with get_db() as conn:
        cursor = conn.cursor()
        actual_weight = weight_kg
        if actual_weight is None and transaction_id:
            cursor.execute("SELECT weight_kg FROM transactions WHERE id = ?", (transaction_id,))
            tx_row = cursor.fetchone()
            if tx_row and tx_row["weight_kg"]:
                actual_weight = float(tx_row["weight_kg"])
        if actual_weight is None:
            actual_weight = 1.0

        if ev == 'order_create':
            cursor.execute("""
                SELECT * FROM inventory
                WHERE (deduct_trigger = 'order_create' OR item_code IN ('INV-DET', 'INV-SFT'))
                  AND deduct_amount > 0
            """)
        else:
            cursor.execute("""
                SELECT * FROM inventory
                WHERE deduct_trigger = ? AND deduct_amount > 0
            """, (ev,))
        items = cursor.fetchall()
        for it in items:
            inv_id = it["id"]

            # Guard against duplicate deduction for this transaction
            if transaction_id:
                cursor.execute("""
                    SELECT id FROM inventory_logs
                    WHERE transaction_id = ? AND inventory_id = ? AND change_type = 'auto_deduct'
                """, (transaction_id, inv_id))
                if cursor.fetchone():
                    continue

            rate = it["deduct_amount"]
            mode = it["deduct_mode"]

            if mode == "per_kg":
                qty = round(rate * max(1.0, actual_weight), 2)
            else: # per_load or per_order
                qty = rate

            current = it["current_stock"]
            new_stock = max(0.0, round(current - qty, 2))

            cursor.execute("UPDATE inventory SET current_stock = ?, updated_at = ? WHERE id = ?", (new_stock, now_iso, inv_id))
            note_str = f"Auto pemakaian {qty} {it['unit']} untuk pesanan #{transaction_id}"
            if it['item_code'] == 'INV-DET':
                note_str = f"Auto pemakaian sabun cuci 60 ml (2 pcs @ 30ml) untuk pesanan #{transaction_id}"
            cursor.execute(
                """
                INSERT INTO inventory_logs (
                    inventory_id, change_type, amount, current_stock_after, transaction_id, user_id, notes, created_at
                )
                VALUES (?, 'auto_deduct', ?, ?, ?, ?, ?, ?)
                """,
                (inv_id, -qty, new_stock, transaction_id, user_id, note_str, now_iso)
            )
            deductions.append({"item": it["name"], "deducted": qty, "unit": it["unit"], "remaining": new_stock})
    return deductions


