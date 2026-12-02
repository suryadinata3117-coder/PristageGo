"""
Prestige Laundry - Maintenance Request CRUD
Handles: machine hour tracking, auto-schedule trigger, staff requests, owner approval flow.
"""

from datetime import datetime, timedelta
from typing import Optional, List, Dict, Any
from app.database import get_db


def get_all_maintenance_requests(status: Optional[str] = None) -> List[Dict[str, Any]]:
    """List all maintenance requests with machine and user info."""
    with get_db() as conn:
        cursor = conn.cursor()
        sql = """
            SELECT mr.*, m.name as machine_name, m.machine_code,
                   u.name as requester_name, a.name as approver_name
            FROM maintenance_requests mr
            JOIN machines m ON mr.machine_id = m.id
            JOIN users u ON mr.requested_by = u.id
            LEFT JOIN users a ON mr.approved_by = a.id
            WHERE 1=1
        """
        params = []
        if status:
            sql += " AND mr.status = ?"
            params.append(status)
        sql += " ORDER BY mr.created_at DESC"
        cursor.execute(sql, params)
        return [dict(r) for r in cursor.fetchall()]


def get_maintenance_requests_for_machine(machine_id: int) -> List[Dict[str, Any]]:
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            SELECT mr.*, u.name as requester_name
            FROM maintenance_requests mr
            JOIN users u ON mr.requested_by = u.id
            WHERE mr.machine_id = ?
            ORDER BY mr.created_at DESC
        """, (machine_id,))
        return [dict(r) for r in cursor.fetchall()]


def create_maintenance_request(
    machine_id: int,
    requested_by: int,
    reason: str,
    scheduled_at: Optional[str] = None,
    is_auto: int = 0
) -> Dict[str, Any]:
    """Staff submits a maintenance request (or system auto-creates one)."""
    now_iso = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO maintenance_requests
                (machine_id, requested_by, reason, status, scheduled_at, is_auto, created_at, updated_at)
            VALUES (?, ?, ?, 'pending', ?, ?, ?, ?)
        """, (machine_id, requested_by, reason, scheduled_at, is_auto, now_iso, now_iso))
        req_id = cursor.lastrowid
        # Notify owner(s) about the new maintenance request
        cursor.execute("SELECT id FROM users WHERE role = 'owner'")
        owners = cursor.fetchall()
        cursor.execute("SELECT name, machine_code FROM machines WHERE id = ?", (machine_id,))
        mach = cursor.fetchone()
        mach_label = f"{mach['name']} ({mach['machine_code']})" if mach else f"Mesin #{machine_id}"
        for owner in owners:
            cursor.execute("""
                INSERT INTO notifications (user_id, title, message, is_read, created_at)
                VALUES (?, ?, ?, 0, ?)
            """, (
                owner["id"],
                "📋 Permintaan Jadwal Maintenance",
                f"{'[AUTO] ' if is_auto else ''}Permintaan maintenance untuk {mach_label}: {reason}",
                now_iso
            ))
        cursor.execute("SELECT * FROM maintenance_requests WHERE id = ?", (req_id,))
        return dict(cursor.fetchone())


