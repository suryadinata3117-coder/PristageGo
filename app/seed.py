"""
Prestige Laundry - Realistic Seed Data Generator
Populates initial Owner, Staff, Customers, Commercial Machines, Services, and Transactions.
"""

from datetime import datetime, timedelta
from app.database import init_db, get_db
from app.auth import hash_password
from app.crud import (
    create_user, create_machine, create_service,
    create_transaction, update_transaction_status,
    get_user_by_phone_or_email, get_all_machines, get_all_services
)
from app.models import LaundryStatus

def seed_all():
    init_db()
    print("Initializing Database and Seeding initial data...")

    # Check if data already seeded
    if get_user_by_phone_or_email("081122334455") or get_user_by_phone_or_email("owner@prestigelaundry.id"):
        print("Data already seeded. Skipping initial seeding.")
        return

    # 1. Users Seeding
    print("Seeding Users (Owner, Staff, Customers)...")
    owner_id = create_user(
        name="Budi Santoso",
        phone="081122334455",
        email="owner@prestigelaundry.id",
        password_hash=hash_password("owner123"),
        role="owner"
    )

    staff1_id = create_user(
        name="Siti Rahma",
        phone="081298765432",
        email="staff@prestigelaundry.id",
        password_hash=hash_password("staff123"),
        role="staff"
    )

    staff2_id = create_user(
        name="Fajar Nugraha",
        phone="081377889900",
        email="fajar@prestigelaundry.id",
        password_hash=hash_password("staff123"),
        role="staff"
    )

    cust1_id = create_user(
        name="Andi Wijaya",
        phone="081234567890",
        email="andi@gmail.com",
        password_hash=hash_password("cust123"),
        role="customer"
    )

    cust2_id = create_user(
        name="Dewi Lestari",
        phone="085611223344",
        email="dewi@gmail.com",
        password_hash=hash_password("cust123"),
        role="customer"
    )

    cust3_id = create_user(
        name="Rian Pratama",
        phone="087799881122",
        email="rian@gmail.com",
        password_hash=hash_password("cust123"),
        role="customer"
    )

    # 2. Machines Seeding
    print("Seeding Commercial Laundry Machines...")
    m_ws1 = create_machine("WS-01", "Mesin Cuci LG Commercial 01", "washer", 10.5, "available")
    m_ws2 = create_machine("WS-02", "Mesin Cuci LG Commercial 02", "washer", 10.5, "in_use")
    m_ws3 = create_machine("WS-03", "Mesin Cuci Maytag Heavy Duty", "washer", 12.0, "available")
    m_dr1 = create_machine("DR-01", "Pengering Speed Queen 01", "dryer", 10.5, "available")
    m_dr2 = create_machine("DR-02", "Pengering Speed Queen 02", "dryer", 10.5, "available")
    m_dr3 = create_machine(
        "DR-03", "Pengering Huebsch Commercial", "dryer", 14.0, "maintenance",
        maintenance_scheduled_at="2026-09-25 10:00:00",
        maintenance_notes="Jadwal pembersihan burner gas rutin bulanan."
    )

    # 3. Services Seeding
    print("Seeding Laundry Services...")
    s_ckr = create_service(
        service_code="SRV-CKR",
        name="Cuci Kering Kilat (Wash & Dry Express)",
        duration_minutes=60,
        price=25000.0,
        price_unit="per_load",
        service_type="wash_and_dry",
        is_self_service=False,
        description="Siklus cuci cepat higienis & pengeringan tuntas anti-bakteri dalam 60 menit."
    )

    s_reg = create_service(
        service_code="SRV-REG",
        name="Cuci + Kering Reguler + Lipat Rapi",
        duration_minutes=90,
        price=35000.0,
        price_unit="per_load",
        service_type="wash_and_dry",
        is_self_service=False,
        description="Pencucian standar mendalam dengan detergen premium dan dilipat rapi siap simpan."
    )

    s_krg = create_service(
        service_code="SRV-KRG",
        name="Pengeringan Saja (Dry Only)",
        duration_minutes=45,
        price=15000.0,
        price_unit="per_load",
        service_type="dry_only",
        is_self_service=True,
        description="Pengeringan tuntas menggunakan gas dryer berkecepatan tinggi bebas kusut (Self-Service)."
    )

    s_cci = create_service(
        service_code="SRV-CCI",
        name="Pencucian Saja (Wash Only)",
        duration_minutes=35,
        price=15000.0,
        price_unit="per_load",
        service_type="wash_only",
        is_self_service=True,
        description="Pencucian air hangat dengan putaran lembut menjaga keawetan serat kain (Self-Service)."
    )

    s_prm = create_service(
        service_code="SRV-PRM",
        name="Premium Bedcover / Selimut Tebal",
        duration_minutes=120,
        price=45000.0,
        price_unit="per_load",
        service_type="wash_and_dry",
        is_self_service=False,
        description="Pembersihan khusus selimut tebal dan bedcover ukuran King/Queen."
    )

    s_klo = create_service(
        service_code="SRV-KLO",
        name="Paket Cuci Kiloan Mandiri",
        duration_minutes=75,
        price=8000.0,
        price_unit="per_kg",
        service_type="wash_and_dry",
        is_self_service=True,
        description="Pilihan hemat untuk pakaian harian, dihitung per kilogram (min 3 kg)."
    )

    # 4. Sample Transactions
    print("Seeding Initial Transactions...")
    now = datetime.now()

    # Tx 1: For Andi Wijaya - Currently 'Washing'
    t1_start = (now - timedelta(minutes=20)).strftime("%Y-%m-%d %H:%M:%S")
    tx1 = create_transaction(
        customer_id=cust1_id,
        staff_id=staff1_id,
        service_id=s_ckr,
        machine_id=m_ws2,
        weight_kg=6.5,
        payment_method="qris",
        payment_status="paid",
        notes="Pakaian kemeja kantor & kaos katun.",
        start_time_str=t1_start
    )
    # Transition to Washing
    update_transaction_status(tx1["id"], LaundryStatus.WASHING.value, updated_by_user_id=staff1_id, notes="Mulai siklus mencuci.")

    # Tx 2: For Andi Wijaya - Ready for Pickup! (Triggers customer notification with Shelf A-02)
    t2_start = (now - timedelta(minutes=70)).strftime("%Y-%m-%d %H:%M:%S")
    tx2 = create_transaction(
        customer_id=cust1_id,
        staff_id=staff1_id,
        service_id=s_krg,
        machine_id=m_dr2,
        weight_kg=5.0,
        payment_method="cash",
        payment_status="unpaid",
        notes="Handuk dan sprei.",
        start_time_str=t2_start
    )
    update_transaction_status(tx2["id"], LaundryStatus.DRYING.value, updated_by_user_id=staff1_id)
    update_transaction_status(tx2["id"], LaundryStatus.COMPLETED.value, updated_by_user_id=staff1_id)
    update_transaction_status(
        tx2["id"],
        LaundryStatus.READY_FOR_PICKUP.value,
        updated_by_user_id=staff1_id,
        shelf_number="Rak A-02",
        notes="Cucian selesai dikeringkan & dilipat wangi, ditaruh di Rak A-02."
    )

    # Tx 3: For Dewi Lestari - Picked Up yesterday
    t3_start = (now - timedelta(days=1, hours=3)).strftime("%Y-%m-%d %H:%M:%S")
    tx3 = create_transaction(
        customer_id=cust2_id,
        staff_id=staff2_id,
        service_id=s_reg,
        machine_id=m_ws1,
        weight_kg=7.0,
        payment_method="transfer",
        payment_status="paid",
        notes="Pakaian bayi dan dress sutra.",
        start_time_str=t3_start
    )
    update_transaction_status(tx3["id"], LaundryStatus.WASHING.value, updated_by_user_id=staff2_id)
    update_transaction_status(tx3["id"], LaundryStatus.DRYING.value, updated_by_user_id=staff2_id)
    update_transaction_status(tx3["id"], LaundryStatus.COMPLETED.value, updated_by_user_id=staff2_id)
    update_transaction_status(tx3["id"], LaundryStatus.READY_FOR_PICKUP.value, updated_by_user_id=staff2_id, shelf_number="Gantungan B-01")
    update_transaction_status(tx3["id"], LaundryStatus.PICKED_UP.value, updated_by_user_id=staff2_id, notes="Diambil langsung oleh pelanggan.")

    # Tx 4: For Rian Pratama - Waiting
    t4_start = (now - timedelta(minutes=5)).strftime("%Y-%m-%d %H:%M:%S")
    tx4 = create_transaction(
        customer_id=cust3_id,
        staff_id=staff1_id,
        service_id=s_klo,
        machine_id=None,
        weight_kg=4.5,
        payment_method="cash",
        payment_status="pay_on_pickup",
        notes="Pakaian celana jeans & jaket.",
        start_time_str=t4_start
    )

    print("Seed data completed successfully!")

if __name__ == "__main__":
    seed_all()
