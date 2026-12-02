"""
Prestige Laundry - Pydantic Data Models & Status Enums
"""

from enum import Enum
from typing import Optional, List
from pydantic import BaseModel, Field

class UserRole(str, Enum):
    OWNER = "owner"
    STAFF = "staff"
    CUSTOMER = "customer"

class MachineType(str, Enum):
    WASHER = "washer"
    DRYER = "dryer"
    WASHER_DRYER = "washer_dryer"

class MachineStatus(str, Enum):
    AVAILABLE = "available"
    IN_USE = "in_use"
    MAINTENANCE = "maintenance"

class PriceUnit(str, Enum):
    PER_LOAD = "per_load"
    PER_KG = "per_kg"

class ServiceType(str, Enum):
    WASH_AND_DRY = "wash_and_dry"
    WASH_ONLY = "wash_only"
    DRY_ONLY = "dry_only"

class PaymentMethod(str, Enum):
    CASH = "cash"
    QRIS = "qris"
    TRANSFER = "transfer"

class PaymentStatus(str, Enum):
    PAID = "paid"
    UNPAID = "unpaid"
    PAY_ON_PICKUP = "pay_on_pickup"

class LaundryStatus(str, Enum):
    WAITING = "Waiting"
    MACHINE_ASSIGNED = "Machine Assigned"
    WASHING = "Washing"
    DRYING = "Drying"
    COMPLETED = "Completed"
    READY_FOR_PICKUP = "Ready for Pickup"
    PICKED_UP = "Picked Up"

# Standard linear status pipeline
STATUS_FLOW = [
    LaundryStatus.WAITING,
    LaundryStatus.MACHINE_ASSIGNED,
    LaundryStatus.WASHING,
    LaundryStatus.DRYING,
    LaundryStatus.COMPLETED,
    LaundryStatus.READY_FOR_PICKUP,
    LaundryStatus.PICKED_UP,
]

# Dynamic status flow pipelines per service type
STATUS_FLOW_BY_TYPE = {
    ServiceType.WASH_AND_DRY.value: [
        LaundryStatus.WAITING,
        LaundryStatus.MACHINE_ASSIGNED,
        LaundryStatus.WASHING,
        LaundryStatus.DRYING,
        LaundryStatus.COMPLETED,
        LaundryStatus.READY_FOR_PICKUP,
        LaundryStatus.PICKED_UP,
    ],
    ServiceType.DRY_ONLY.value: [
        LaundryStatus.WAITING,
        LaundryStatus.MACHINE_ASSIGNED,
        LaundryStatus.DRYING,
        LaundryStatus.COMPLETED,
        LaundryStatus.READY_FOR_PICKUP,
        LaundryStatus.PICKED_UP,
    ],
    ServiceType.WASH_ONLY.value: [
        LaundryStatus.WAITING,
        LaundryStatus.MACHINE_ASSIGNED,
        LaundryStatus.WASHING,
        LaundryStatus.COMPLETED,
        LaundryStatus.READY_FOR_PICKUP,
        LaundryStatus.PICKED_UP,
    ],
}

STATUS_LABELS_ID = {
    LaundryStatus.WAITING: "Menunggu",
    LaundryStatus.MACHINE_ASSIGNED: "Mesin Ditentukan",
    LaundryStatus.WASHING: "Sedang Mencuci",
    LaundryStatus.DRYING: "Sedang Mengeringkan",
    LaundryStatus.COMPLETED: "Cucian Selesai",
    LaundryStatus.READY_FOR_PICKUP: "Siap Diambil",
    LaundryStatus.PICKED_UP: "Sudah Diambil",
}

STATUS_DESCRIPTIONS_ID = {
    LaundryStatus.WAITING: "Pakaian diterima dan menunggu alokasi mesin laundry.",
    LaundryStatus.MACHINE_ASSIGNED: "Mesin telah dialokasikan dan pakaian siap dimasukkan.",
    LaundryStatus.WASHING: "Proses pencucian pakaian sedang berlangsung di mesin cuci.",
    LaundryStatus.DRYING: "Proses pengeringan pakaian berkecepatan tinggi sedang berjalan.",
    LaundryStatus.COMPLETED: "Siklus cuci / kering selesai, sedang dilipat & disiapkan oleh staf.",
    LaundryStatus.READY_FOR_PICKUP: "Cucian telah rapi, wangi, dan siap diambil di outlet Prestige Laundry!",
    LaundryStatus.PICKED_UP: "Cucian telah diserahkan dan diambil oleh pelanggan.",
}

# --- Auth & User Schemas ---
class UserLogin(BaseModel):
    phone_or_email: str
    password: str

class UserRegister(BaseModel):
    name: str
    phone: str
    password: str
    email: Optional[str] = None

class StaffCreate(BaseModel):
    name: str
    phone: str
    password: str
    email: Optional[str] = None