def approve_maintenance_request(
    req_id: int,
    approved_by: int,
    scheduled_at: str,
    owner_notes: Optional[str] = None
) -> Dict[str, Any]:
    """Owner approves and sets official schedule date."""
    now_iso = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            UPDATE maintenance_requests
            SET status = 'approved', approved_by = ?, scheduled_at = ?, owner_notes = ?, updated_at = ?
            WHERE id = ?
        """, (approved_by, scheduled_at, owner_notes, now_iso, req_id))
        # Also update machine's maintenance_scheduled_at
        cursor.execute("SELECT machine_id FROM maintenance_requests WHERE id = ?", (req_id,))
        req = cursor.fetchone()
        if req:
            cursor.execute("""
                UPDATE machines SET maintenance_scheduled_at = ?, maintenance_notes = ?, updated_at = ?
                WHERE id = ?
            """, (scheduled_at, owner_notes or '', now_iso, req["machine_id"]))
            # Notify all staff
            cursor.execute("SELECT id FROM users WHERE role = 'staff'")
            staff_list = cursor.fetchall()
            cursor.execute("SELECT name, machine_code FROM machines WHERE id = ?", (req["machine_id"],))
            mach = cursor.fetchone()
            mach_label = f"{mach['name']} ({mach['machine_code']})" if mach else "Mesin"
            for stf in staff_list:
                cursor.execute("""
                    INSERT INTO notifications (user_id, title, message, is_read, created_at)
                    VALUES (?, ?, ?, 0, ?)
                """, (
                    stf["id"],
                    "✅ Jadwal Maintenance Disetujui",
                    f"Maintenance {mach_label} dijadwalkan pada {scheduled_at}. {owner_notes or ''}",
                    now_iso
                ))
        cursor.execute("SELECT * FROM maintenance_requests WHERE id = ?", (req_id,))
        return dict(cursor.fetchone())


def reject_maintenance_request(req_id: int, approved_by: int, owner_notes: str) -> Dict[str, Any]:
    """Owner rejects a maintenance request."""
    now_iso = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            UPDATE maintenance_requests
            SET status = 'rejected', approved_by = ?, owner_notes = ?, updated_at = ?
            WHERE id = ?
        """, (approved_by, owner_notes, now_iso, req_id))
        cursor.execute("SELECT * FROM maintenance_requests WHERE id = ?", (req_id,))
        return dict(cursor.fetchone())


def update_maintenance_schedule(
    req_id: int,
    new_scheduled_at: str,
    owner_notes: Optional[str] = None,
    owner_id: Optional[int] = None
) -> Dict[str, Any]:
    """Owner reschedules an already-approved maintenance."""
    now_iso = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            UPDATE maintenance_requests
            SET scheduled_at = ?, owner_notes = ?, updated_at = ?
            WHERE id = ?
        """, (new_scheduled_at, owner_notes, now_iso, req_id))
        cursor.execute("SELECT machine_id FROM maintenance_requests WHERE id = ?", (req_id,))
        req = cursor.fetchone()
        if req:
            cursor.execute("""
                UPDATE machines SET maintenance_scheduled_at = ?, updated_at = ?
                WHERE id = ?
            """, (new_scheduled_at, now_iso, req["machine_id"]))
            # Notify staff of change
            cursor.execute("SELECT id FROM users WHERE role = 'staff'")
            staff_list = cursor.fetchall()
            cursor.execute("SELECT name, machine_code FROM machines WHERE id = ?", (req["machine_id"],))
            mach = cursor.fetchone()
            mach_label = f"{mach['name']} ({mach['machine_code']})" if mach else "Mesin"
            for stf in staff_list:
                cursor.execute("""
                    INSERT INTO notifications (user_id, title, message, is_read, created_at)
                    VALUES (?, ?, ?, 0, ?)
                """, (
                    stf["id"],
                    "📅 Jadwal Maintenance Diubah",
                    f"Jadwal maintenance {mach_label} diubah menjadi {new_scheduled_at}. {owner_notes or ''}",
                    now_iso
                ))
        cursor.execute("SELECT * FROM maintenance_requests WHERE id = ?", (req_id,))
        return dict(cursor.fetchone())


def mark_maintenance_done(req_id: int) -> Dict[str, Any]:
    """Mark maintenance as completed; reset machine hours."""
    now_iso = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            UPDATE maintenance_requests SET status = 'done', updated_at = ? WHERE id = ?
        """, (now_iso, req_id))
        cursor.execute("SELECT machine_id FROM maintenance_requests WHERE id = ?", (req_id,))
        req = cursor.fetchone()
        if req:
            cursor.execute("""
                UPDATE machines SET total_hours_used = 0, maintenance_scheduled_at = NULL, updated_at = ?
                WHERE id = ?
            """, (now_iso, req["machine_id"]))
        cursor.execute("SELECT * FROM maintenance_requests WHERE id = ?", (req_id,))
        return dict(cursor.fetchone())


