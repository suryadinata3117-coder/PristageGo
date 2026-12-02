# Prestige Laundry 🧺✨
**Sistem Aplikasi Mobile Laundry Mandiri (Self-Service) Indonesia**

Aplikasi mobile-first berbasis web yang dirancang untuk mendigitalkan seluruh proses operasional bisnis laundry mandiri (*self-service*) dan *drop-off*, menghubungkan Pemilik (*Owner*), Staf Kasir/Operator (*Staff*), dan Pelanggan (*Customer*) dalam satu ekosistem terpadu secara real-time.

---

## 🌟 Fitur Utama & Aktor Sistem

### 1. OWNER (Pemilik)
- **Dashboard Operasional & Laporan Keuangan Real-Time**: Pantau omzet harian & bulanan, volume transaksi, utilisasi mesin cuci/pengering, dan layanan terpopuler live via WebSocket.
- **Manajemen & Penjadwalan Pemeliharaan Mesin**: Atur inventaris mesin, kapasitas kg, status operasional, serta jadwalkan tanggal dan catatan perbaikan (*Maintenance*). Mesin rusak otomatis dinonaktifkan dari pemilihan antrean transaksi.
- **Integrasi Google Sheets Multi-Periode**: Sinkronisasi otomatis data transaksi ke spreadsheet Google Sheets dengan pembagian periode bulanan/tahunan.
- **Ekspor Laporan Data**: Unduh rekapitulasi data transaksi ke format Microsoft Excel (`.xlsx`) dan CSV dengan 1-klik.

### 2. STAFF (Kasir & Operator)
- **Registrasi & Pencarian Pelanggan**: Cari data pelanggan via nomor WhatsApp/HP, barcode/QR scanner kamera, atau registrasi pelanggan baru.
- **Transaksi Cucian Baru dengan Preset Estimasi & Pembayaran**:
  - Pemilihan layanan Self-Service (*Dry Only* / *Wash Only*) atau Reguler (*Wash & Dry*).
  - Pilihan metode pembayaran (**Tunai**, **QRIS**, **Transfer Bank**) dan status (**Lunas**, **Bayar Saat Ambil**, **Belum Lunas**).
  - **6 Preset Estimasi Waktu Selesai**: *1-2 Jam Self-Service*, *Same Day (+4 Jam)*, *Besok (1 Hari)*, *2 Hari Reguler*, *3 Hari Ekonomis*, atau *Kustom Tanggal/Jam*.
- **Penyimpanan Nomor Rak (*Shelf Number*)**: Saat cucian selesai dilipat, staf memilih lokasi rak penyimpanan (*misal: Rak A-02, Gantungan H-01*) yang otomatis mengaktifkan status **Siap Diambil** dan mengirim notifikasi ke pelanggan.
- **Beri Tahu Keterlambatan (*Delay Notice*)**: Jika terjadi kendala operasional (antrean mesin padat, hujan, dll.), staf dapat mengabari pelanggan disertai alasan dan jadwal perkiraan selesai baru.
- **Pusat Kasir & Pelunasan**: Melunasi tagihan saat pakaian diambil dengan 1-klik.
- **Cetak Nota & Label Termal**: Cetak Struk 80mm dan Label Keranjang 60mm lengkap dengan QR code pengambilan, status pembayaran, dan nomor rak.

### 3. CUSTOMER (Pelanggan)
- **Pelacakan Interaktif Real-Time**: Status pengerjaan dinamis sesuai paket layanan (*Wash Only, Dry Only, Wash & Dry*).
- **Nomor Rak Penyimpanan**: Pelanggan mengetahui lokasi rak peletakan pakaian mereka di outlet.
- **Beban Mental Ringan**: Notifikasi dikirimkan hanya pada momen penting (*Pesanan Diterima*, *Siap Diambil + No. Rak*, dan *Info Keterlambatan*).
- **QR Code Pengambilan & Nota Digital**: Tunjukkan Kode QR di layar ponsel untuk verifikasi cepat pengambilan pakaian di kasir.

---

## 🏗️ Arsitektur Teknologi

- **Backend**: Python 3.14 + FastAPI (High-performance Async REST API & WebSocket Real-Time Broadcaster).
- **Database**: Relasional SQLite (`prestige_laundry.db`) dengan *Foreign Keys Constraint*, *WAL mode*, *auto-migration*, dan audit logs status pengerjaan.
- **Frontend**: Mobile-First PWA (HTML5, Tailwind CSS, FontAwesome 6, Vanilla Modern ES6) dengan Simulator Frame Mockup Smartphone dan mode layar penuh.
- **Security**: PBKDF2-HMAC-SHA256 password hashing, signed access tokens, and Role-Based Access Control (RBAC).

---

## 🚀 Cara Menjalankan Aplikasi

### Opsi A: Menggunakan Script Cepat (Windows)
1. **Jalankan Lokal**: Klik ganda file `start_local.bat` (Otomatis membuka browser di `http://localhost:8000`).
2. **Jalankan Online (Akses HP Publik)**: Klik ganda file `start_public.bat` (Menjalankan server + Cloudflare HTTPS Tunnel).

### Opsi B: Menggunakan Terminal
```bash
python run.py
```
Aplikasi akan otomatis berjalan di **`http://localhost:8000`**.

---

## 🔑 Akun Demo Siap Pakai

Sistem dilengkapi tombol **"Akses Cepat Demo (1-Klik)"** di layar login serta menu *switch role* di bilah atas:

| Peran | Identifier (HP / Email) | Kata Sandi | Nama Pengguna |
|---|---|---|---|
| **Owner** | `081122334455` atau `owner@prestigelaundry.id` | `owner123` | Budi Santoso |
| **Staff** | `081298765432` atau `staff@prestigelaundry.id` | `staff123` | Siti Rahma |
| **Customer** | `081234567890` atau `andi@gmail.com` | `cust123` | Andi Wijaya |

---

## 🧪 Pengujian Otomatis (Automated Tests)

Jalankan suite pengujian unit:
```bash
python -m unittest tests/test_api.py
```
Hasil: **15/15 Tests Passed (100% OK)**.