class UserUpdate(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    is_active: Optional[bool] = None
    password: Optional[str] = None

class UserOut(BaseModel):
    id: int
    phone: str
    email: Optional[str] = None
    name: str
    role: str
    is_active: bool
    created_at: str

# --- Machine Schemas ---
class MachineCreate(BaseModel):
    machine_code: str
    name: str
    machine_type: MachineType
    capacity_kg: float = 7.0
    status: MachineStatus = MachineStatus.AVAILABLE
    standard_maintenance_hours: float = 500.0
    maintenance_scheduled_at: Optional[str] = None
    maintenance_notes: Optional[str] = None

class MachineUpdate(BaseModel):
    machine_code: Optional[str] = None
    name: Optional[str] = None
    machine_type: Optional[MachineType] = None
    capacity_kg: Optional[float] = None
    status: Optional[MachineStatus] = None
    is_active: Optional[bool] = None
    standard_maintenance_hours: Optional[float] = None
    total_hours_used: Optional[float] = None
    maintenance_scheduled_at: Optional[str] = None
    maintenance_notes: Optional[str] = None

class MachineScheduleMaintenance(BaseModel):
    maintenance_scheduled_at: Optional[str] = None
    scheduled_at: Optional[str] = None
    maintenance_notes: Optional[str] = None
    notes: Optional[str] = None
    set_status_maintenance: bool = True

class MachineOut(BaseModel):
    id: int
    machine_code: str
    name: str
    machine_type: str
    capacity_kg: float
    status: str
    is_active: bool
    standard_maintenance_hours: Optional[float] = 500.0
    total_hours_used: Optional[float] = 0.0
    maintenance_scheduled_at: Optional[str] = None
    maintenance_notes: Optional[str] = None
    created_at: str

# --- Service Schemas ---
class ServiceCreate(BaseModel):
    service_code: str
    name: str
    duration_minutes: int
    price: float
    price_unit: PriceUnit = PriceUnit.PER_LOAD
    service_type: ServiceType = ServiceType.WASH_AND_DRY
    is_self_service: bool = False
    processes: Optional[str] = "cuci,kering,setrika,lipat"
    process_time_cuci: int = 45
    process_time_kering: int = 45
    process_time_setrika_per_kg: int = 15
    process_time_lipat_per_kg: int = 5
    tracking_steps: Optional[str] = None
    description: Optional[str] = None

class ServiceUpdate(BaseModel):
    name: Optional[str] = None
    duration_minutes: Optional[int] = None
    price: Optional[float] = None
    price_unit: Optional[PriceUnit] = None
    service_type: Optional[ServiceType] = None
    is_self_service: Optional[bool] = None
    processes: Optional[str] = None
    process_time_cuci: Optional[int] = None
    process_time_kering: Optional[int] = None
    process_time_setrika_per_kg: Optional[int] = None
    process_time_lipat_per_kg: Optional[int] = None
    tracking_steps: Optional[str] = None
    description: Optional[str] = None
    is_active: Optional[bool] = None

class ServiceOut(BaseModel):
    id: int
    service_code: str
    name: str
    duration_minutes: int
    price: float
    price_unit: str
    service_type: str = "wash_and_dry"
    is_self_service: bool = False
    processes: Optional[str] = "cuci,kering,setrika,lipat"
    process_time_cuci: int = 45
    process_time_kering: int = 45
    process_time_setrika_per_kg: int = 15
    process_time_lipat_per_kg: int = 5
    tracking_steps: Optional[str] = None
    description: Optional[str] = None
    is_active: bool
    created_at: str

# --- Transaction Schemas ---
class TransactionCreate(BaseModel):
    customer_id: int
    service_id: int
    machine_id: Optional[int] = None
    weight_kg: float = 0.0
    payment_method: Optional[str] = "cash"
    payment_status: Optional[str] = "unpaid"
    notes: Optional[str] = None
    start_time: Optional[str] = None
    estimated_completion_time: Optional[str] = None

class TransactionStatusUpdate(BaseModel):
    status: str
    machine_id: Optional[int] = None
    shelf_number: Optional[str] = None
    notes: Optional[str] = None
    payment_status: Optional[str] = None

class TransactionDelayNotice(BaseModel):
    new_estimated_completion_time: str
    delay_reason: Optional[str] = None
    reason: Optional[str] = None

class TransactionPaymentUpdate(BaseModel):
    payment_method: str = "cash"
    payment_status: str = "paid"

class TransactionShelfUpdate(BaseModel):
    shelf_number: str

class StatusLogOut(BaseModel):
    id: int
    transaction_id: int
    status: str
    notes: Optional[str] = None
    created_by_name: Optional[str] = None
    created_at: str

class TransactionOut(BaseModel):
    id: int
    transaction_code: str
    customer_id: int
    customer_name: Optional[str] = None
    customer_phone: Optional[str] = None
    staff_id: Optional[int] = None
    staff_name: Optional[str] = None
    machine_id: Optional[int] = None
    machine_code: Optional[str] = None
    machine_name: Optional[str] = None
    service_id: int
    service_name: Optional[str] = None
    service_type: Optional[str] = "wash_and_dry"
    is_self_service: Optional[bool] = False
    service_duration: Optional[int] = None
    weight_kg: float
    total_cost: float
    payment_method: str = "cash"
    payment_status: str = "unpaid"
    shelf_number: Optional[str] = None
    delay_reason: Optional[str] = None
    is_delayed: bool = False
    status: str
    status_label_id: Optional[str] = None
    start_time: str
    estimated_completion_time: str
    completed_at: Optional[str] = None
    picked_up_at: Optional[str] = None
    notes: Optional[str] = None
    created_at: str
    updated_at: str
    logs: Optional[List[StatusLogOut]] = []

# --- Notification Schemas ---
class NotificationOut(BaseModel):
    id: int
    user_id: int
    transaction_id: Optional[int] = None
    transaction_code: Optional[str] = None
    title: str
    message: str
    is_read: bool
    created_at: str

# --- Google Integration Schemas (Owner Only) ---
class GoogleIntegrationUpdate(BaseModel):
    owner_email: Optional[str] = None
    spreadsheet_name: Optional[str] = None
    spreadsheet_url: Optional[str] = None
    webhook_url: Optional[str] = None
    drive_folder_id: Optional[str] = None
    auto_sync_enabled: Optional[bool] = None
    sync_on_status_change: Optional[bool] = None

class GoogleWebhookTestRequest(BaseModel):
    webhook_url: str

class GooglePeriodCreate(BaseModel):
    period_name: str
    owner_email: str
    spreadsheet_name: str
    webhook_url: str
    date_from: str
    spreadsheet_url: Optional[str] = ""
    auto_sync_enabled: Optional[bool] = True
    sync_on_status_change: Optional[bool] = True

# --- Shelf Management Schemas (Kelola Rak) ---
class ShelfCreate(BaseModel):
    shelf_code: str
    name: str
    shelf_type: Optional[str] = "shelf"
    capacity: Optional[int] = 1
    notes: Optional[str] = None

class ShelfUpdate(BaseModel):
    name: Optional[str] = None
    shelf_type: Optional[str] = None
    capacity: Optional[int] = None
    notes: Optional[str] = None
    is_active: Optional[bool] = None

class ShelfOut(BaseModel):
    id: int
    shelf_code: str
    name: str
    shelf_type: str = "shelf"
    capacity: int = 1
    notes: Optional[str] = None
    is_active: bool = True
    created_at: str
    is_occupied: Optional[bool] = False
    active_transaction_code: Optional[str] = None
    active_customer_name: Optional[str] = None

# --- Inventory Supplies Schemas (Kelola Persediaan) ---
class InventoryItemCreate(BaseModel):
    item_code: str
    name: str
    category: str
    current_stock: float = 0.0
    min_stock_alert: float = 10.0
    unit: str = "ml"
    deduct_trigger: Optional[str] = "wash"
    deduct_amount: Optional[float] = 0.0
    deduct_mode: Optional[str] = "per_load"
    cost_per_unit: Optional[float] = 0.0
    notes: Optional[str] = None

class InventoryItemUpdate(BaseModel):
    name: Optional[str] = None
    category: Optional[str] = None
    min_stock_alert: Optional[float] = None
    unit: Optional[str] = None
    deduct_trigger: Optional[str] = None
    deduct_amount: Optional[float] = None
    deduct_mode: Optional[str] = None
    cost_per_unit: Optional[float] = None
    notes: Optional[str] = None

class InventoryRestock(BaseModel):
    amount: Optional[float] = None
    quantity: Optional[float] = None
    unit: Optional[str] = None
    notes: Optional[str] = None
    cost: Optional[float] = None

class InventoryConsumptionPolicy(BaseModel):
    deduct_amount: float
    unit: str
    deduct_mode: str = "per_load"
    deduct_trigger: str = "wash"

class InventoryAdjust(BaseModel):
    amount: float
    reason: str

class InventoryLogOut(BaseModel):
    id: int
    inventory_id: int
    change_type: str
    amount: float
    current_stock_after: float
    transaction_id: Optional[int] = None
    user_id: Optional[int] = None
    notes: Optional[str] = None
    created_at: str

class InventoryItemOut(BaseModel):
    id: int
    item_code: str
    name: str
    category: str
    current_stock: float
    min_stock_alert: float
    unit: str
    deduct_trigger: str
    deduct_amount: float
    deduct_mode: str
    cost_per_unit: float
    notes: Optional[str] = None
    created_at: str
    updated_at: str
    status: Optional[str] = "safe" # safe, warning, empty