def add_machine_hours(machine_id: int, hours: float) -> Dict[str, Any]:
    """Add usage hours to a machine. Auto-schedule maintenance if >= 80% of standard."""
    now_iso = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            UPDATE machines SET total_hours_used = total_hours_used + ?, updated_at = ?
            WHERE id = ?
        """, (hours, now_iso, machine_id))
        cursor.execute("""
            SELECT id, name, machine_code, total_hours_used, standard_maintenance_hours
            FROM machines WHERE id = ?
        """, (machine_id,))
        mach = cursor.fetchone()
        if mach:
            total = float(mach["total_hours_used"] or 0)
            standard = float(mach["standard_maintenance_hours"] or 500)
            threshold = standard * 0.8
            if total >= threshold and standard > 0:
                # Check if there's already an auto/pending request
                cursor.execute("""
                    SELECT id FROM maintenance_requests
                    WHERE machine_id = ? AND status IN ('pending', 'approved') AND is_auto = 1
                """, (machine_id,))
                existing = cursor.fetchone()
                if not existing:
                    # Auto-schedule: 1 day from now
                    auto_date = (datetime.now() + timedelta(days=1)).strftime("%Y-%m-%d %H:%M:%S")
                    # Use owner as requester
                    cursor.execute("SELECT id FROM users WHERE role = 'owner' LIMIT 1")
                    owner_row = cursor.fetchone()
                    requester_id = owner_row["id"] if owner_row else 1
                    cursor.execute("""
                        INSERT INTO maintenance_requests
                            (machine_id, requested_by, reason, status, scheduled_at, is_auto, created_at, updated_at)
                        VALUES (?, ?, ?, 'pending', ?, 1, ?, ?)
                    """, (
                        machine_id, requester_id,
                        f"Auto-jadwal: Mesin mencapai {round(total/standard*100)}% dari {standard} jam standar maintenance",
                        auto_date, now_iso, now_iso
                    ))
                    # Also update machines table so the scheduled date appears in the machine UI card immediately
                    cursor.execute("""
                        UPDATE machines SET maintenance_scheduled_at = ?, maintenance_notes = ?, updated_at = ? WHERE id = ?
                    """, (
                        auto_date,
                        f"Maintenance Otomatis ({round(total/standard*100)}% pemakaian)",
                        now_iso,
                        machine_id
                    ))
                    # Notify owner
                    if owner_row:
                        cursor.execute("""
                            INSERT INTO notifications (user_id, title, message, is_read, created_at)
                            VALUES (?, ?, ?, 0, ?)
                        """, (
                            owner_row["id"],
                            "⚠️ Maintenance Otomatis Terjadwal",
                            f"{mach['name']} ({mach['machine_code']}) telah mencapai {round(total/standard*100)}% jam standar. Maintenance dijadwalkan {auto_date}.",
                            now_iso
                        ))
        return dict(mach) if mach else {}


def get_machine_maintenance_status(machine_id: int) -> Dict[str, Any]:
    """Return machine's maintenance health status."""
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            SELECT id, name, machine_code, total_hours_used, standard_maintenance_hours,
                   maintenance_scheduled_at, maintenance_notes
            FROM machines WHERE id = ?
        """, (machine_id,))
        mach = cursor.fetchone()
        if not mach:
            return {}
        d = dict(mach)
        total = float(d.get("total_hours_used") or 0)
        standard = float(d.get("standard_maintenance_hours") or 500)
        d["usage_pct"] = round(total / standard * 100, 1) if standard > 0 else 0
        d["hours_remaining"] = max(0, round(standard - total, 1))
        return d
