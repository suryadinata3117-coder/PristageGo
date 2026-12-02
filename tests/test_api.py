"""
Prestige Laundry - Automated Test Suite
Verifies database integrity, calculations, status progressions, notifications, and RBAC security.
"""

import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import unittest
from datetime import datetime
from app.database import init_db, get_db
from app.auth import hash_password, verify_password, create_access_token, decode_access_token
from app import crud
from app.models import LaundryStatus

class TestPrestigeLaundry(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import tempfile
        import app.database
        import os
        cls.temp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
        cls.temp_db_path = Path(cls.temp_db.name)
        cls.temp_db.close()
        
        cls.orig_db_file = app.database.DB_FILE
        app.database.DB_FILE = cls.temp_db_path
        
        init_db()
        from app.seed import seed_all
        seed_all()

    @classmethod
    def tearDownClass(cls):
        import app.database
        import os
        app.database.DB_FILE = cls.orig_db_file
        if cls.temp_db_path.exists():
            try:
                os.remove(cls.temp_db_path)
            except Exception:
                pass

    def test_01_password_hashing_and_tokens(self):
        """Test PBKDF2 hashing, verification, and signed tokens."""
        raw_pw = "RahasiaKu123!"
        hashed = hash_password(raw_pw)
        self.assertTrue(verify_password(raw_pw, hashed))
        self.assertFalse(verify_password("SalahPassword", hashed))

        token = create_access_token({"user_id": 99, "role": "owner", "name": "Budi"})
        payload = decode_access_token(token)
        self.assertIsNotNone(payload)
        self.assertEqual(payload["user_id"], 99)
        self.assertEqual(payload["role"], "owner")

    def test_02_database_users_and_roles(self):
        """Verify seeded users exist with proper roles."""
        owner = crud.get_user_by_phone_or_email("owner@prestigelaundry.id")
        self.assertIsNotNone(owner)
        self.assertEqual(owner["role"], "owner")

        staff = crud.get_user_by_phone_or_email("081298765432")
        self.assertIsNotNone(staff)
        self.assertEqual(staff["role"], "staff")

        customer = crud.get_user_by_phone_or_email("081234567890")
        self.assertIsNotNone(customer)
        self.assertEqual(customer["role"], "customer")

    def test_03_services_and_cost_calculation(self):
        """Verify services pricing and duration calculations."""
        services = crud.get_all_services()
        self.assertGreater(len(services), 0)
        
        # Test flat per_load
        express = [s for s in services if s["service_code"] == "SRV-CKR"][0]
        cost_load = crud.calculate_total_cost(express, weight_kg=5.0)
        self.assertEqual(cost_load, 25000.0)

        # Test per_kg
        kiloan = [s for s in services if s["service_code"] == "SRV-KLO"][0]
        cost_kg = crud.calculate_total_cost(kiloan, weight_kg=4.5)
        self.assertEqual(cost_kg, 4.5 * 8000.0)

    def test_04_estimated_completion_time(self):
        """Verify automatic completion time calculation."""
        start_time = datetime(2026, 9, 15, 10, 0, 0)
        est = crud.calculate_completion_time(start_time, 60)
        self.assertEqual(est, "2026-09-15 11:00:00")

    def test_05_transaction_lifecycle_and_notification(self):
        """
        Verify full transaction lifecycle:
        Creation -> Machine Assigned -> Washing -> Drying -> Completed -> Ready for Pickup -> Picked Up.
        Ensure notification is dispatched when status reaches 'Ready for Pickup'.
        """
        customer = crud.get_user_by_phone_or_email("081234567890")
        staff = crud.get_user_by_phone_or_email("081298765432")
        services = crud.get_all_services()
        machines = crud.get_all_machines()

        # 1. Create transaction
        tx = crud.create_transaction(
            customer_id=customer["id"],
            staff_id=staff["id"],
            service_id=services[0]["id"],
            machine_id=machines[0]["id"],
            weight_kg=6.0,
            notes="Uji coba siklus pencucian lengkap."
        )
        self.assertIsNotNone(tx)
        self.assertTrue(tx["transaction_code"].startswith("PL-"))
        tx_id = tx["id"]

        # 2. Advance to Washing
        tx_wash, _ = crud.update_transaction_status(tx_id, LaundryStatus.WASHING.value, updated_by_user_id=staff["id"])
        self.assertEqual(tx_wash["status"], LaundryStatus.WASHING.value)

        # 3. Advance to Drying
        tx_dry, _ = crud.update_transaction_status(tx_id, LaundryStatus.DRYING.value, updated_by_user_id=staff["id"])
        self.assertEqual(tx_dry["status"], LaundryStatus.DRYING.value)

        # 4. Advance to Completed
        tx_comp, _ = crud.update_transaction_status(tx_id, LaundryStatus.COMPLETED.value, updated_by_user_id=staff["id"])
        self.assertEqual(tx_comp["status"], LaundryStatus.COMPLETED.value)
        self.assertIsNotNone(tx_comp["completed_at"])

        # 5. Advance to Ready for Pickup -> MUST trigger notification!
        tx_ready, notif = crud.update_transaction_status(
            tx_id,
            LaundryStatus.READY_FOR_PICKUP.value,
            updated_by_user_id=staff["id"]
        )
        self.assertEqual(tx_ready["status"], LaundryStatus.READY_FOR_PICKUP.value)
        self.assertIsNotNone(notif)
        self.assertTrue(notif["is_ready_for_pickup"])
        self.assertIn("Siap Diambil", notif["title"])

        # Check in-app notification record exists in DB
        user_notifs = crud.get_user_notifications(customer["id"])
        matched = [n for n in user_notifs if n["transaction_id"] == tx_id and "Siap Diambil" in n["title"]]
        self.assertTrue(len(matched) > 0)

        # 6. Advance to Picked Up
        tx_picked, _ = crud.update_transaction_status(tx_id, LaundryStatus.PICKED_UP.value, updated_by_user_id=staff["id"])
        self.assertEqual(tx_picked["status"], LaundryStatus.PICKED_UP.value)
        self.assertIsNotNone(tx_picked["picked_up_at"])

    def test_06_operational_dashboard_kpis(self):
        """Verify Owner dashboard KPI calculations."""
        stats = crud.get_operational_dashboard_stats()
        self.assertIn("revenue_today", stats)
        self.assertIn("total_machines", stats)
        self.assertIn("total_customers", stats)
        self.assertIn("services_breakdown", stats)
        self.assertGreaterEqual(stats["total_machines"], 1)
        self.assertGreaterEqual(stats["total_customers"], 1)

    def test_07_google_integration_settings(self):
        """Verify Google integration settings persistence and updates."""
        settings = crud.get_google_integration_settings()
        self.assertIsNotNone(settings)
        self.assertIn("owner_email", settings)
        self.assertIn("webhook_url", settings)

        updated = crud.save_google_integration_settings({
            "owner_email": "owner.test@gmail.com",
            "spreadsheet_name": "Prestige Laundry - Uji Integrasi",
            "webhook_url": "https://script.google.com/macros/s/test-url/exec"
        })
        self.assertEqual(updated["owner_email"], "owner.test@gmail.com")
        self.assertEqual(updated["spreadsheet_name"], "Prestige Laundry - Uji Integrasi")
        self.assertEqual(updated["webhook_url"], "https://script.google.com/macros/s/test-url/exec")

    def test_08_csv_and_excel_exports(self):
        """Verify generation of clean CSV text and binary Excel (.xlsx) files."""
        csv_content = crud.generate_transactions_csv()
        self.assertIn("Kode Transaksi", csv_content)
        self.assertIn("Nama Pelanggan", csv_content)
        self.assertIn("Total Biaya (Rp)", csv_content)

        excel_bytes = crud.generate_transactions_excel()
        self.assertGreater(len(excel_bytes), 1000)
        self.assertTrue(excel_bytes.startswith(b"PK"))  # Standard zip/xlsx file signature

    def test_09_multi_period_google_sheets(self):
        """Verify creation, activation, and listing of multi-period Google Sheets."""
        # 1. Create period 1
        p1 = crud.create_google_period(
            period_name="Rekap September 2026",
            owner_email="owner@prestigelaundry.id",
            spreadsheet_name="Prestige Laundry - Sep 2026",
            webhook_url="https://script.google.com/macros/s/sep-2026/exec",
            date_from="2026-09-01"
        )
        self.assertEqual(p1["period_name"], "Rekap September 2026")
        self.assertEqual(p1["is_active"], 1)

        # 2. Check active period
        active = crud.get_active_google_period()
        self.assertIsNotNone(active)
        self.assertEqual(active["id"], p1["id"])

        # 3. Create period 2 (should auto-close period 1)
        p2 = crud.create_google_period(
            period_name="Rekap Oktober 2026",
            owner_email="keuangan@prestigelaundry.id",
            spreadsheet_name="Prestige Laundry - Okt 2026",
            webhook_url="https://script.google.com/macros/s/okt-2026/exec",
            date_from="2026-10-01"
        )
        self.assertEqual(p2["is_active"], 1)

        # Period 1 should now be inactive
        all_periods = crud.get_all_google_periods()
        p1_found = next(p for p in all_periods if p["id"] == p1["id"])
        self.assertEqual(p1_found["is_active"], 0)
        self.assertIsNotNone(p1_found["date_to"])

        # 4. Reactivate period 1
        crud.activate_google_period(p1["id"])
        active_now = crud.get_active_google_period()
        self.assertEqual(active_now["id"], p1["id"])

    def test_10_machine_management_and_notes(self):
        """Verify machine status & detail updates, and transaction custom notes persistence."""
        import time
        unique_code = f"TM-{int(time.time()*1000)%100000}"
        # 1. Create machine
        mid = crud.create_machine(unique_code, "Mesin Uji 01", "washer", 10.0, "available")
        self.assertIsNotNone(mid)

        # 2. Update status
        crud.set_machine_status(mid, "maintenance")
        m = crud.get_machine_by_id(mid)
        self.assertEqual(m["status"], "maintenance")

        # 3. Update details
        crud.update_machine(mid, {"name": "Mesin Uji Diperbarui", "capacity_kg": 15.0})
        m_updated = crud.get_machine_by_id(mid)
        self.assertEqual(m_updated["name"], "Mesin Uji Diperbarui")
        self.assertEqual(m_updated["capacity_kg"], 15.0)

        # 4. Test transaction with custom notes
        cust = crud.get_user_by_phone_or_email("081234567890")
        srvs = crud.get_all_services()
        tx = crud.create_transaction(
            customer_id=cust["id"],
            staff_id=1,
            service_id=srvs[0]["id"],
            weight_kg=6.5,
            notes="Pakaian bayi dipisah & pewangi lavender",
            machine_id=mid
        )
        self.assertEqual(tx["notes"], "Pakaian bayi dipisah & pewangi lavender")
        self.assertTrue(any("lavender" in (l.get("notes") or "") for l in tx["logs"]))

        # 5. Update transaction status with additional note
        tx_up, _ = crud.update_transaction_status(
            tx["id"],
            "Washing",
            notes="Suhu 40C pencucian berjalan"
        )
        self.assertEqual(tx_up["notes"], "Suhu 40C pencucian berjalan")

    def test_11_payment_methods_and_status_update(self):
        """Verify payment method and status mutations."""
        cust = crud.get_user_by_phone_or_email("081234567890")
        srvs = crud.get_all_services()
        
        # Create with pay_on_pickup
        tx = crud.create_transaction(
            customer_id=cust["id"],
            staff_id=1,
            service_id=srvs[0]["id"],
            weight_kg=5.0,
            payment_method="qris",
            payment_status="pay_on_pickup"
        )
        self.assertEqual(tx["payment_method"], "qris")
        self.assertEqual(tx["payment_status"], "pay_on_pickup")

        # Kasir melunasi
        updated = crud.update_transaction_payment(tx["id"], payment_method="cash", payment_status="paid")
        self.assertEqual(updated["payment_method"], "cash")
        self.assertEqual(updated["payment_status"], "paid")

    def test_12_shelf_assignment_and_pickup_notification(self):
        """Verify shelf assignment triggers Ready for Pickup status with shelf info."""
        cust = crud.get_user_by_phone_or_email("081234567890")
        srvs = crud.get_all_services()
        tx = crud.create_transaction(
            customer_id=cust["id"],
            staff_id=1,
            service_id=srvs[0]["id"],
            weight_kg=4.0
        )
        # Staf assigns shelf "Rak B-04"
        tx_ready, notif = crud.update_transaction_shelf(tx["id"], "Rak B-04", updated_by_user_id=1)
        self.assertEqual(tx_ready["shelf_number"], "Rak B-04")
        self.assertEqual(tx_ready["status"], "Ready for Pickup")
        self.assertIsNotNone(notif)
        self.assertIn("Rak B-04", notif["message"])

    def test_13_delay_notification(self):
        """Verify staff can dispatch delay notice with new estimated time."""
        cust = crud.get_user_by_phone_or_email("081234567890")
        srvs = crud.get_all_services()
        tx = crud.create_transaction(
            customer_id=cust["id"],
            staff_id=1,
            service_id=srvs[0]["id"],
            weight_kg=5.0
        )
        new_eta = "2026-09-24 18:00:00"
        tx_delayed, notif = crud.notify_transaction_delay(
            tx["id"],
            reason="Antrean pengering padat karena hujan lebat",
            new_estimated_completion_time=new_eta,
            staff_user_id=1
        )
        self.assertEqual(tx_delayed["is_delayed"], 1)
        self.assertEqual(tx_delayed["delay_reason"], "Antrean pengering padat karena hujan lebat")
        self.assertEqual(tx_delayed["estimated_completion_time"], new_eta)
        self.assertIsNotNone(notif)
        self.assertIn("Pemberitahuan Keterlambatan", notif["title"])
        self.assertIn("hujan lebat", notif["message"])

    def test_14_dynamic_service_types_dry_and_wash_only(self):
        """Verify dry_only and wash_only services exist and carry proper attributes."""
        srvs = crud.get_all_services()
        dry_srv = next((s for s in srvs if s.get("service_type") == "dry_only"), None)
        wash_srv = next((s for s in srvs if s.get("service_type") == "wash_only"), None)

        self.assertIsNotNone(dry_srv)
        self.assertEqual(dry_srv["service_type"], "dry_only")
        self.assertIsNotNone(wash_srv)
        self.assertEqual(wash_srv["service_type"], "wash_only")

    def test_15_machine_maintenance_scheduling(self):
        """Verify scheduling maintenance marks machine as maintenance and saves schedule time & notes."""
        import time
        code = f"MC-MNT-{int(time.time()*1000)%100000}"
        mid = crud.create_machine(code, "Mesin Pengering Mnt", "dryer", 12.0, "available")
        maint_time = "2026-09-25 14:00:00"
        m = crud.schedule_machine_maintenance(mid, scheduled_at=maint_time, notes="Ganti dinamo motor dan sabuk")
        self.assertEqual(m["status"], "maintenance")
        self.assertEqual(m["maintenance_scheduled_at"], maint_time)
        self.assertEqual(m["maintenance_notes"], "Ganti dinamo motor dan sabuk")

    def test_16_shelves_crud_and_occupancy(self):
        """Verify shelf creation, retrieval, update, and active transaction occupancy."""
        shelf_id = crud.create_shelf(shelf_code="Z-99", name="Rak Uji Khusus", shelf_type="shelf", capacity=2)
        self.assertGreater(shelf_id, 0)

        shelf = crud.get_shelf_by_id(shelf_id)
        self.assertIsNotNone(shelf)
        self.assertEqual(shelf["shelf_code"], "Z-99")
        self.assertEqual(shelf["name"], "Rak Uji Khusus")

        # Update shelf
        updated = crud.update_shelf(shelf_id, name="Rak Uji Diperbarui", shelf_type="hanger", capacity=3)
        self.assertEqual(updated["name"], "Rak Uji Diperbarui")
        self.assertEqual(updated["shelf_type"], "hanger")

        # Verify listing
        all_shelves = crud.get_all_shelves()
        self.assertTrue(any(s["shelf_code"] == "Z-99" for s in all_shelves))

        # Delete shelf
        crud.delete_shelf(shelf_id)
        deleted = crud.get_shelf_by_id(shelf_id)
        self.assertIsNone(deleted)

    def test_17_inventory_and_auto_consumption_policy(self):
        """Verify inventory CRUD, restock, deduct policy, and auto deduction on laundry actions."""
        # 1. Create item
        item_id = crud.create_inventory_item(
            item_code="INV-TEST-SOAP",
            name="Sabun Wangi Uji",
            category="chemical",
            current_stock=1000.0,
            unit="ml",
            min_stock_alert=200.0,
            deduct_amount=50.0,
            deduct_mode="per_load",
            deduct_trigger="wash"
        )
        self.assertGreater(item_id, 0)

        # 2. Restock
        item = crud.restock_inventory(item_id, quantity=500.0, notes="Restock 500ml")
        self.assertEqual(item["current_stock"], 1500.0)

        # 3. Update Policy
        item = crud.update_inventory_consumption_policy(
            item_id,
            deduct_amount=60.0,
            deduct_mode="per_kg",
            deduct_trigger="wash",
            unit="ml"
        )
        self.assertEqual(item["deduct_amount"], 60.0)
        self.assertEqual(item["deduct_mode"], "per_kg")

        # 4. Trigger auto deduction for 5kg wash
        cust = crud.get_user_by_phone_or_email("081234567890")
        srvs = crud.get_all_services()
        tx = crud.create_transaction(
            customer_id=cust["id"],
            staff_id=1,
            service_id=srvs[0]["id"],
            weight_kg=5.0
        )
        # Deduct for wash: 60ml * 5kg = 300ml
        crud.auto_deduct_inventory_for_transaction(tx["id"], trigger="wash")
        after_item = crud.get_inventory_by_id(item_id)
        self.assertEqual(after_item["current_stock"], 1500.0 - 300.0)

        # 5. Check logs
        logs = crud.get_inventory_logs(item_id)
        self.assertGreater(len(logs), 0)
        self.assertTrue(any(l["change_type"] == "auto_deduct" for l in logs))

    def test_18_washer_to_dryer_transition_and_automatic_release(self):
        """
        Verify that when a transaction moves to 'Drying' and a dryer is selected:
        1. The previously used washer automatically transitions back to 'available'.
        2. The dryer becomes 'in_use'.
        3. When finished, the dryer also transitions to 'available'.
        """
        # Create washer and dryer
        w_id = crud.create_machine("WS-AUTO-01", "Mesin Cuci Otomatis", "washer", 10.5, "available")
        d_id = crud.create_machine("DR-AUTO-01", "Pengering Otomatis", "dryer", 10.5, "available")

        cust = crud.get_user_by_phone_or_email("081234567890")
        srvs = crud.get_all_services()

        # Step 1: Create transaction allocated to washer
        tx = crud.create_transaction(
            customer_id=cust["id"],
            staff_id=1,
            service_id=srvs[0]["id"],
            machine_id=w_id,
            weight_kg=6.0
        )
        # Update status to Washing
        crud.update_transaction_status(tx["id"], "Washing", machine_id=w_id, updated_by_user_id=1)
        w_machine = crud.get_machine_by_id(w_id)
        self.assertEqual(w_machine["status"], "in_use")

        # Step 2: Move to Drying and assign dryer
        crud.update_transaction_status(tx["id"], "Drying", machine_id=d_id, updated_by_user_id=1)

        w_machine_after = crud.get_machine_by_id(w_id)
        d_machine_after = crud.get_machine_by_id(d_id)

        # Washer must now be AVAILABLE!
        self.assertEqual(w_machine_after["status"], "available")
        # Dryer must now be IN_USE!
        self.assertEqual(d_machine_after["status"], "in_use")

        # Step 3: Complete order
        crud.update_transaction_status(tx["id"], "Completed", updated_by_user_id=1)
        d_machine_done = crud.get_machine_by_id(d_id)
        self.assertEqual(d_machine_done["status"], "available")

if __name__ == "__main__":
    unittest.main()




