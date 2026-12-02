/**
 * Prestige Laundry - UI Component Renderers
 * Modern, clean, mobile-first Indonesian user interface.
 */
// Helper: Format Indonesian Currency (Rupiah)
function formatRupiah(amount) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(amount || 0);
}
// Helper: Format Indonesian Date & Time
function formatWIB(dateStr) {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr.replace(' ', 'T'));
    return d.toLocaleString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }) + ' WIB';
  } catch (e) {
    return dateStr;
  }
}
// Helper: Friendly Relative Completion Time (e.g. "Hari Ini, 16:30 WIB" or "Besok, 14:00 WIB")
function formatFriendlyETA(dateStr) {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr.replace(' ', 'T'));
    const now = new Date();
    const isToday = d.toDateString() === now.toDateString();
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const isTomorrow = d.toDateString() === tomorrow.toDateString();
    const timeStr = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB';
    if (isToday) return `Hari Ini, ${timeStr}`;
    if (isTomorrow) return `Besok, ${timeStr}`;
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) + `, ${timeStr}`;
  } catch (e) {
    return dateStr;
  }
}
// Helper: Friendly Duration Display (e.g. "60 Menit", "2 Jam", "1 Hari", "1 Jam 30 Mnt")
function formatDurationFriendly(mins) {
  if (!mins && mins !== 0) return '-';
  const m = parseInt(mins, 10);
  if (isNaN(m) || m <= 0) return '0 Menit';
  if (m >= 1440 && m % 1440 === 0) return `${m / 1440} Hari`;
  if (m >= 60 && m % 60 === 0) return `${m / 60} Jam`;
  if (m >= 60) {
    const hours = Math.floor(m / 60);
    const remMinutes = m % 60;
    return remMinutes > 0 ? `${hours} Jam ${remMinutes} Mnt` : `${hours} Jam`;
  }
  return `${m} Menit`;
}
// Dynamic Status step mapping per service type (Icons & Familiar Flow)
const ALL_POSSIBLE_STEPS = {
  'Waiting': { key: 'Waiting', label: 'Antre', icon: 'fa-hourglass-start', desc: 'Menunggu alokasi pengerjaan' },
  'Machine Assigned': { key: 'Machine Assigned', label: 'Masuk Mesin', icon: 'fa-gears', desc: 'Mesin siap digunakan' },
  'Washing': { key: 'Washing', label: 'Cuci', icon: 'fa-soap', desc: 'Sedang proses pencucian' },
  'Drying': { key: 'Drying', label: 'Kering', icon: 'fa-wind', desc: 'Sedang proses pengeringan' },
  'Completed': { key: 'Completed', label: 'Lipat', icon: 'fa-shirt', desc: 'Selesai disetrika & dilipat' },
  'Ready for Pickup': { key: 'Ready for Pickup', label: 'Siap Ambil', icon: 'fa-bag-shopping', desc: 'Di rak & siap diambil!' },
  'Picked Up': { key: 'Picked Up', label: 'Selesai', icon: 'fa-circle-check', desc: 'Pesanan telah diserahkan' }
};
const STATUS_FLOW_BY_TYPE = {
  wash_and_dry: [
    ALL_POSSIBLE_STEPS['Waiting'],
    ALL_POSSIBLE_STEPS['Machine Assigned'],
    ALL_POSSIBLE_STEPS['Washing'],
    ALL_POSSIBLE_STEPS['Drying'],
    ALL_POSSIBLE_STEPS['Completed'],
    ALL_POSSIBLE_STEPS['Ready for Pickup'],
    ALL_POSSIBLE_STEPS['Picked Up']
  ],
  dry_only: [
    ALL_POSSIBLE_STEPS['Waiting'],
    ALL_POSSIBLE_STEPS['Machine Assigned'],
    ALL_POSSIBLE_STEPS['Drying'],
    ALL_POSSIBLE_STEPS['Completed'],
    ALL_POSSIBLE_STEPS['Ready for Pickup'],
    ALL_POSSIBLE_STEPS['Picked Up']
  ],
  wash_only: [
    ALL_POSSIBLE_STEPS['Waiting'],
    ALL_POSSIBLE_STEPS['Machine Assigned'],
    ALL_POSSIBLE_STEPS['Washing'],
    ALL_POSSIBLE_STEPS['Completed'],
    ALL_POSSIBLE_STEPS['Ready for Pickup'],
    ALL_POSSIBLE_STEPS['Picked Up']
  ]
};
const STATUS_STEPS = STATUS_FLOW_BY_TYPE.wash_and_dry;
function getStepsForTransaction(tx) {
  if (tx && tx.service_tracking_steps) {
    try {
      const raw = typeof tx.service_tracking_steps === 'string'
        ? JSON.parse(tx.service_tracking_steps)
        : tx.service_tracking_steps;
      if (Array.isArray(raw) && raw.length > 0) {
        return raw.map(s => {
          if (typeof s === 'string') {
            return ALL_POSSIBLE_STEPS[s] || { key: s, label: s, icon: 'fa-circle-dot', desc: s };
          }
          return s;
        });
      }
    } catch (e) {}
  }
  const type = (tx && tx.service_type) || 'wash_and_dry';
  return STATUS_FLOW_BY_TYPE[type] || STATUS_FLOW_BY_TYPE.wash_and_dry;
}
function getServiceSteps(service) {
  if (service && service.tracking_steps) {
    try {
      const raw = typeof service.tracking_steps === 'string'
        ? JSON.parse(service.tracking_steps)
        : service.tracking_steps;
      if (Array.isArray(raw) && raw.length > 0) {
        return raw.map(s => {
          if (typeof s === 'string') {
            return ALL_POSSIBLE_STEPS[s] || { key: s, label: s, icon: 'fa-circle-dot', desc: s };
          }
          return s;
        });
      }
    } catch (e) {}
  }
  const type = (service && service.service_type) || 'wash_and_dry';
  return STATUS_FLOW_BY_TYPE[type] || STATUS_FLOW_BY_TYPE.wash_and_dry;
}
function getStatusBadge(status) {
  const map = {
    'Waiting': { bg: 'bg-amber-100', text: 'text-amber-800', icon: 'fa-clock', label: 'Menunggu' },
    'Machine Assigned': { bg: 'bg-sky-100', text: 'text-sky-800', icon: 'fa-gears', label: 'Masuk Mesin' },
    'Washing': { bg: 'bg-blue-100', text: 'text-blue-800', icon: 'fa-soap', label: 'Mencuci' },
    'Drying': { bg: 'bg-orange-100', text: 'text-orange-800', icon: 'fa-wind', label: 'Mengeringkan' },
    'Completed': { bg: 'bg-indigo-100', text: 'text-indigo-800', icon: 'fa-shirt', label: 'Selesai Lipat' },
    'Ready for Pickup': { bg: 'bg-emerald-100 text-emerald-800 ring-1 ring-emerald-400 font-bold animate-pulse', text: 'text-emerald-800', icon: 'fa-bag-shopping', label: 'Siap Ambil' },
    'Picked Up': { bg: 'bg-slate-100', text: 'text-slate-600', icon: 'fa-circle-check', label: 'Selesai Diambil' }
  };
  const item = map[status] || { bg: 'bg-brand-50', text: 'text-brand-800 border border-brand-200', icon: 'fa-circle-dot', label: status };
  return `<span class="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${item.bg} ${item.text}">
    <i class="fa-solid ${item.icon} text-[9px]"></i>
    <span>${item.label}</span>
  </span>`;
}
function getPaymentBadge(paymentStatus, paymentMethod) {
  const methodLabel = paymentMethod ? ` (${paymentMethod.toUpperCase()})` : '';
  if (paymentStatus === 'paid') {
    return `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">✓ LUNAS${methodLabel}</span>`;
  }
  if (paymentStatus === 'pay_on_pickup') {
    return `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">⏳ Bayar Saat Ambil</span>`;
  }
  return `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300">✕ BELUM LUNAS</span>`;
}
function getServiceTypeBadge(serviceType, isSelfService) {
  if (serviceType === 'dry_only') {
    return `<span class="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold bg-orange-100 text-orange-800 border border-orange-200">Kering Kilat</span>`;
  } else if (serviceType === 'wash_only') {
    return `<span class="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold bg-blue-100 text-blue-800 border border-blue-200">Cuci Bersih</span>`;
  }
  return `<span class="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold bg-sky-100 text-sky-800 border border-sky-200">Cuci Komplit</span>`;
}
function getProgressPercentage(status, serviceType = 'wash_and_dry', tx = null) {
  const steps = tx ? getStepsForTransaction(tx) : (STATUS_FLOW_BY_TYPE[serviceType] || STATUS_FLOW_BY_TYPE.wash_and_dry);
  const idx = steps.findIndex(s => s.key === status);
  if (idx < 0) return 10;
  if (idx === steps.length - 1) return 100;
  return Math.round(((idx + 1) / steps.length) * 100);
}
// ============================================================================
// 1. LOGIN SCREEN
// ============================================================================
function renderLoginScreen() {
  return `
    <div class="relative -mx-4 -my-4 p-5 flex flex-col min-h-[calc(100vh-60px)] overflow-hidden bg-gradient-to-b from-[#f0f8ff] via-[#f8fafc] to-[#eaf5fc]">
      <!-- Top Wave (Edge-to-Edge Full Bleed 0px Gap) -->
      <svg class="absolute top-0 left-0 right-0 w-full h-44 pointer-events-none -z-0" viewBox="0 0 450 180" preserveAspectRatio="none" fill="none">
        <path d="M0,0 L450,0 L450,50 C340,120 200,10 80,80 C20,105 0,85 0,65 Z" fill="#bae6fd" opacity="0.45"/>
        <path d="M0,0 L450,0 L450,25 C320,85 180,5 60,65 C10,85 0,70 0,50 Z" fill="#e0f2fe" opacity="0.75"/>
      </svg>
      <!-- Bottom Wave (Edge-to-Edge Full Bleed 0px Gap) -->
      <svg class="absolute bottom-0 left-0 right-0 w-full h-40 pointer-events-none -z-0" viewBox="0 0 450 160" preserveAspectRatio="none" fill="none">
        <path d="M0,100 C100,50 220,135 340,70 C400,40 435,80 450,60 L450,160 L0,160 Z" fill="#bae6fd" opacity="0.4"/>
        <path d="M0,125 C110,85 235,145 355,95 C410,75 440,105 450,90 L450,160 L0,160 Z" fill="#7dd3fc" opacity="0.3"/>
        <path d="M0,142 C120,115 245,155 365,120 C420,105 445,125 450,115 L450,160 L0,160 Z" fill="#38bdf8" opacity="0.35"/>
      </svg>
      <div class="text-center pt-6 pb-4 relative z-10">
        <img src="/static/img/logo.png" alt="Prestige Laundry" class="w-20 h-20 rounded-full mx-auto shadow-md mb-2.5 object-cover border-2 border-brand-200">
        <h2 class="text-2xl font-bold text-slate-900 tracking-tight">Prestige Laundry</h2>
        <p class="text-xs text-slate-500 mt-0.5">Sistem Manajemen & Pelacakan Laundry Modern</p>
      </div>
      <div class="bg-white/95 backdrop-blur-xs rounded-3xl p-5 shadow-sm border border-slate-100/90 relative z-10">
        <h3 class="text-sm font-bold text-slate-800 mb-3">Masuk ke Akun</h3>
        <form id="login-form" onsubmit="handleLoginSubmit(event)" class="space-y-3.5">
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Nomor HP atau Email</label>
            <div class="relative">
              <span class="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400 text-xs">
                <i class="fa-solid fa-user"></i>
              </span>
              <input type="text" id="login-identifier" required placeholder="0812xxxx atau email"
                class="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-500 focus:border-transparent outline-none">
            </div>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Kata Sandi</label>
            <div class="relative">
              <span class="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400 text-xs">
                <i class="fa-solid fa-lock"></i>
              </span>
              <input type="password" id="login-password" required placeholder="········"
                class="w-full pl-9 pr-9 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-500 focus:border-transparent outline-none">
              <button type="button" onclick="togglePasswordVisibility('login-password')" class="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 text-xs">
                <i class="fa-regular fa-eye"></i>
              </button>
            </div>
          </div>
          <button type="submit" class="w-full py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs font-bold shadow-md shadow-brand-500/30 transition flex items-center justify-center space-x-1.5">
            <span>Masuk Sekarang</span>
            <i class="fa-solid fa-arrow-right text-[10px]"></i>
          </button>
        </form>
        <div class="mt-4 pt-3 border-t border-slate-100 text-center">
          <p class="text-xs text-slate-500">
            Belum punya akun? 
            <button onclick="navigateTo('register')" class="text-brand-600 font-bold hover:underline">Daftar Pelanggan</button>
          </p>
        </div>
      </div>
    </div>
  `;
}
// ============================================================================
// 2. REGISTER SCREEN
// ============================================================================
function renderRegisterScreen() {
  return `
    <div class="relative -mx-4 -my-4 p-5 flex flex-col justify-between min-h-[calc(100vh-60px)] overflow-hidden bg-gradient-to-b from-[#f0f8ff] via-[#f8fafc] to-[#eaf5fc]">
      <!-- Top Wave (Edge-to-Edge Full Bleed 0px Gap) -->
      <svg class="absolute top-0 left-0 right-0 w-full h-44 pointer-events-none -z-0" viewBox="0 0 450 180" preserveAspectRatio="none" fill="none">
        <path d="M0,0 L450,0 L450,50 C340,120 200,10 80,80 C20,105 0,85 0,65 Z" fill="#bae6fd" opacity="0.45"/>
        <path d="M0,0 L450,0 L450,25 C320,85 180,5 60,65 C10,85 0,70 0,50 Z" fill="#e0f2fe" opacity="0.75"/>
      </svg>
      <!-- Bottom Wave (Edge-to-Edge Full Bleed 0px Gap) -->
      <svg class="absolute bottom-0 left-0 right-0 w-full h-40 pointer-events-none -z-0" viewBox="0 0 450 160" preserveAspectRatio="none" fill="none">
        <path d="M0,100 C100,50 220,135 340,70 C400,40 435,80 450,60 L450,160 L0,160 Z" fill="#bae6fd" opacity="0.4"/>
        <path d="M0,125 C110,85 235,145 355,95 C410,75 440,105 450,90 L450,160 L0,160 Z" fill="#7dd3fc" opacity="0.3"/>
      </svg>
      <div class="text-center pt-2 pb-2 relative z-10">
        <img src="/static/img/logo.png" alt="Prestige Laundry" class="w-16 h-16 rounded-full mx-auto shadow-md mb-2 object-cover border-2 border-brand-200">
        <h2 class="text-xl font-bold text-slate-900 tracking-tight">Daftar Akun Baru</h2>
        <p class="text-xs text-slate-500 mt-0.5">Nikmati kemudahan pantau & lacak cucian laundry</p>
      </div>
      <div class="bg-white/95 backdrop-blur-xs rounded-3xl p-5 shadow-sm border border-slate-100 relative z-10 my-2">
        <form id="register-form" onsubmit="handleRegisterSubmit(event)" class="space-y-3">
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Nama Lengkap</label>
            <input type="text" id="reg-name" required placeholder="Contoh: Andi Wijaya"
              class="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-500 outline-none">
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Nomor WhatsApp / HP</label>
            <input type="tel" id="reg-phone" required placeholder="0812xxxxxxxx"
              class="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-500 outline-none">
            <span class="text-[10px] text-slate-400">Digunakan untuk notifikasi & login.</span>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Email (Opsional)</label>
            <input type="email" id="reg-email" placeholder="nama@email.com"
              class="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-500 outline-none">
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Kata Sandi</label>
            <input type="password" id="reg-password" required placeholder="Minimal 6 karakter"
              class="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-500 outline-none">
          </div>
          <button type="submit" class="w-full py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs font-bold shadow-md shadow-brand-500/30 transition mt-2">
            Buat Akun Pelanggan
          </button>
        </form>
        <div class="mt-4 pt-3 border-t border-slate-100 text-center">
          <p class="text-xs text-slate-500">
            Sudah punya akun? 
            <button onclick="navigateTo('login')" class="text-brand-600 font-bold hover:underline">Masuk</button>
          </p>
        </div>
      </div>
    </div>
  `;
}
// ============================================================================
// 3. CUSTOMER DASHBOARD (SIMPLE, REASSURING, ZERO MENTAL LOAD)
// ============================================================================
function renderCustomerDashboard(user, activeTxs, recentTxs) {
  const hasActive = activeTxs && activeTxs.length > 0;
  const primaryTx = hasActive ? activeTxs[0] : null;
  let activeCard = '';
  if (primaryTx) {
    const isReady = primaryTx.status === 'Ready for Pickup';
    const isDelayed = primaryTx.is_delayed;
    const progressPct = getProgressPercentage(primaryTx.status, primaryTx.service_type);
    activeCard = `
      <div class="bg-gradient-to-br ${isReady ? 'from-emerald-600 via-teal-600 to-emerald-700' : 'from-brand-600 to-sky-700'} rounded-3xl p-5 text-white shadow-xl shadow-brand-600/25 relative overflow-hidden mb-5">
        <div class="absolute -right-6 -bottom-6 w-32 h-32 bg-white/10 rounded-full blur-2xl"></div>
        <div class="flex items-center justify-between mb-3">
          <div class="flex items-center space-x-1.5">
            <span class="bg-white/20 backdrop-blur-sm px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider text-white">
              ${isReady ? '🔔 SIAP DIAMBIL' : 'Cucian Sedang Berjalan'}
            </span>
            ${getServiceTypeBadge(primaryTx.service_type, primaryTx.is_self_service)}
          </div>
          <span class="text-xs font-mono bg-black/20 px-2 py-0.5 rounded-lg">${primaryTx.transaction_code}</span>
        </div>
        <h3 class="text-lg font-bold leading-tight mb-1">${primaryTx.service_name}</h3>
        <!-- Shelf Number Banner (Prominent when Ready) -->
        ${primaryTx.shelf_number ? `
          <div class="my-3 bg-white text-slate-900 rounded-2xl p-3 shadow-md flex items-center justify-between border-2 border-emerald-400">
            <div class="flex items-center space-x-2.5">
              <div class="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-sm">
                <i class="fa-solid fa-box-archive"></i>
              </div>
              <div>
                <div class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Lokasi Rak Pengambilan</div>
                <div class="text-sm font-extrabold text-emerald-800">${primaryTx.shelf_number}</div>
              </div>
            </div>
            <span class="text-[10px] bg-emerald-50 text-emerald-700 font-bold px-2 py-1 rounded-lg border border-emerald-200">Tersedia</span>
          </div>
        ` : ''}
        <!-- Delay Warning Banner if Delayed -->
        ${isDelayed ? `
          <div class="my-2.5 bg-amber-400/90 text-amber-950 rounded-xl p-2.5 text-xs font-semibold flex items-center space-x-2">
            <i class="fa-solid fa-triangle-exclamation text-amber-900 text-sm"></i>
            <div>
              <div class="font-bold text-[11px]">Ada Penyesuaian Waktu:</div>
              <div class="text-[10px] opacity-90">${primaryTx.delay_reason || 'Sedang proses perlakuan bahan khusus'}</div>
            </div>
          </div>
        ` : ''}
        <!-- Big Estimated Ready Time -->
        <div class="bg-black/20 backdrop-blur-md rounded-2xl p-3.5 my-3">
          <div class="flex justify-between items-center text-[11px] mb-1 text-sky-100">
            <span>Perkiraan Selesai:</span>
            <span class="font-bold text-white text-xs">${formatFriendlyETA(primaryTx.estimated_completion_time)}</span>
          </div>
          <div class="w-full bg-white/20 h-2 rounded-full overflow-hidden my-2">
            <div class="bg-amber-300 h-2 rounded-full transition-all duration-500" style="width: ${progressPct}%"></div>
          </div>
          <div class="flex justify-between items-center text-[10px] text-sky-200">
            <span>Status: <b>${primaryTx.status_label_id}</b></span>
            <span>Biaya: <b>${formatRupiah(primaryTx.total_cost)}</b> (${primaryTx.payment_status === 'paid' ? 'Lunas' : 'Belum Lunas'})</span>
          </div>
        </div>
        <button onclick="viewTrackingDetail(${primaryTx.id})" class="w-full py-2.5 bg-white text-brand-700 hover:bg-sky-50 font-bold text-xs rounded-xl shadow-md transition flex items-center justify-center space-x-2">
          <i class="fa-solid fa-qrcode"></i>
          <span>Lihat QR Pengambilan & Detail</span>
        </button>
      </div>
    `;
  } else {
    activeCard = `
      <div class="bg-white rounded-3xl p-6 text-center border border-slate-100 shadow-sm mb-5">
        <div class="w-14 h-14 bg-sky-50 rounded-2xl mx-auto flex items-center justify-center text-brand-600 mb-3">
          <i class="fa-solid fa-basket-shopping text-xl"></i>
        </div>
        <h3 class="text-sm font-bold text-slate-800">Tidak Ada Cucian Aktif</h3>
        <p class="text-xs text-slate-500 mt-1 max-w-[240px] mx-auto">
          Bawa cucian Anda ke outlet Prestige Laundry! Staf kami siap membantu proses pencucian cepat.
        </p>
      </div>
    `;
  }
  return `
    <div class="space-y-4">
      <!-- Greeting Header -->
      <div class="flex items-center justify-between">
        <div>
          <span class="text-xs text-slate-500 font-medium">Selamat datang,</span>
          <h2 class="text-lg font-bold text-slate-900">${user.name} 👋</h2>
        </div>
      </div>
      <!-- Active Laundry Section -->
      ${activeCard}
      <!-- Quick Actions: Lacak Cucian & Riwayat Cucian Side-by-Side -->
      <div class="grid grid-cols-2 gap-3">
        <button onclick="navigateTo('tracking')" class="bg-white p-3.5 rounded-2xl border border-slate-100 shadow-xs text-left hover:border-brand-300 hover:shadow-sm transition flex flex-col justify-between space-y-2.5 group">
          <div class="w-10 h-10 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center text-base group-hover:scale-105 transition">
            <i class="fa-solid fa-route"></i>
          </div>
          <div>
            <div class="text-xs font-bold text-slate-900">Lacak Cucian</div>
            <div class="text-[10px] text-slate-400 mt-0.5">Status live & QR cucian</div>
          </div>
        </button>
        <button onclick="navigateTo('history')" class="bg-white p-3.5 rounded-2xl border border-slate-100 shadow-xs text-left hover:border-amber-300 hover:shadow-sm transition flex flex-col justify-between space-y-2.5 group">
          <div class="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center text-base group-hover:scale-105 transition">
            <i class="fa-solid fa-clock-rotate-left"></i>
          </div>
          <div>
            <div class="text-xs font-bold text-slate-900">Riwayat Cucian</div>
            <div class="text-[10px] text-slate-400 mt-0.5">Nota & arsip transaksi</div>
          </div>
        </button>
      </div>
      <!-- Recent Transactions List -->
      <div class="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs">
        <div class="flex items-center justify-between mb-3">
          <h4 class="text-xs font-bold text-slate-800">Cucian Terakhir</h4>
          <button onclick="navigateTo('history')" class="text-[11px] text-brand-600 font-semibold hover:underline">Lihat Semua</button>
        </div>
        <div class="space-y-2.5">
          ${recentTxs && recentTxs.length > 0 ? recentTxs.slice(0, 3).map(tx => `
            <div onclick="viewTrackingDetail(${tx.id})" class="p-2.5 bg-slate-50 hover:bg-slate-100/80 rounded-xl flex items-center justify-between cursor-pointer transition">
              <div class="flex items-center space-x-2.5">
                <div class="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-600 text-xs">
                  <i class="fa-solid fa-shirt"></i>
                </div>
                <div>
                  <div class="text-xs font-bold text-slate-800">${tx.service_name}</div>
                  <div class="text-[10px] text-slate-400 font-mono">${tx.transaction_code} · ${formatWIB(tx.created_at).split(',')[0]}</div>
                </div>
              </div>
              <div class="text-right">
                ${getStatusBadge(tx.status)}
                <div class="text-[11px] font-bold text-slate-700 mt-1">${formatRupiah(tx.total_cost)}</div>
              </div>
            </div>
          `).join('') : '<p class="text-xs text-slate-400 text-center py-3">Belum ada riwayat cucian.</p>'}
        </div>
      </div>
    </div>
  `;
}
// ============================================================================
// 4. STAFF DASHBOARD (CASHIER & OPERATOR CONTROL CENTER)
// ============================================================================
function renderStaffDashboard(user, stats, activeTxs, machines) {
  const waitingCount = activeTxs ? activeTxs.filter(t => t.status === 'Waiting').length : 0;
  const inProgressCount = activeTxs ? activeTxs.filter(t => ['Machine Assigned', 'Washing', 'Drying', 'Completed'].includes(t.status)).length : 0;
  const readyCount = activeTxs ? activeTxs.filter(t => t.status === 'Ready for Pickup').length : 0;
  const currentFilter = state.staffOrderFilter || 'ALL';
  const filteredTxs = activeTxs ? activeTxs.filter(tx => {
    if (currentFilter === 'ALL') return true;
    return tx.status === currentFilter;
  }) : [];
  return `
    <div class="space-y-4">
      <!-- Staff Top Bar -->
      <div class="flex items-center justify-between">
        <div>
          <span class="text-[11px] text-brand-600 font-bold uppercase tracking-wider">Giliran Kasir & Operator</span>
          <h2 class="text-base font-bold text-slate-900">${user.name}</h2>
        </div>
        <button onclick="navigateTo('new-transaction')" class="bg-brand-600 hover:bg-brand-700 text-white px-3 py-1.5 rounded-xl text-xs font-bold shadow-md shadow-brand-500/30 flex items-center space-x-1.5 transition">
          <i class="fa-solid fa-plus text-[10px]"></i>
          <span>Order Baru</span>
        </button>
      </div>
      <!-- Quick Search & QR Scan Bar for Staff -->
      <div class="bg-white rounded-2xl p-3 border border-slate-200/80 shadow-xs flex items-center space-x-2">
        <div class="relative flex-1">
          <i class="fa-solid fa-magnifying-glass absolute left-3 top-2.5 text-slate-400 text-xs"></i>
          <input type="text" id="staff-search-input" onkeyup="if(event.key==='Enter') executeStaffFastSearch()" placeholder="Cari kode pesanan / no HP..." 
            class="w-full pl-8 pr-2 py-2 text-xs border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500 bg-slate-50">
        </div>
        <button onclick="executeStaffFastSearch()" class="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center space-x-1">
          <span>Cari</span>
        </button>
        <button onclick="openQRScannerModal()" class="px-3 py-2 bg-gradient-to-tr from-brand-600 to-sky-500 text-white rounded-xl text-xs font-bold shadow-xs flex items-center space-x-1.5 flex-shrink-0 hover:opacity-90">
          <i class="fa-solid fa-qrcode text-sm"></i>
          <span>Scan QR</span>
        </button>
      </div>
      <!-- Operational Status Cards -->
      <div class="grid grid-cols-3 gap-2">
        <div class="bg-amber-50 border border-amber-200/70 rounded-2xl p-3 text-center cursor-pointer hover:bg-amber-100 transition" onclick="setStaffOrderFilter('Waiting')">
          <div class="text-lg font-extrabold text-amber-700">${waitingCount}</div>
          <div class="text-[10px] font-semibold text-amber-600">Menunggu</div>
        </div>
        <div class="bg-sky-50 border border-sky-200/70 rounded-2xl p-3 text-center cursor-pointer hover:bg-sky-100 transition" onclick="setStaffOrderFilter('ALL')">
          <div class="text-lg font-extrabold text-sky-700">${inProgressCount}</div>
          <div class="text-[10px] font-semibold text-sky-600">Diproses</div>
        </div>
        <div class="bg-emerald-50 border border-emerald-200/70 rounded-2xl p-3 text-center cursor-pointer hover:bg-emerald-100 transition" onclick="setStaffOrderFilter('Ready for Pickup')">
          <div class="text-lg font-extrabold text-emerald-700">${readyCount}</div>
          <div class="text-[10px] font-semibold text-emerald-600">Siap Diambil</div>
        </div>
      </div>
      <!-- Staff Quick Access to Pusat Kelola (Rak, Stok, Mesin, Pelanggan) -->
      <button onclick="navigateTo('manage-hub')" class="w-full p-3 bg-white hover:bg-slate-50 border border-slate-200/80 rounded-2xl text-left shadow-xs flex items-center justify-between transition group">
        <div class="flex items-center space-x-2.5">
          <div class="w-9 h-9 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center text-sm font-bold group-hover:scale-105 transition">
            <i class="fa-solid fa-boxes-stacked"></i>
          </div>
          <div>
            <div class="text-xs font-bold text-slate-800">Pusat Kelola Laundry</div>
            <div class="text-[10px] text-slate-400">Rak Penyimpanan, Stok Persediaan, Status Mesin & Pelanggan</div>
          </div>
        </div>
        <i class="fa-solid fa-chevron-right text-xs text-slate-400 group-hover:translate-x-1 transition"></i>
      </button>
      <!-- Active Orders with Interactive Status Filter & Action Tools -->
      <div class="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs">
        <div class="flex items-center justify-between mb-2.5">
          <h4 class="text-xs font-bold text-slate-800">Pesanan Aktif (${activeTxs.length})</h4>
          <span class="text-[10px] text-slate-400">Filter Status Pengerjaan</span>
        </div>
        <!-- Filter Chips by Status -->
        <div class="flex items-center space-x-1 overflow-x-auto pb-2 mb-2 text-[10px] font-bold no-scrollbar">
          <button onclick="setStaffOrderFilter('ALL')" class="px-2.5 py-1 rounded-full whitespace-nowrap transition ${currentFilter === 'ALL' ? 'bg-brand-600 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}">
            Semua (${activeTxs.length})
          </button>
          <button onclick="setStaffOrderFilter('Waiting')" class="px-2.5 py-1 rounded-full whitespace-nowrap transition ${currentFilter === 'Waiting' ? 'bg-amber-600 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}">
            Antre (${waitingCount})
          </button>
          <button onclick="setStaffOrderFilter('Machine Assigned')" class="px-2.5 py-1 rounded-full whitespace-nowrap transition ${currentFilter === 'Machine Assigned' ? 'bg-sky-600 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}">
            Masuk Mesin
          </button>
          <button onclick="setStaffOrderFilter('Washing')" class="px-2.5 py-1 rounded-full whitespace-nowrap transition ${currentFilter === 'Washing' ? 'bg-blue-600 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}">
            Cuci
          </button>
          <button onclick="setStaffOrderFilter('Drying')" class="px-2.5 py-1 rounded-full whitespace-nowrap transition ${currentFilter === 'Drying' ? 'bg-orange-600 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}">
            Kering
          </button>
          <button onclick="setStaffOrderFilter('Completed')" class="px-2.5 py-1 rounded-full whitespace-nowrap transition ${currentFilter === 'Completed' ? 'bg-indigo-600 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}">
            Lipat
          </button>
          <button onclick="setStaffOrderFilter('Ready for Pickup')" class="px-2.5 py-1 rounded-full whitespace-nowrap transition ${currentFilter === 'Ready for Pickup' ? 'bg-emerald-600 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}">
            Siap Ambil (${readyCount})
          </button>
        </div>
        <div class="space-y-3">
          ${filteredTxs.length > 0 ? filteredTxs.map(tx => `
            <div class="p-3.5 bg-slate-50/80 border border-slate-200/90 rounded-2xl shadow-xs space-y-2 hover:border-brand-300 transition">
              <!-- Top Row: Customer Info & Status Pill -->
              <div class="flex items-start justify-between">
                <div>
                  <div class="flex items-center space-x-2">
                    <h4 class="text-xs font-bold text-slate-900 leading-tight">${tx.customer_name}</h4>
                    <span class="text-[10px] font-mono text-slate-400 font-semibold">${tx.transaction_code}</span>
                  </div>
                  <div class="text-[11px] text-slate-500 mt-0.5">
                    <span>${tx.service_name}</span>
                    <span class="text-slate-300 mx-1">·</span>
                    <span class="font-bold text-slate-700">${tx.weight_kg} kg</span>
                    <span class="text-slate-300 mx-1">·</span>
                    <span class="font-bold text-slate-900">${formatRupiah(tx.total_cost)}</span>
                  </div>
                </div>
                <div class="flex flex-col items-end space-y-1 flex-shrink-0">
                  ${getStatusBadge(tx.status)}
                  <span class="text-[9px] font-bold ${tx.payment_status === 'paid' ? 'text-emerald-600' : tx.payment_status === 'pay_on_pickup' ? 'text-amber-600' : 'text-rose-600'}">
                    ${tx.payment_status === 'paid' ? '✓ Lunas' : tx.payment_status === 'pay_on_pickup' ? '⏳ Bayar Ambil' : '✕ Belum Lunas'}
                  </span>
                </div>
              </div>
              ${tx.shelf_number ? `
                <div class="text-[10px] text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 font-bold inline-flex items-center space-x-1">
                  <i class="fa-solid fa-box-archive text-emerald-600 text-[9px]"></i>
                  <span>Rak: <b>${tx.shelf_number}</b></span>
                </div>
              ` : ''}
              ${tx.is_delayed ? `
                <div class="text-[10px] text-amber-800 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200 font-bold inline-flex items-center space-x-1">
                  <i class="fa-solid fa-triangle-exclamation text-amber-600 text-[9px]"></i>
                  <span>Tunda: ${tx.delay_reason || 'Ada penyesuaian'}</span>
                </div>
              ` : ''}
              <!-- Bottom Row: ETA & Simplified Action Buttons -->
              <div class="pt-2 border-t border-slate-200/70 flex items-center justify-between">
                <div class="text-[10px] text-slate-500">
                  <span>Est: <b class="text-slate-700">${formatFriendlyETA(tx.estimated_completion_time)}</b></span>
                </div>
                <div class="flex items-center space-x-1.5">
                  <button onclick="openThermalReceiptModal(${tx.id})" class="p-1.5 text-slate-500 hover:text-slate-800 bg-white hover:bg-slate-100 rounded-lg text-xs border border-slate-200 transition" title="Cetak Nota">
                    <i class="fa-solid fa-print"></i>
                  </button>
                  <button onclick="openDelayModal(${tx.id})" class="p-1.5 text-amber-700 hover:text-amber-900 bg-amber-50 hover:bg-amber-100 rounded-lg text-xs border border-amber-200 transition" title="Info Keterlambatan">
                    <i class="fa-solid fa-clock-rotate-left"></i>
                  </button>
                  <button onclick="viewTrackingDetail(${tx.id})" class="p-1.5 text-brand-600 hover:text-brand-800 bg-brand-50 hover:bg-brand-100 rounded-lg text-xs border border-brand-200 transition" title="Detail & QR">
                    <i class="fa-solid fa-qrcode"></i>
                  </button>
                  ${renderStaffQuickActionButton(tx)}
                </div>
              </div>
            </div>
          `).join('') : '<p class="text-xs text-slate-400 text-center py-4">Tidak ada pesanan aktif pada filter ini.</p>'}
        </div>
      </div>
    </div>
  `;
}
function renderStaffQuickActionButton(tx) {
  const serviceType = tx.service_type || 'wash_and_dry';
  const steps = getStepsForTransaction(tx);
  const currentIdx = steps.findIndex(s => s.key === tx.status);
  if (tx.status === 'Waiting') {
    return `
      <div class="flex items-center space-x-1.5">
        <button onclick="openManualStatusModal(${tx.id}, 'Machine Assigned', ${tx.machine_id || 'null'})" class="bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold px-2.5 py-1 rounded-xl shadow-xs transition flex items-center space-x-1">
          <i class="fa-solid fa-gears text-[10px]"></i>
          <span>Pilih Mesin</span>
        </button>
      </div>
    `;
  }
  if (currentIdx >= 0 && currentIdx < steps.length - 1) {
    const nextStep = steps[currentIdx + 1];
    // If next is Ready for Pickup, trigger shelf prompt modal; if Drying, trigger dryer selection modal; if Picked Up, trigger pickup payment modal
    let clickAction = `advanceStatus(${tx.id}, '${nextStep.key}', '${serviceType}')`;
    if (nextStep.key === 'Ready for Pickup') {
      clickAction = `openShelfModal(${tx.id})`;
    } else if (nextStep.key === 'Drying') {
      clickAction = `openDryerSelectModal(${tx.id})`;
    } else if (nextStep.key === 'Picked Up') {
      clickAction = `openPickupPaymentModal(${tx.id})`;
    }
    const isPayNeeded = tx.payment_status !== 'paid';
    return `
      <div class="flex items-center space-x-1.5">
        ${isPayNeeded ? `
          <button onclick="openPaymentModal(${tx.id})" class="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-1 rounded-xl border border-emerald-300 transition flex items-center space-x-1" title="Kasir: Pembayaran">
            <i class="fa-solid fa-money-bill-wave text-[9px]"></i>
            <span>Bayar</span>
          </button>
        ` : ''}
        <button onclick="${clickAction}" class="bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold px-2.5 py-1 rounded-xl shadow-xs transition flex items-center space-x-1">
          <i class="fa-solid ${nextStep.icon} text-[10px]"></i>
          <span>${nextStep.label}</span>
        </button>
      </div>
    `;
  }
  return `<span class="text-[10px] text-emerald-600 font-bold flex items-center space-x-1"><i class="fa-solid fa-circle-check"></i><span>Selesai</span></span>`;
}
// ============================================================================
// 5. OWNER DASHBOARD
// ============================================================================
function renderOwnerDashboard(user, stats) {
  return `
    <div class="space-y-4">
      <div class="flex items-center justify-between">
        <div>
          <span class="text-[11px] text-purple-600 font-bold uppercase tracking-wider">Pemilik Outlet</span>
          <h2 class="text-base font-bold text-slate-900">${user.name}</h2>
        </div>
        <div class="text-[10px] bg-purple-50 text-purple-700 px-2.5 py-1 rounded-full font-bold border border-purple-200">
          Executive Real-Time View
        </div>
      </div>
      <!-- Financial Cards -->
      <div class="grid grid-cols-2 gap-3">
        <div class="bg-gradient-to-br from-emerald-600 to-teal-700 rounded-2xl p-3.5 text-white shadow-md">
          <div class="text-[10px] font-semibold text-emerald-100 uppercase tracking-wider">Omzet Hari Ini</div>
          <div class="text-base font-extrabold mt-0.5">${formatRupiah(stats.revenue_today)}</div>
          <div class="text-[9px] text-emerald-200 mt-1">${stats.transactions_today} transaksi hari ini</div>
        </div>
        <div class="bg-gradient-to-br from-purple-700 to-indigo-800 rounded-2xl p-3.5 text-white shadow-md">
          <div class="text-[10px] font-semibold text-purple-200 uppercase tracking-wider">Omzet Bulan Ini</div>
          <div class="text-base font-extrabold mt-0.5">${formatRupiah(stats.revenue_month)}</div>
          <div class="text-[9px] text-purple-200 mt-1">${stats.total_customers} pelanggan terdaftar</div>
        </div>
      </div>
      <!-- Operational KPIs -->
      <div class="grid grid-cols-3 gap-2">
        <div class="bg-white border border-slate-100 rounded-2xl p-3 text-center shadow-xs">
          <div class="text-base font-bold text-slate-800">${stats.transactions_active}</div>
          <div class="text-[10px] text-slate-500 font-medium">Cucian Aktif</div>
        </div>
        <div class="bg-white border border-slate-100 rounded-2xl p-3 text-center shadow-xs">
          <div class="text-base font-bold text-emerald-600">${stats.machines_available} / ${stats.total_machines}</div>
          <div class="text-[10px] text-slate-500 font-medium">Mesin Siap</div>
        </div>
        <div class="bg-white border border-slate-100 rounded-2xl p-3 text-center shadow-xs">
          <div class="text-base font-bold text-blue-600">${stats.total_staff}</div>
          <div class="text-[10px] text-slate-500 font-medium">Staf Aktif</div>
        </div>
      </div>

      <!-- Direct Financial Report Downloads -->
      <div class="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs">
        <div class="flex items-center justify-between mb-2.5">
          <div>
            <h4 class="text-xs font-bold text-slate-800">Unduh Laporan Transaksi</h4>
            <p class="text-[10px] text-slate-400">Ekspor rekap pembukuan outlet</p>
          </div>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <button onclick="downloadExportExcel()" class="py-2.5 px-3 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 transition shadow-xs">
            <i class="fa-solid fa-file-excel text-emerald-600 text-sm"></i>
            <span>Unduh Excel (.xlsx)</span>
          </button>
          <button onclick="downloadExportCsv()" class="py-2.5 px-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 transition shadow-xs">
            <i class="fa-solid fa-file-csv text-slate-600 text-sm"></i>
            <span>Unduh CSV (.csv)</span>
          </button>
        </div>
      </div>
      <!-- Quick Management Hub -->
      <div class="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs">
        <h4 class="text-xs font-bold text-slate-800 mb-3">Menu Manajemen Outlet</h4>
        <div class="space-y-2.5">
          <!-- Featured: Pusat Kelola Laundry (Rak, Stok Persediaan, Status Mesin, Pelanggan) -->
          <button onclick="navigateTo('manage-hub')" class="w-full p-3.5 bg-gradient-to-r from-brand-600 via-sky-600 to-teal-600 text-white hover:from-brand-700 hover:to-teal-700 rounded-2xl text-left shadow-md shadow-brand-600/20 transition flex items-center justify-between group">
            <div class="flex items-center space-x-3">
              <div class="w-10 h-10 rounded-xl bg-white/20 backdrop-blur-xs text-white flex items-center justify-center text-lg shadow-xs group-hover:scale-105 transition">
                <i class="fa-solid fa-boxes-stacked"></i>
              </div>
              <div>
                <div class="flex items-center space-x-1.5">
                  <span class="text-xs font-extrabold text-white tracking-wide">Pusat Kelola Laundry</span>
                  <span class="text-[9px] bg-white/20 text-white font-bold px-1.5 py-0.2 rounded-md">Lengkap</span>
                </div>
                <div class="text-[10px] text-sky-100 mt-0.5">Kelola Rak Penyimpanan, Stok Persediaan, Status Mesin & Pelanggan</div>
              </div>
            </div>
            <i class="fa-solid fa-chevron-right text-xs text-white/80 group-hover:translate-x-1 transition"></i>
          </button>
          <div class="grid grid-cols-2 gap-2.5">
            <button onclick="navigateTo('services')" class="p-3 bg-slate-50 hover:bg-slate-100 rounded-xl text-left border border-slate-200/60 transition">
              <div class="w-7 h-7 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center text-xs mb-1.5">
                <i class="fa-solid fa-list-check"></i>
              </div>
              <div class="text-xs font-bold text-slate-800">Kelola Layanan</div>
              <div class="text-[9px] text-slate-400">Tarif & estimasi durasi</div>
            </button>
            <button onclick="navigateTo('staff')" class="p-3 bg-slate-50 hover:bg-slate-100 rounded-xl text-left border border-slate-200/60 transition">
              <div class="w-7 h-7 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center text-xs mb-1.5">
                <i class="fa-solid fa-users-gear"></i>
              </div>
              <div class="text-xs font-bold text-slate-800">Kelola Staf</div>
              <div class="text-[9px] text-slate-400">Akun kasir & operator</div>
            </button>
          </div>
          <!-- Google Drive & Spreadsheet Integration (Owner Only) -->
          <button onclick="navigateTo('google-integration')" class="w-full p-3.5 bg-gradient-to-r from-emerald-50 via-teal-50 to-sky-50 hover:from-emerald-100 hover:to-teal-100 rounded-2xl text-left border border-emerald-300/80 transition shadow-xs flex items-center justify-between">
            <div class="flex items-center space-x-3">
              <div class="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center text-base shadow-sm">
                <i class="fa-brands fa-google-drive"></i>
              </div>
              <div>
                <div class="flex items-center space-x-1.5">
                  <span class="text-xs font-bold text-slate-900">Integrasi Google Drive & Sheet</span>
                  <span class="text-[9px] bg-emerald-100 text-emerald-800 font-bold px-1.5 py-0.2 rounded-md border border-emerald-300">Khusus Owner</span>
                </div>
                <div class="text-[10px] text-slate-600 mt-0.5">Tautkan akun Google, auto-sync spreadsheet & cadangan database</div>
              </div>
            </div>
            <i class="fa-solid fa-chevron-right text-xs text-emerald-600 mr-1"></i>
          </button>
        </div>
      </div>
    </div>
  `;
}
// ============================================================================
// 6. NEW LAUNDRY TRANSACTION SCREEN (FLEXIBLE ESTIMATION & PAYMENT OPTIONS)
// ============================================================================
function renderNewTransactionScreen(customers, machines, services) {
  return `
    <div class="space-y-4">
      <div class="flex items-center justify-between">
        <div class="flex items-center space-x-2.5">
          <button onclick="historyBack()" class="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-600 text-xs hover:bg-slate-100 transition shadow-xs">
            <i class="fa-solid fa-arrow-left"></i>
          </button>
          <div>
            <h2 class="text-base font-bold text-slate-900">Transaksi Cucian Baru</h2>
            <p class="text-xs text-slate-500">Input data cucian, metode bayar & estimasi selesai</p>
          </div>
        </div>
        <button onclick="openAddCustomerModal()" class="text-brand-600 bg-brand-50 border border-brand-200 px-2.5 py-1 rounded-xl text-xs font-bold hover:bg-brand-100 transition flex items-center space-x-1">
          <i class="fa-solid fa-user-plus text-[10px]"></i>
          <span>Pelanggan Baru</span>
        </button>
      </div>
      <form id="new-tx-form" onsubmit="handleNewTransactionSubmit(event)" class="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs space-y-3.5">
        <!-- 1. Customer Selection (Direct typing & inline dropdown without popup) -->
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Pilih / Ketik Pelanggan <span class="text-rose-500">*</span></label>
          <div class="relative">
            <input type="text" id="tx-customer-search-inline" oninput="filterInlineCustomerOptions(this.value)" placeholder="Ketik nama atau nomor HP pelanggan..." 
              class="w-full p-2.5 pl-8 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-500 outline-none bg-slate-50">
            <i class="fa-solid fa-magnifying-glass absolute left-3 top-3 text-slate-400 text-xs"></i>
          </div>
          <select id="tx-customer-id" required size="3" class="w-full mt-1 p-1 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-500 outline-none bg-white">
            <option value="" disabled selected>-- Pilih salah satu dari daftar --</option>
            ${customers.map(c => `<option value="${c.id}">${c.name} (${c.phone})</option>`).join('')}
          </select>
        </div>
        <!-- 2. Service Selection (Laundry Usaha Reguler & Kilat) -->
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Paket Layanan Laundry <span class="text-rose-500">*</span></label>
          <select id="tx-service-id" required onchange="recalculateTransactionForm()" class="w-full p-2.5 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-500 outline-none">
            <option value="">-- Pilih Paket Layanan --</option>
            ${services.map(s => `
              <option value="${s.id}" data-price="${s.price}" data-unit="${s.price_unit}" data-duration="${s.duration_minutes}" data-type="${s.service_type || 'wash_and_dry'}" data-t-cuci="${s.process_time_cuci || 45}" data-t-kering="${s.process_time_kering || 45}" data-t-setrika="${s.process_time_setrika_per_kg || 15}" data-t-lipat="${s.process_time_lipat_per_kg || 5}">
                ${s.name} (${s.duration_minutes} mnt) - ${formatRupiah(s.price)}${s.price_unit === 'per_kg' ? '/kg' : '/load'}
              </option>
            `).join('')}
          </select>
        </div>
        <!-- 3. Machine Selection (Filter out maintenance machines) -->
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Pilih Mesin Operasional (Opsional)</label>
          <select id="tx-machine-id" class="w-full p-2.5 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-500 outline-none">
            <option value="">-- Alokasikan Mesin Nanti / Antrean --</option>
            ${machines.map(m => {
              const isMaint = m.status === 'maintenance';
              const isInUse = m.status === 'in_use';
              const label = isMaint ? ' - Rusak / Perbaikan' : isInUse ? ' - Sedang Dipakai' : ' - Tersedia';
              return `
                <option value="${m.id}" ${isMaint || isInUse ? 'disabled' : ''}>
                  ${m.machine_code} - ${m.name} (${m.capacity_kg} kg)${label}
                </option>
              `;
            }).join('')}
          </select>
        </div>
        <!-- 4. Weight in Kg & Overload Warning (>10kg) -->
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Berat Cucian (Kg)</label>
          <input type="number" step="0.1" id="tx-weight" value="5.0" min="0.5" max="50" oninput="recalculateTransactionForm()"
            class="w-full p-2.5 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-500 outline-none font-bold">
          <!-- Warning banner if weight > 10kg -->
          <div id="tx-weight-warning" class="hidden mt-2 p-3 bg-amber-50 border-2 border-amber-300 rounded-xl text-amber-950 text-xs">
            <div class="flex items-center space-x-2 font-bold text-amber-900 mb-1">
              <i class="fa-solid fa-triangle-exclamation text-amber-600"></i>
              <span>Perhatian: Cucian Skala Besar (> 10 Kg)</span>
            </div>
            <p class="text-[11px] text-amber-800 leading-tight">
              Beban cucian lebih dari 10kg membutuhkan beberapa siklus mesin. Disarankan memilih estimasi pengerjaan:
            </p>
            <div class="flex space-x-2 mt-2">
              <button type="button" onclick="setEstimationPreset('heavy_fast')" class="px-2.5 py-1 bg-amber-200 hover:bg-amber-300 text-amber-950 font-bold rounded-lg text-[10px]">
                ⚡ 1-2 Jam (Prioritas Mesin)
              </button>
              <button type="button" onclick="setEstimationPreset('heavy_standard')" class="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg text-[10px]">
                ⏱️ 4 Jam (Optimal Selesai)
              </button>
            </div>
          </div>
        </div>
        <!-- 5. Payment Options (Method & Status) -->
        <div class="grid grid-cols-2 gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
          <div>
            <label class="block text-[11px] font-bold text-slate-700 mb-1">Metode Pembayaran</label>
            <select id="tx-payment-method" class="w-full p-2 text-xs border border-slate-200 rounded-lg outline-none bg-white">
              <option value="cash">Tunai (Cash)</option>
              <option value="qris">QRIS (GoPay/OVO/BCA)</option>
              <option value="transfer">Transfer Bank</option>
            </select>
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-700 mb-1">Status Pembayaran</label>
            <select id="tx-payment-status" class="w-full p-2 text-xs border border-slate-200 rounded-lg outline-none bg-white font-semibold">
              <option value="paid" class="text-emerald-700">✓ Lunas Sekarang</option>
              <option value="pay_on_pickup" class="text-amber-700">⏳ Bayar Saat Ambil</option>
              <option value="unpaid" class="text-rose-700">✕ Belum Lunas</option>
            </select>
          </div>
        </div>
        <!-- Hidden field for calculated estimated completion time -->
        <input type="hidden" id="tx-final-estimated-time" value="">
        <!-- 7. Notes -->
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Catatan Khusus</label>
          <input type="text" id="tx-notes" placeholder="Contoh: Pakaian putih dipisah, ekstra pewangi"
            class="w-full p-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-500 outline-none">
        </div>
        <!-- Live Calculation Box -->
        <div class="bg-brand-50 border border-brand-200 rounded-2xl p-3 space-y-1.5">
          <div class="flex justify-between text-xs">
            <span class="text-slate-600">Perkiraan Selesai:</span>
            <span id="calc-est-time" class="font-bold text-brand-800">-</span>
          </div>
          <div class="flex justify-between text-xs">
            <span class="text-slate-600">Kategori / Durasi Standar:</span>
            <span id="calc-duration" class="font-semibold text-slate-700">-</span>
          </div>
          <div class="pt-2 border-t border-brand-200/80 flex justify-between items-center">
            <span class="text-xs font-bold text-slate-800">Total Biaya Cucian:</span>
            <span id="calc-total-cost" class="text-sm font-extrabold text-brand-700">Rp 0</span>
          </div>
        </div>
        <button type="submit" class="w-full py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs font-bold shadow-md shadow-brand-500/30 transition flex items-center justify-center space-x-1.5">
          <i class="fa-solid fa-play text-[10px]"></i>
          <span>Simpan & Daftarkan Transaksi</span>
        </button>
      </form>
    </div>
  `;
}
// ============================================================================
// 7. LAUNDRY TRACKING SCREEN (DYNAMIC PIPELINE PER SERVICE TYPE)
// ============================================================================
function renderTrackingAdvanceButton(tx) {
  const serviceType = tx.service_type || 'wash_and_dry';
  const steps = getStepsForTransaction(tx);
  const currentIdx = steps.findIndex(s => s.key === tx.status);
  if (currentIdx < 0 || currentIdx >= steps.length - 1) {
    return `
      <div class="p-3 bg-emerald-950/60 border border-emerald-500/40 rounded-xl text-center">
        <div class="text-xs font-bold text-emerald-300 flex items-center justify-center space-x-1.5">
          <i class="fa-solid fa-circle-check"></i>
          <span>Cucian Telah Selesai & Diserahkan</span>
        </div>
        <p class="text-[10px] text-emerald-200/70 mt-0.5">Seluruh tahapan pengerjaan transaksi ini telah selesai sempurna.</p>
      </div>
    `;
  }
  const nextStep = steps[currentIdx + 1];
  let clickHandler = `advanceStatus(${tx.id}, '${nextStep.key}', '${serviceType}')`;
  if (tx.status === 'Waiting') {
    clickHandler = `openManualStatusModal(${tx.id}, 'Machine Assigned', ${tx.machine_id || 'null'})`;
  } else if (nextStep.key === 'Drying') {
    clickHandler = `openDryerSelectModal(${tx.id})`;
  } else if (nextStep.key === 'Ready for Pickup') {
    clickHandler = `openShelfModal(${tx.id})`;
  } else if (nextStep.key === 'Picked Up') {
    clickHandler = `openPickupPaymentModal(${tx.id})`;
  }
  const stepColorMap = {
    'Machine Assigned': 'from-sky-600 to-sky-700',
    'Washing': 'from-blue-600 to-indigo-700',
    'Drying': 'from-orange-500 to-amber-600',
    'Completed': 'from-indigo-600 to-purple-700',
    'Ready for Pickup': 'from-emerald-600 to-teal-700 ring-2 ring-emerald-400',
    'Picked Up': 'from-slate-700 to-slate-900'
  };
  const bgGrad = stepColorMap[nextStep.key] || 'from-brand-600 to-sky-600';
  return `
    <div class="space-y-1.5">
      <button onclick="${clickHandler}" 
        class="w-full py-3 bg-gradient-to-r ${bgGrad} hover:opacity-95 text-white font-bold rounded-xl shadow-lg transition flex items-center justify-center space-x-2 text-xs">
        <i class="fa-solid ${nextStep.icon} text-sm"></i>
        <span>Lanjut Tahap: <b>${nextStep.label}</b></span>
      </button>
      <p class="text-[10px] text-slate-300 text-center">${nextStep.desc}</p>
    </div>
  `;
}
function renderCustomerTrackingSearchScreen(recentTxs = []) {
  return `
    <div class="space-y-4">
      <div class="flex items-center space-x-2.5">
        <button onclick="historyBack()" class="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-600 text-xs hover:bg-slate-100 transition shadow-xs">
          <i class="fa-solid fa-arrow-left"></i>
        </button>
        <div>
          <h2 class="text-base font-bold text-slate-900">Lacak Status Cucian</h2>
          <p class="text-xs text-slate-500">Cek proses cucian Anda secara real-time</p>
        </div>
      </div>
      <!-- Quick Search Bar for Receipt / Code -->
      <div class="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs space-y-3">
        <label class="block text-xs font-bold text-slate-800">Masukkan Nomor Nota / Resi Transaksi</label>
        <div class="flex space-x-2">
          <div class="relative flex-1">
            <i class="fa-solid fa-receipt absolute left-3 top-3 text-slate-400 text-xs"></i>
            <input type="text" id="customer-track-input" onkeyup="if(event.key==='Enter') executeCustomerTrackingSearch()" placeholder="Contoh: PL-260915-001" 
              class="w-full pl-8 pr-3 py-2.5 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-500 outline-none uppercase font-mono font-bold bg-slate-50">
          </div>
          <button onclick="executeCustomerTrackingSearch()" class="px-4 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs font-bold shadow-md shadow-brand-500/30 transition flex items-center space-x-1.5 flex-shrink-0">
            <i class="fa-solid fa-magnifying-glass text-[10px]"></i>
            <span>Lacak</span>
          </button>
        </div>
        <p class="text-[10px] text-slate-400">Kode transaksi tertera pada nota kertas atau pesan WhatsApp Anda.</p>
      </div>
      <!-- Recent Transactions List if available -->
      ${recentTxs && recentTxs.length > 0 ? `
        <div class="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs space-y-2.5">
          <h4 class="text-xs font-bold text-slate-800 flex items-center space-x-1.5">
            <i class="fa-solid fa-clock-rotate-left text-brand-600"></i>
            <span>Pesanan Terakhir Anda</span>
          </h4>
          <div class="space-y-2">
            ${recentTxs.map(t => `
              <div onclick="viewTrackingDetail(${t.id})" class="p-3 bg-slate-50 hover:bg-brand-50 border border-slate-200 hover:border-brand-200 rounded-xl cursor-pointer transition flex items-center justify-between">
                <div>
                  <div class="flex items-center space-x-1.5">
                    <span class="text-xs font-bold font-mono text-brand-700">${t.transaction_code}</span>
                    ${getStatusBadge(t.status)}
                  </div>
                  <div class="text-[11px] font-semibold text-slate-800 mt-0.5">${t.service_name}</div>
                  <div class="text-[10px] text-slate-400">${formatWIB(t.created_at)}</div>
                </div>
                <div class="text-right">
                  <div class="text-xs font-extrabold text-slate-900">${formatRupiah(t.total_cost)}</div>
                  <span class="text-[10px] text-brand-600 font-bold hover:underline flex items-center space-x-1 mt-0.5 justify-end">
                    <span>Lihat</span>
                    <i class="fa-solid fa-chevron-right text-[8px]"></i>
                  </span>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      ` : `
        <div class="bg-white rounded-3xl p-8 text-center border border-slate-100 shadow-xs">
          <i class="fa-solid fa-basket-shopping text-3xl text-slate-300 mb-2"></i>
          <h3 class="text-xs font-bold text-slate-700">Tidak Ada Cucian Aktif</h3>
          <p class="text-[11px] text-slate-400 mt-1">Cucian baru yang didaftarkan akan otomatis muncul di sini.</p>
        </div>
      `}
    </div>
  `;
}
function renderLaundryTrackingScreen(tx) {
  const isReady = tx.status === 'Ready for Pickup';
  const isPicked = tx.status === 'Picked Up';
  const steps = getStepsForTransaction(tx);
  const currentIndex = steps.findIndex(s => s.key === tx.status);
  const isStaffOrOwner = state.user && (state.user.role === 'staff' || state.user.role === 'owner');
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(tx.transaction_code)}`;
  return `
    <div class="space-y-4 pb-6">
      <!-- Back & Header -->
      <div class="flex items-center justify-between">
        <button onclick="historyBack()" class="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-600 text-xs">
          <i class="fa-solid fa-arrow-left"></i>
        </button>
        <div class="text-center">
          <h2 class="text-sm font-bold text-slate-900">Pelacakan Cucian</h2>
          <span class="text-[10px] font-mono text-brand-600 font-bold">${tx.transaction_code}</span>
        </div>
        <button onclick="openThermalReceiptModal(${tx.id})" class="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-600 text-xs" title="Lihat Struk">
          <i class="fa-solid fa-receipt"></i>
        </button>
      </div>
      <!-- Quick Search Bar for Other Code -->
      <div class="bg-slate-50 border border-slate-200 rounded-2xl p-2.5 flex items-center space-x-2">
        <input type="text" id="customer-track-alt-input" onkeyup="if(event.key==='Enter') executeCustomerTrackingSearch(this.value)" placeholder="Lacak resi lain: PL-..."
          class="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl outline-none font-mono uppercase font-semibold">
        <button onclick="executeCustomerTrackingSearch(document.getElementById('customer-track-alt-input').value)" class="px-3 py-1.5 bg-slate-800 text-white font-bold rounded-xl text-xs hover:bg-slate-900 transition">
          Cari
        </button>
      </div>
      <!-- IN-TRACKING STAFF & OWNER CONTROL PANEL -->
      ${isStaffOrOwner ? `
        <div class="bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white p-4 rounded-3xl shadow-lg border border-slate-700 space-y-2.5">
          <div class="flex items-center justify-between">
            <div class="flex items-center space-x-2">
              <span class="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
              <span class="text-xs font-bold uppercase tracking-wider text-sky-300">Kendali Kasir & Operator</span>
            </div>
            <span class="text-[10px] bg-slate-800 text-slate-300 px-2 py-0.5 rounded-lg border border-slate-700 font-mono">${tx.transaction_code}</span>
          </div>
          <!-- 1-Click Advance Button -->
          <div>
            ${renderTrackingAdvanceButton(tx)}
          </div>
          <!-- Fast Action Tools: Pay, Shelf, Delay -->
          <div class="grid grid-cols-3 gap-1.5 pt-2 border-t border-slate-700/80">
            <button onclick="openPaymentModal(${tx.id})" class="py-2 bg-slate-800 hover:bg-slate-700 text-emerald-400 rounded-xl text-[10px] font-bold border border-slate-700 flex items-center justify-center space-x-1.5 transition">
              <i class="fa-solid fa-money-bill-wave text-[11px]"></i>
              <span>${tx.payment_status === 'paid' ? 'Ubah Bayar' : 'Bayar'}</span>
            </button>
            <button onclick="openShelfModal(${tx.id})" class="py-2 bg-slate-800 hover:bg-slate-700 text-sky-400 rounded-xl text-[10px] font-bold border border-slate-700 flex items-center justify-center space-x-1.5 transition">
              <i class="fa-solid fa-box-archive text-[11px]"></i>
              <span>${tx.shelf_number ? 'Ganti Rak' : 'No. Rak'}</span>
            </button>
            <button onclick="openDelayModal(${tx.id})" class="py-2 bg-slate-800 hover:bg-slate-700 text-amber-400 rounded-xl text-[10px] font-bold border border-slate-700 flex items-center justify-center space-x-1.5 transition">
              <i class="fa-solid fa-clock-rotate-left text-[11px]"></i>
              <span>Tunda</span>
            </button>
          </div>
        </div>
      ` : ''}
      <!-- PROMINENT SHELF LOCATION CARD -->
      ${tx.shelf_number ? `
        <div class="bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 text-white p-4 rounded-2xl shadow-md flex items-center justify-between border-2 border-emerald-400">
          <div class="flex items-center space-x-3">
            <div class="w-10 h-10 bg-white text-emerald-800 rounded-2xl flex items-center justify-center text-lg font-extrabold shadow-sm">
              <i class="fa-solid fa-box-archive"></i>
            </div>
            <div>
              <div class="text-[10px] uppercase font-bold text-emerald-100 tracking-wider">Lokasi Rak Pengambilan</div>
              <div class="text-base font-extrabold text-white">${tx.shelf_number}</div>
            </div>
          </div>
          <span class="text-[10px] bg-white/20 text-white px-2.5 py-1 rounded-xl font-bold backdrop-blur-sm">Siap Ambil</span>
        </div>
      ` : ''}
      <!-- Delay Warning Banner if Delayed -->
      ${tx.is_delayed ? `
        <div class="bg-amber-50 border-2 border-amber-300 text-amber-950 p-3.5 rounded-2xl flex items-start space-x-3 shadow-xs">
          <div class="w-7 h-7 bg-amber-200 text-amber-800 rounded-xl flex items-center justify-center text-xs flex-shrink-0 mt-0.5">
            <i class="fa-solid fa-triangle-exclamation"></i>
          </div>
          <div class="flex-1">
            <div class="text-xs font-bold text-amber-900">Informasi Keterlambatan Cucian</div>
            <div class="text-[11px] text-amber-800 mt-0.5">${tx.delay_reason || 'Sedang proses perlakuan bahan khusus'}</div>
            <div class="text-[10px] text-amber-900 font-semibold mt-1">Perkiraan Waktu Baru: <b>${formatFriendlyETA(tx.estimated_completion_time)}</b></div>
          </div>
        </div>
      ` : ''}
      <!-- ORDER QR CODE & RECEIPT PREVIEW -->
      <div class="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs text-center">
        <div class="flex items-center justify-between mb-2">
          <div class="text-left">
            <h4 class="text-xs font-bold text-slate-800 flex items-center space-x-1.5">
              <i class="fa-solid fa-qrcode text-brand-600"></i>
              <span>Kode QR & Nota Pesanan</span>
            </h4>
            <p class="text-[10px] text-slate-400">Scan untuk verifikasi pengambilan kasir</p>
          </div>
          <div class="flex items-center space-x-1">
            ${getPaymentBadge(tx.payment_status, tx.payment_method)}
          </div>
        </div>
        <div class="my-2.5 flex justify-center">
          <div class="p-2.5 bg-slate-50 border border-slate-200 rounded-2xl inline-block shadow-xs">
            <img src="${qrUrl}" alt="QR Code ${tx.transaction_code}" class="w-28 h-28 rounded-lg mx-auto" onerror="renderFallbackQR(this, '${tx.transaction_code}')">
            <div class="mt-1 font-mono text-[11px] font-bold text-slate-700 tracking-wider">${tx.transaction_code}</div>
          </div>
        </div>
        <!-- Primary Action: Open Preview Modal first, then Print from there -->
        <div class="mt-3 space-y-2">
          <button onclick="openThermalReceiptModal(${tx.id})" class="w-full py-2.5 px-3 bg-gradient-to-r from-brand-600 to-sky-600 hover:from-brand-700 hover:to-sky-700 text-white rounded-xl text-xs font-bold flex items-center justify-center space-x-2 shadow-md shadow-brand-500/20 transition">
            <i class="fa-solid fa-file-invoice text-xs"></i>
            <span>Lihat Peninjau & Cetak Nota / QR</span>
          </button>
          <div class="flex items-center justify-center space-x-2 text-[11px] text-slate-500 pt-1">
            <button onclick="copyToClipboard('${tx.transaction_code}', 'Nomor pesanan ${tx.transaction_code} berhasil disalin!')" class="hover:text-brand-600 font-semibold flex items-center space-x-1">
              <i class="fa-regular fa-copy text-[10px]"></i>
              <span>Salin Nomor Pesanan</span>
            </button>
          </div>
        </div>
      </div>
      <!-- CATATAN KHUSUS CARD -->
      ${tx.notes ? `
        <div class="bg-amber-50/90 border border-amber-200 rounded-2xl p-3.5 flex items-start space-x-3 shadow-xs">
          <div class="w-7 h-7 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center text-xs flex-shrink-0 mt-0.5">
            <i class="fa-solid fa-note-sticky"></i>
          </div>
          <div class="flex-1">
            <div class="text-[11px] font-bold text-amber-900">Catatan Khusus Cucian:</div>
            <div class="text-xs text-amber-950 font-medium mt-1 leading-relaxed bg-white/80 p-2 rounded-xl border border-amber-200/60">${tx.notes}</div>
          </div>
        </div>
      ` : ''}
      <!-- Status Summary Card -->
      <div class="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs">
        <div class="flex justify-between items-center mb-2">
          <div class="flex items-center space-x-1.5">
            <span class="text-xs font-bold text-slate-800">${tx.service_name}</span>
            ${getServiceTypeBadge(tx.service_type, tx.is_self_service)}
          </div>
          ${getStatusBadge(tx.status)}
        </div>
        <div class="text-[11px] text-slate-500 mb-3">
          Mesin: <span class="font-semibold text-slate-700">${tx.machine_name || 'Menunggu Alokasi Mesin'} (${tx.machine_code || '-'})</span>
        </div>
        <div class="grid grid-cols-2 gap-2 bg-slate-50 p-2.5 rounded-xl text-center">
          <div>
            <div class="text-[10px] text-slate-400">Waktu Masuk</div>
            <div class="text-xs font-bold text-slate-700">${formatWIB(tx.start_time).split(',')[1] || tx.start_time}</div>
          </div>
          <div>
            <div class="text-[10px] text-slate-400">Estimasi Selesai</div>
            <div class="text-xs font-bold text-brand-700">${formatFriendlyETA(tx.estimated_completion_time)}</div>
          </div>
        </div>
      </div>
      <!-- DYNAMIC STEPPER PROGRESS BAR ACCORDING TO SERVICE TYPE -->
      <div class="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs">
        <div class="flex items-center justify-between mb-4">
          <h4 class="text-xs font-bold text-slate-800">Tahapan Pengerjaan Cucian</h4>
          <span class="text-[10px] text-slate-400">${steps.length} Tahap Layanan</span>
        </div>
        <div class="stepper-container">
          ${steps.map((step, idx) => {
            const isCompleted = idx < currentIndex || isPicked;
            const isCurrent = idx === currentIndex && !isPicked;
            const stepClass = isCompleted ? 'completed' : isCurrent ? 'current' : '';
            const readyClass = step.key === 'Ready for Pickup' ? 'ready-pickup' : '';
            return `
              <div class="stepper-step ${stepClass} ${readyClass}">
                ${idx < steps.length - 1 ? '<div class="stepper-line"></div>' : ''}
                <div class="stepper-icon">
                  <i class="fa-solid ${step.icon}"></i>
                </div>
                <div class="ml-3 flex-1 pb-2">
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-bold ${isCurrent ? 'text-amber-600 font-extrabold' : isCompleted ? 'text-slate-800' : 'text-slate-400'}">
                      ${step.label}
                    </span>
                    ${isCurrent ? '<span class="text-[9px] bg-amber-100 text-amber-800 font-bold px-1.5 py-0.5 rounded-md">Saat Ini</span>' : ''}
                    ${isCompleted && !isCurrent ? '<i class="fa-solid fa-check text-emerald-600 text-xs"></i>' : ''}
                  </div>
                  <p class="text-[10px] text-slate-400 mt-0.5">${step.desc}</p>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
      <!-- Audit Trail / History Log -->
      <div class="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs">
        <h4 class="text-xs font-bold text-slate-800 mb-2.5">Riwayat Aktivitas Pengerjaan</h4>
        <div class="space-y-2">
          ${tx.logs && tx.logs.length > 0 ? tx.logs.map(log => `
            <div class="text-[11px] pb-2 border-b border-slate-100 last:border-none last:pb-0">
              <div class="flex justify-between font-semibold text-slate-700">
                <span>${log.status}</span>
                <span class="text-[9px] text-slate-400">${formatWIB(log.created_at)}</span>
              </div>
              <div class="text-[10px] text-slate-500 mt-0.5">${log.notes || '-'}</div>
              ${log.created_by_name ? `<div class="text-[9px] text-slate-400 mt-0.5">Oleh: ${log.created_by_name}</div>` : ''}
            </div>
          `).join('') : '<p class="text-xs text-slate-400">Belum ada log riwayat.</p>'}
        </div>
      </div>
    </div>
  `;
}
/// ============================================================================
// 8. TRANSACTION HISTORY SCREEN
// ============================================================================
function renderHistoryScreen(transactions, currentFilter = 'all') {
  const filtered = currentFilter === 'all' ? transactions :
                   currentFilter === 'active' ? transactions.filter(t => t.status !== 'Picked Up') :
                   transactions.filter(t => t.status === currentFilter);
  return `
    <div class="space-y-4">
      <div class="flex items-center justify-between">
        <div class="flex items-center space-x-2.5">
          <button onclick="historyBack()" class="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-600 text-xs hover:bg-slate-100 transition shadow-xs">
            <i class="fa-solid fa-arrow-left"></i>
          </button>
          <div>
            <h2 class="text-base font-bold text-slate-900">Riwayat Transaksi</h2>
            <p class="text-xs text-slate-500">Semua catatan transaksi laundry</p>
          </div>
        </div>
      </div>
      <!-- Filter Pills -->
      <div class="flex space-x-1.5 overflow-x-auto pb-1 text-xs no-scrollbar">
        <button onclick="filterHistory('all')" class="px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition ${currentFilter === 'all' ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 border border-slate-200'}">Semua</button>
        <button onclick="filterHistory('active')" class="px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition ${currentFilter === 'active' ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 border border-slate-200'}">Sedang Proses</button>
        <button onclick="filterHistory('Picked Up')" class="px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition ${currentFilter === 'Picked Up' ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 border border-slate-200'}">Selesai</button>
      </div>
      <!-- Transactions List -->
      <div class="space-y-2.5">
        ${filtered.length > 0 ? filtered.map(tx => `
          <div class="bg-white rounded-2xl p-3.5 border border-slate-100 shadow-xs hover:border-brand-200 transition">
            <div class="flex items-start justify-between mb-2">
              <div>
                <div class="flex items-center space-x-2">
                  <span class="text-xs font-bold font-mono text-brand-700">${tx.transaction_code}</span>
                  ${getStatusBadge(tx.status)}
                </div>
                <h4 class="text-xs font-bold text-slate-800 mt-1">${tx.service_name}</h4>
                <div class="text-[10px] text-slate-400">Pelanggan: ${tx.customer_name} · ${tx.customer_phone}</div>
                ${tx.notes ? `<div class="text-[10px] text-amber-800 bg-amber-50 px-2 py-0.5 rounded-lg border border-amber-200/60 mt-1 inline-block">Catatan: ${tx.notes}</div>` : ''}
              </div>
              <div class="text-right">
                <div class="text-xs font-extrabold text-slate-900">${formatRupiah(tx.total_cost)}</div>
                <div class="text-[9px] text-slate-400 mt-0.5">${formatWIB(tx.created_at).split(',')[0]}</div>
              </div>
            </div>
            <div class="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
              <button onclick="viewTrackingDetail(${tx.id})" class="text-brand-600 font-bold hover:underline flex items-center space-x-1">
                <i class="fa-solid fa-route text-[10px]"></i>
                <span>Lacak Status</span>
              </button>
              <button onclick="openThermalReceiptModal(${tx.id})" class="text-slate-600 font-semibold hover:text-slate-900 flex items-center space-x-1">
                <i class="fa-solid fa-receipt text-[10px]"></i>
                <span>Nota Digital</span>
              </button>
            </div>
          </div>
        `).join('') : '<div class="bg-white rounded-2xl p-8 text-center text-xs text-slate-400 border border-slate-100">Tidak ada transaksi yang cocok.</div>'}
      </div>
    </div>
  `;
}
// ============================================================================
// 9. NOTIFICATIONS SCREEN
// ============================================================================
function renderNotificationsScreen(notifications) {
  return `
    <div class="space-y-4">
      <div class="flex items-center justify-between">
        <div class="flex items-center space-x-2.5">
          <button onclick="historyBack()" class="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-600 text-xs hover:bg-slate-100 transition shadow-xs">
            <i class="fa-solid fa-arrow-left"></i>
          </button>
          <div>
            <h2 class="text-base font-bold text-slate-900">Pemberitahuan</h2>
            <p class="text-xs text-slate-500">Notifikasi status cucian Anda</p>
          </div>
        </div>
        <button onclick="markAllNotificationsRead()" class="text-[11px] text-brand-600 font-bold hover:underline">
          Tandai Dibaca
        </button>
      </div>
      <div class="space-y-2.5">
        ${notifications.length > 0 ? notifications.map(n => {
          const isReady = n.title.includes('Siap Diambil');
          return `
            <div onclick="handleNotificationClick(${n.id}, ${n.transaction_id})" class="p-3.5 rounded-2xl border transition cursor-pointer ${!n.is_read ? 'bg-sky-50/70 border-sky-200' : 'bg-white border-slate-100'} ${isReady ? 'ring-1 ring-emerald-300' : ''}">
              <div class="flex items-start space-x-3">
                <div class="w-8 h-8 rounded-full ${isReady ? 'bg-emerald-100 text-emerald-700' : 'bg-brand-100 text-brand-700'} flex items-center justify-center text-xs flex-shrink-0">
                  <i class="fa-solid ${isReady ? 'fa-bell' : 'fa-info'}"></i>
                </div>
                <div class="flex-1">
                  <div class="flex items-center justify-between">
                    <h4 class="text-xs font-bold text-slate-800">${n.title}</h4>
                    ${!n.is_read ? '<span class="w-2 h-2 rounded-full bg-brand-600"></span>' : ''}
                  </div>
                  <p class="text-[11px] text-slate-600 mt-1 leading-snug">${n.message}</p>
                  <div class="text-[9px] text-slate-400 mt-1.5 font-medium">${formatWIB(n.created_at)}</div>
                </div>
              </div>
            </div>
          `;
        }).join('') : `
          <div class="bg-white rounded-2xl p-8 text-center border border-slate-100 shadow-xs">
            <i class="fa-regular fa-bell-slash text-2xl text-slate-300 mb-2"></i>
            <p class="text-xs text-slate-500 font-medium">Belum ada notifikasi baru.</p>
          </div>
        `}
      </div>
    </div>
  `;
}
// ============================================================================
// 10. PROFILE SCREEN
// ============================================================================
function renderProfileScreen(user) {
  return `
    <div class="space-y-4">
      <div class="flex items-center justify-between">
        <div class="flex items-center space-x-2.5">
          <button onclick="historyBack()" class="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-600 text-xs hover:bg-slate-100 transition shadow-xs">
            <i class="fa-solid fa-arrow-left"></i>
          </button>
          <div>
            <h2 class="text-base font-bold text-slate-900">Profil Saya</h2>
            <p class="text-xs text-slate-500">Informasi akun & preferensi</p>
          </div>
        </div>
      </div>
      <div class="text-center bg-white rounded-3xl p-6 border border-slate-100 shadow-xs">
        <div class="w-16 h-16 rounded-full bg-gradient-to-tr from-brand-600 to-sky-400 text-white text-2xl font-bold flex items-center justify-center mx-auto shadow-md mb-3">
          ${user.name.charAt(0)}
        </div>
        <h3 class="text-base font-bold text-slate-900">${user.name}</h3>
        <p class="text-xs text-slate-500 mt-0.5">${user.phone} ${user.email ? '· ' + user.email : ''}</p>
        <span class="inline-block mt-2 px-3 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${user.role === 'owner' ? 'bg-purple-100 text-purple-800' : user.role === 'staff' ? 'bg-blue-100 text-blue-800' : 'bg-emerald-100 text-emerald-800'}">
          ${user.role.toUpperCase()}
        </span>
      </div>
      <!-- Account Actions -->
      <div class="bg-white rounded-2xl border border-slate-100 shadow-xs overflow-hidden text-xs divide-y divide-slate-100">
        <button onclick="openEditProfileModal()" class="w-full px-4 py-3 text-left hover:bg-slate-50 flex items-center justify-between text-slate-700">
          <div class="flex items-center space-x-2.5">
            <i class="fa-regular fa-user text-slate-400"></i>
            <span class="font-medium">Ubah Profil & Kontak</span>
          </div>
          <i class="fa-solid fa-chevron-right text-[10px] text-slate-400"></i>
        </button>
        <button onclick="navigateTo('history')" class="w-full px-4 py-3 text-left hover:bg-slate-50 flex items-center justify-between text-slate-700">
          <div class="flex items-center space-x-2.5">
            <i class="fa-solid fa-clock-rotate-left text-slate-400"></i>
            <span class="font-medium">Riwayat Transaksi</span>
          </div>
          <i class="fa-solid fa-chevron-right text-[10px] text-slate-400"></i>
        </button>
        ${user.role === 'owner' ? `
        <button onclick="navigateTo('owner-data')" class="w-full px-4 py-3 text-left hover:bg-purple-50/60 flex items-center justify-between text-slate-800 group">
          <div class="flex items-center space-x-2.5">
            <div class="w-6 h-6 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center text-xs">
              <i class="fa-solid fa-table"></i>
            </div>
            <div>
              <span class="font-bold text-slate-900">Pusat Data Outlet (Tabel)</span>
              <p class="text-[10px] text-slate-400">Rekapitulasi 6 data dalam bentuk tabel</p>
            </div>
          </div>
          <i class="fa-solid fa-chevron-right text-[10px] text-purple-600 group-hover:translate-x-0.5 transition"></i>
        </button>
        ` : ''}
      </div>
      <!-- Logout Button with Confirmation -->
      <button onclick="confirmLogoutModal()" class="w-full py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs rounded-xl border border-rose-200 transition flex items-center justify-center space-x-2 shadow-xs">
        <i class="fa-solid fa-arrow-right-from-bracket"></i>
        <span>Keluar dari Akun</span>
      </button>
    </div>
  `;
}
// ============================================================================
// 11. MACHINE MANAGEMENT (OWNER & STAFF)
// ============================================================================
function renderMachineManagementScreen(machines) {
  const isOwner = state.user && state.user.role === 'owner';
  return `
    <div class="space-y-4">
      <div class="flex items-center justify-between">
        <div class="flex items-center space-x-2.5">
          <button onclick="historyBack()" class="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-600 text-xs hover:bg-slate-100 transition shadow-xs">
            <i class="fa-solid fa-arrow-left"></i>
          </button>
          <div>
            <h2 class="text-base font-bold text-slate-900">${isOwner ? 'Manajemen Mesin' : 'Status & Kontrol Mesin'}</h2>
            <p class="text-xs text-slate-500">${isOwner ? 'Kelola mesin, servis & kapasitas' : 'Pantau & perbarui status operasional mesin'}</p>
          </div>
        </div>
        ${isOwner ? `
          <button onclick="openAddMachineModal()" class="bg-brand-600 hover:bg-brand-700 text-white px-3 py-1.5 rounded-xl text-xs font-bold shadow-md shadow-brand-500/30 flex items-center space-x-1 transition">
            <i class="fa-solid fa-plus text-[10px]"></i>
            <span>Tambah</span>
          </button>
        ` : ''}
      </div>
      <div class="space-y-2.5">
        ${machines.map(m => {
          const isAvail = m.status === 'available';
          const isInUse = m.status === 'in_use';
          const isMaint = m.status === 'maintenance';
          const badge = isAvail ? 'bg-emerald-100 text-emerald-800' : isInUse ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-800';
          const statusText = isAvail ? 'Tersedia' : isInUse ? 'Sedang Dipakai' : 'Perbaikan / Rusak';
          // Machine Usage Hours & Standard Maintenance Calculation
          const totalHours = parseFloat(m.total_hours_used || 0);
          const totalMinutes = Math.round(totalHours * 60);
          const stdHours = parseFloat(m.standard_maintenance_hours || 500);
          const stdMinutes = Math.round(stdHours * 60);
          const pct = Math.min(100, Math.round((totalHours / (stdHours || 1)) * 100));
          const isNearOrOver80 = pct >= 80;
          const progressColor = pct >= 80 ? 'bg-rose-500' : pct >= 60 ? 'bg-amber-500' : 'bg-emerald-500';
          return `
            <div class="bg-white p-3.5 rounded-2xl border border-slate-100 shadow-xs space-y-2.5">
              <div class="flex items-center justify-between">
                <div class="flex items-center space-x-3">
                  <div class="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-600 text-base flex-shrink-0">
                    <i class="fa-solid ${m.machine_type === 'washer' ? 'fa-soap' : m.machine_type === 'dryer' ? 'fa-wind' : 'fa-shirt'}"></i>
                  </div>
                  <div>
                    <div class="flex items-center space-x-1.5">
                      <span class="text-xs font-bold font-mono text-slate-900">${m.machine_code}</span>
                      <span class="text-[9px] px-1.5 py-0.5 rounded-full font-bold uppercase ${badge}">${statusText}</span>
                    </div>
                    <h4 class="text-xs font-bold text-slate-800 mt-0.5">${m.name}</h4>
                    <div class="text-[10px] text-slate-400">Kapasitas: ${m.capacity_kg} Kg · ${m.machine_type === 'washer' ? 'Mesin Cuci' : m.machine_type === 'dryer' ? 'Pengering' : 'Cuci & Kering'}</div>
                  </div>
                </div>
                <!-- Action buttons -->
                <div class="flex items-center space-x-1.5">
                  ${isMaint ? `
                    ${isOwner ? `
                      <button onclick="completeMachineMaintenance(${m.id})" class="px-2.5 py-1 text-[11px] text-emerald-700 font-bold bg-emerald-50 hover:bg-emerald-100 rounded-lg transition flex items-center space-x-1 border border-emerald-200" title="Selesaikan Servis & Buat Tersedia">
                        <i class="fa-solid fa-check text-[10px]"></i>
                        <span>Selesai Servis</span>
                      </button>
                    ` : `
                      <span class="text-[10px] text-rose-700 font-semibold bg-rose-50 px-2 py-1 rounded-lg border border-rose-200">
                        <i class="fa-solid fa-screwdriver-wrench mr-1"></i>Perbaikan
                      </span>
                    `}
                  ` : `
                    <button onclick="openScheduleMaintenanceModal(${m.id})" class="px-2.5 py-1 text-[11px] text-rose-700 font-bold bg-rose-50 hover:bg-rose-100 rounded-lg transition flex items-center space-x-1 border border-rose-200" title="${isOwner ? 'Jadwalkan Maintenance / Servis' : 'Laporkan Kerusakan Mesin'}">
                      <i class="fa-solid fa-wrench text-[10px]"></i>
                      <span>${isOwner ? 'Servis' : 'Laporkan Rusak'}</span>
                    </button>
                  `}
                  ${isOwner ? `
                    <button onclick="openEditMachineModal(${m.id})" class="p-1.5 text-slate-500 hover:text-brand-600 bg-slate-100 hover:bg-brand-50 rounded-lg transition" title="Ubah Data Mesin">
                      <i class="fa-solid fa-pen-to-square text-xs"></i>
                    </button>
                    <button onclick="deleteMachine(${m.id}, '${m.name}')" class="p-1.5 text-rose-500 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg transition" title="Hapus Mesin">
                      <i class="fa-solid fa-trash-can text-xs"></i>
                    </button>
                  ` : `
                    <button onclick="openQuickMachineControlModal(${m.id})" class="p-1.5 text-slate-500 hover:text-brand-600 bg-slate-100 hover:bg-brand-50 rounded-lg transition" title="Ubah Status Mesin">
                      <i class="fa-solid fa-sliders text-xs"></i>
                    </button>
                  `}
                </div>
              </div>
              <!-- Meteran Pemakaian Mesin & Waktu Standar Maintenance -->
              <div class="bg-slate-50 border border-slate-200/80 rounded-xl p-2.5 space-y-1.5">
                <div class="flex items-center justify-between text-[11px]">
                  <span class="font-bold text-slate-700 flex items-center space-x-1">
                    <i class="fa-solid fa-gauge-high text-brand-600"></i>
                    <span>Waktu Operasional Mesin</span>
                  </span>
                  <span class="font-black ${pct >= 80 ? 'text-rose-600 animate-pulse' : pct >= 60 ? 'text-amber-600' : 'text-emerald-600'}">
                    ${pct}% (${totalHours.toFixed(1)} Jam / ${stdHours} Jam)
                  </span>
                </div>
                <!-- Progress Bar -->
                <div class="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                  <div class="${progressColor} h-2 rounded-full transition-all duration-500" style="width: ${pct}%"></div>
                </div>
                <div class="flex items-center justify-between text-[10px] text-slate-500 pt-0.5">
                  <span>Dipakai: <b>${totalHours.toFixed(1)} Jam</b> (${totalMinutes.toLocaleString('id-ID')} mnt)</span>
                  <span>Standar Ideal: <b>${stdHours} Jam</b> (${stdMinutes.toLocaleString('id-ID')} mnt)</span>
                </div>
                ${isNearOrOver80 ? `
                  <div class="mt-1 bg-rose-100 border border-rose-300 text-rose-900 rounded-lg p-2 text-[10px] flex items-start space-x-1.5 font-medium animate-pulse">
                    <i class="fa-solid fa-triangle-exclamation text-rose-600 mt-0.5 text-xs"></i>
                    <div>
                      <b>Peringatan 80% Standar Maintenance:</b> Mesin telah beroperasi ${pct}% dari standar (${stdHours} jam). Jadwal perbaikan otomatis dihitung 1 hari ke depan.
                    </div>
                  </div>
                ` : ''}
              </div>
              ${m.maintenance_scheduled_at ? `
                <div class="text-[10px] bg-rose-50 border border-rose-200 text-rose-800 p-2 rounded-xl flex items-center justify-between">
                  <div class="flex items-center space-x-1.5">
                    <i class="fa-solid fa-wrench text-rose-600"></i>
                    <span>Servis: <b>${formatWIB(m.maintenance_scheduled_at)}</b> (${m.maintenance_notes || 'Rutin'})</span>
                  </div>
                  ${isOwner ? `<button onclick="completeMachineMaintenance(${m.id})" class="px-2 py-0.5 bg-white border border-rose-300 rounded text-rose-700 font-bold hover:bg-rose-50">Selesai Servis</button>` : ''}
                </div>
              ` : ''}
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}
// ============================================================================
// 12. SERVICE MANAGEMENT (OWNER)
// ============================================================================
function renderServiceManagementScreen(services) {
  return `
    <div class="space-y-4">
      <div class="flex items-center justify-between">
        <div class="flex items-center space-x-2.5">
          <button onclick="historyBack()" class="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-600 text-xs hover:bg-slate-100 transition shadow-xs">
            <i class="fa-solid fa-arrow-left"></i>
          </button>
          <div>
            <h2 class="text-base font-bold text-slate-900">Manajemen Layanan</h2>
            <p class="text-xs text-slate-500">Katalog paket cuci, kebijakan proses & estimasi/kg</p>
          </div>
        </div>
        <button onclick="openAddServiceModal()" class="bg-brand-600 hover:bg-brand-700 text-white px-3 py-1.5 rounded-xl text-xs font-bold shadow-md shadow-brand-500/30 flex items-center space-x-1 transition">
          <i class="fa-solid fa-plus text-[10px]"></i>
          <span>Tambah</span>
        </button>
      </div>
      <div class="space-y-2.5">
        ${services.map(s => {
          const procs = (s.processes || 'cuci,kering,setrika,lipat').split(',').map(p => p.trim());
          const hasCuci = procs.includes('cuci');
          const hasKering = procs.includes('kering');
          const hasSetrika = procs.includes('setrika');
          const hasLipat = procs.includes('lipat');
          return `
            <div class="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs space-y-2.5">
              <div class="flex items-start justify-between">
                <div class="flex-1 pr-3">
                  <div class="flex items-center space-x-2">
                    <span class="text-[10px] font-bold font-mono bg-slate-100 px-1.5 py-0.5 rounded text-slate-700">${s.service_code}</span>
                    <span class="text-xs font-bold text-slate-900">${s.name}</span>
                  </div>
                  <p class="text-[10px] text-slate-500 mt-1 leading-tight">${s.description || 'Layanan laundry higienis & wangi'}</p>
                </div>
                <div class="flex items-center space-x-2.5">
                  <div class="text-right">
                    <div class="text-xs font-extrabold text-slate-900">${formatRupiah(s.price)}</div>
                    <div class="text-[9px] text-slate-400 font-medium">${s.price_unit === 'per_kg' ? 'per kilogram' : 'per load / siklus'}</div>
                  </div>
                  <button onclick="openEditServiceModal(${s.id})" class="p-1.5 text-slate-500 hover:text-brand-600 bg-slate-100 hover:bg-brand-50 rounded-lg transition" title="Ubah Kebijakan Layanan">
                    <i class="fa-solid fa-pen-to-square text-xs"></i>
                  </button>
                  <button onclick="deleteService(${s.id}, '${s.name}')" class="p-1.5 text-rose-500 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg transition" title="Hapus Layanan">
                    <i class="fa-solid fa-trash-can text-xs"></i>
                  </button>
                </div>
              </div>
              <!-- Process Policy Badges & Custom Tracking Pipeline -->
              <div class="pt-2 border-t border-slate-100 space-y-1.5">
                <div class="flex items-center justify-between flex-wrap gap-1">
                  <div class="flex items-center space-x-1 flex-wrap gap-y-1">
                    ${hasCuci ? `<span class="px-1.5 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded text-[9px] font-bold">🫧 Cuci: ${s.process_time_cuci ?? 45}m</span>` : ''}
                    ${hasKering ? `<span class="px-1.5 py-0.5 bg-orange-50 text-orange-700 border border-orange-200 rounded text-[9px] font-bold">💨 Kering: ${s.process_time_kering ?? 45}m</span>` : ''}
                    ${hasSetrika ? `<span class="px-1.5 py-0.5 bg-purple-50 text-purple-700 border border-purple-200 rounded text-[9px] font-bold">👔 Setrika: ${s.process_time_setrika_per_kg ?? 15}m/kg</span>` : ''}
                    ${hasLipat ? `<span class="px-1.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded text-[9px] font-bold">📦 Lipat: ${s.process_time_lipat_per_kg ?? 5}m/kg</span>` : ''}
                  </div>
                  <div class="text-[10px] text-brand-700 font-bold">
                    <i class="fa-regular fa-clock"></i> Standar: ${formatDurationFriendly(s.duration_minutes)}
                  </div>
                </div>
                <div class="bg-slate-50/80 p-1.5 rounded-xl border border-slate-100 flex items-center flex-wrap gap-1">
                  <span class="text-[9px] font-bold text-slate-400 mr-1 flex items-center space-x-1">
                    <i class="fa-solid fa-route text-brand-500"></i>
                    <span>Alur:</span>
                  </span>
                  ${getServiceSteps(s).map((st, i, arr) => `
                    <span class="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700 text-[9px] font-bold">
                      <i class="fa-solid ${st.icon} text-[8px] text-brand-600"></i>
                      <span>${st.label}</span>
                    </span>
                    ${i < arr.length - 1 ? '<i class="fa-solid fa-chevron-right text-[7px] text-slate-300"></i>' : ''}
                  `).join('')}
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}
// ============================================================================
// 13. STAFF MANAGEMENT (OWNER)
// ============================================================================
function renderStaffManagementScreen(staffList) {
  return `
    <div class="space-y-4">
      <div class="flex items-center justify-between">
        <div class="flex items-center space-x-2.5">
          <button onclick="historyBack()" class="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-600 text-xs hover:bg-slate-100 transition shadow-xs">
            <i class="fa-solid fa-arrow-left"></i>
          </button>
          <div>
            <h2 class="text-base font-bold text-slate-900">Manajemen Staf</h2>
            <p class="text-xs text-slate-500">Kelola akun kasir & operator laundry</p>
          </div>
        </div>
        <button onclick="openAddStaffModal()" class="bg-brand-600 text-white px-3 py-1.5 rounded-xl text-xs font-bold shadow-md shadow-brand-500/30 flex items-center space-x-1">
          <i class="fa-solid fa-user-plus text-[10px]"></i>
          <span>Tambah</span>
        </button>
      </div>
      <div class="space-y-2.5">
        ${staffList.map(st => `
          <div class="bg-white p-3.5 rounded-2xl border border-slate-100 shadow-xs flex items-center justify-between">
            <div class="flex items-center space-x-3">
              <div class="w-9 h-9 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-xs font-bold">
                ${st.name.charAt(0)}
              </div>
              <div>
                <h4 class="text-xs font-bold text-slate-900">${st.name}</h4>
                <div class="text-[10px] text-slate-400">${st.phone} ${st.email ? '· ' + st.email : ''}</div>
                <div class="text-[9px] ${st.is_active ? 'text-emerald-600' : 'text-slate-400'} font-semibold mt-0.5 flex items-center space-x-1">
                  <span class="w-1.5 h-1.5 rounded-full ${st.is_active ? 'bg-emerald-500' : 'bg-slate-300'}"></span>
                  <span>${st.is_active ? 'Akun Aktif' : 'Dinonaktifkan'}</span>
                </div>
              </div>
            </div>
            <div class="flex items-center space-x-1.5">
              <button onclick="toggleStaffActive(${st.id}, ${st.is_active ? 'false' : 'true'})" class="text-[10px] font-bold px-2.5 py-1 rounded-lg border transition ${st.is_active ? 'border-amber-200 text-amber-700 bg-amber-50' : 'border-emerald-200 text-emerald-700 bg-emerald-50'}">
                ${st.is_active ? 'Nonaktifkan' : 'Aktifkan'}
              </button>
              <button onclick="deleteStaffAccount(${st.id}, '${st.name}')" class="p-1.5 text-rose-600 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 rounded-lg transition" title="Hapus Akun Staf">
                <i class="fa-solid fa-trash-can text-xs"></i>
              </button>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}
// ============================================================================
// 14. CUSTOMER MANAGEMENT (OWNER & STAFF)
// ============================================================================
function renderCustomerManagementScreen(customers) {
  return `
    <div class="space-y-4">
      <div class="flex items-center justify-between">
        <div class="flex items-center space-x-2.5">
          <button onclick="historyBack()" class="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-600 text-xs hover:bg-slate-100 transition shadow-xs">
            <i class="fa-solid fa-arrow-left"></i>
          </button>
          <div>
            <h2 class="text-base font-bold text-slate-900">Daftar Pelanggan</h2>
            <p class="text-xs text-slate-500">Database pelanggan Prestige Laundry</p>
          </div>
        </div>
        <button onclick="openAddCustomerModal()" class="bg-brand-600 text-white px-3 py-1.5 rounded-xl text-xs font-bold shadow-md shadow-brand-500/30 flex items-center space-x-1">
          <i class="fa-solid fa-plus text-[10px]"></i>
          <span>Tambah</span>
        </button>
      </div>
      <!-- Search Box -->
      <div class="relative">
        <span class="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400 text-xs">
          <i class="fa-solid fa-magnifying-glass"></i>
        </span>
        <input type="text" id="customer-search-input" oninput="searchCustomers(this.value)" placeholder="Cari nama atau no. HP..."
          class="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl bg-white focus:ring-2 focus:ring-brand-500 outline-none">
      </div>
      <div id="customer-list-container" class="space-y-2.5">
        ${customers.map(c => `
          <div class="bg-white p-3.5 rounded-2xl border border-slate-100 shadow-xs flex items-center justify-between">
            <div class="flex items-center space-x-3">
              <div class="w-9 h-9 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center text-xs font-bold">
                ${c.name.charAt(0)}
              </div>
              <div>
                <h4 class="text-xs font-bold text-slate-900">${c.name}</h4>
                <div class="text-[10px] text-slate-400 font-mono">${c.phone}</div>
                <div class="text-[9px] text-slate-400">${c.email || 'Tanpa email'}</div>
              </div>
            </div>
            <div class="flex items-center space-x-1.5">
              ${c.phone ? `
                <a href="https://wa.me/${c.phone.replace(/^0/, '62')}" target="_blank" class="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg transition" title="WhatsApp Pelanggan">
                  <i class="fa-brands fa-whatsapp text-sm"></i>
                </a>
              ` : ''}
              <button onclick="startOrderForCustomer(${c.id})" class="px-2.5 py-1 bg-brand-50 hover:bg-brand-100 text-brand-700 text-[10px] font-bold rounded-lg transition flex items-center space-x-1" title="Buat Order">
                <i class="fa-solid fa-plus text-[8px]"></i>
                <span>Order</span>
              </button>
              <button onclick="deleteCustomerAccount(${c.id}, '${c.name}')" class="p-1.5 text-slate-400 hover:text-rose-600 bg-slate-50 hover:bg-rose-50 rounded-lg transition" title="Hapus Pelanggan">
                <i class="fa-solid fa-trash-can text-xs"></i>
              </button>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}
// ============================================================================
// 15. GOOGLE DRIVE & SPREADSHEET INTEGRATION SCREEN (OWNER ONLY)
// ============================================================================
function renderGoogleIntegrationScreen(settings, txCount, periods) {
  const isConnected = settings && settings.webhook_url && settings.last_sync_status === 'Terhubung';
  const hasWebhook = settings && settings.webhook_url && settings.webhook_url.trim().length > 0;
  const currentHost = window.location.origin;
  const importFormula = `=IMPORTDATA("${currentHost}/api/export/transactions.csv")`;
  const activePeriod = periods && periods.find(p => p.is_active === 1);
  const archivePeriods = periods ? periods.filter(p => p.is_active !== 1) : [];
  const periodConnected = activePeriod && activePeriod.webhook_url && activePeriod.last_sync_status === 'Terhubung';
  const periodHasWebhook = activePeriod && activePeriod.webhook_url && activePeriod.webhook_url.trim().length > 0;
  const todayStr = new Date().toISOString().split('T')[0];
  return `
    <div class="space-y-4 pb-8">
      <!-- Top Navigation & Lock Badge -->
      <div class="flex items-center justify-between">
        <button onclick="historyBack()" class="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-600 text-xs">
          <i class="fa-solid fa-arrow-left"></i>
        </button>
        <div class="text-center">
          <h2 class="text-sm font-bold text-slate-900">Integrasi Google Drive & Sheet</h2>
          <span class="text-[10px] text-emerald-600 font-bold"><i class="fa-solid fa-lock text-[8px]"></i> Khusus Akses Owner</span>
        </div>
        <div class="w-8"></div>
      </div>
      <!-- ACTIVE PERIOD CARD -->
      ${activePeriod ? `
      <div class="bg-white rounded-2xl p-4 border-2 ${periodConnected ? 'border-emerald-400' : 'border-amber-300'} shadow-sm">
        <div class="flex items-start justify-between mb-2">
          <div class="flex items-center space-x-2">
            <div class="w-9 h-9 rounded-xl ${periodConnected ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'} flex items-center justify-center text-sm">
              <i class="fa-brands fa-google-drive"></i>
            </div>
            <div>
              <div class="flex items-center space-x-1.5">
                <h3 class="text-xs font-bold text-slate-900">${activePeriod.period_name}</h3>
                <span class="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-brand-100 text-brand-700">â— Aktif</span>
              </div>
              <p class="text-[10px] text-slate-400">${activePeriod.owner_email} Â· Mulai: ${activePeriod.date_from}</p>
            </div>
          </div>
          <span class="text-[9px] font-bold px-2 py-1 rounded-lg ${periodConnected ? 'bg-emerald-50 text-emerald-700' : periodHasWebhook ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-500'}">
            ${periodConnected ? 'âœ“ Terhubung' : periodHasWebhook ? 'â³ Belum diuji' : 'Belum dikonfigurasi'}
          </span>
        </div>
        <div class="text-[10px] text-slate-500 space-y-0.5 pt-2 border-t border-slate-100">
          <div class="flex justify-between"><span>Spreadsheet:</span><span class="font-semibold text-slate-700 truncate max-w-[55%]">${activePeriod.spreadsheet_name}</span></div>
          <div class="flex justify-between"><span>Terakhir sync:</span><span class="font-semibold">${formatWIB(activePeriod.last_synced_at) || 'Belum pernah'}</span></div>
          <div class="flex justify-between"><span>Status:</span><span class="font-semibold ${periodConnected ? 'text-emerald-600' : 'text-amber-600'}">${activePeriod.last_sync_message || '-'}</span></div>
        </div>
        <div class="grid grid-cols-2 gap-2 mt-3">
          <button onclick="testGoogleWebhookConnection()" class="py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5">
            <i class="fa-solid fa-bolt text-amber-500 text-[10px]"></i><span>Uji Koneksi</span>
          </button>
          <button onclick="syncActivePeriod(${activePeriod.id})" class="py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow flex items-center justify-center space-x-1.5">
            <i class="fa-solid fa-rotate text-[10px]"></i><span>Sinkronkan Periode Ini</span>
          </button>
        </div>
        ${activePeriod.spreadsheet_url ? `
        <a href="${activePeriod.spreadsheet_url}" target="_blank" class="mt-2 flex items-center justify-center space-x-1.5 py-1.5 text-[11px] text-brand-600 font-semibold border border-brand-200 rounded-xl hover:bg-brand-50">
          <i class="fa-solid fa-arrow-up-right-from-square text-[10px]"></i><span>Buka Spreadsheet</span>
        </a>` : ''}
      </div>
      ` : `
      <!-- No period yet â€” show classic settings first -->
      <div class="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-center space-y-2">
        <i class="fa-solid fa-calendar-plus text-amber-500 text-2xl"></i>
        <p class="text-xs font-bold text-amber-800">Belum Ada Periode Aktif</p>
        <p class="text-[11px] text-amber-700">Buat periode pertama untuk mulai mengelola sinkronisasi Google Sheets per rentang waktu.</p>
      </div>
      `}
      <!-- NEW PERIOD BUTTON -->
      <button onclick="showNewPeriodModal()" class="w-full py-3 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-2xl shadow-md flex items-center justify-center space-x-2 text-sm">
        <i class="fa-solid fa-circle-plus"></i>
        <span>Mulai Periode Google Sheet Baru</span>
      </button>
      <!-- CLASSIC SETTINGS (Fallback / Legacy) -->
      <div class="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs">
        <div class="flex items-center justify-between mb-3">
          <h4 class="text-xs font-bold text-slate-800 flex items-center space-x-1.5">
            <i class="fa-solid fa-sliders text-brand-600"></i>
            <span>Pengaturan Default (Tanpa Periode)</span>
          </h4>
          <span class="text-[9px] text-slate-400 bg-slate-100 px-2 py-0.5 rounded-lg">Fallback</span>
        </div>
        <div class="text-[10px] text-slate-500 mb-3 flex items-center space-x-1.5 bg-slate-50 p-2.5 rounded-xl">
          <i class="fa-solid fa-circle-info text-brand-400"></i>
          <span>Pengaturan ini digunakan jika belum ada periode aktif. Disarankan pakai <b>Periode</b> untuk fleksibilitas per bulan/kuartal.</span>
        </div>
        <div class="flex items-start justify-between mb-3">
          <div class="flex items-center space-x-2">
            <div class="w-8 h-8 rounded-xl ${isConnected ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'} flex items-center justify-center text-xs">
              <i class="fa-brands fa-google-drive"></i>
            </div>
            <div>
              <span class="text-[9px] font-bold px-1.5 py-0.5 rounded-full ${isConnected ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">
                ${isConnected ? 'â— Terhubung' : hasWebhook ? 'â—‹ Belum Diuji' : 'Belum Dikonfigurasi'}
              </span>
              <p class="text-[10px] text-slate-400 mt-0.5">${settings.last_sync_message || '-'}</p>
            </div>
          </div>
        </div>
        <form id="google-settings-form" onsubmit="handleSaveGoogleSettings(event)" class="space-y-3 text-xs">
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Email Akun Google Drive</label>
            <input type="email" id="g-owner-email" value="${settings.owner_email || ''}" required placeholder="pemilik.laundry@gmail.com"
              class="w-full p-2 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500">
          </div>
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Nama Spreadsheet</label>
            <input type="text" id="g-sheet-name" value="${settings.spreadsheet_name || 'Prestige Laundry - Rekap Operasional'}" required
              class="w-full p-2 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500">
          </div>
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Webhook URL Google Apps Script</label>
            <input type="url" id="g-webhook-url" value="${settings.webhook_url || ''}" placeholder="https://script.google.com/macros/s/.../exec"
              class="w-full p-2 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500 font-mono text-[11px]">
          </div>
          <div class="pt-1 space-y-2">
            <label class="flex items-center space-x-2 cursor-pointer">
              <input type="checkbox" id="g-auto-sync" ${settings.auto_sync_enabled ? 'checked' : ''} class="w-4 h-4 text-emerald-600 rounded">
              <span class="text-[11px] text-slate-700">Otomatis kirim transaksi baru ke Spreadsheet</span>
            </label>
            <label class="flex items-center space-x-2 cursor-pointer">
              <input type="checkbox" id="g-status-sync" ${settings.sync_on_status_change ? 'checked' : ''} class="w-4 h-4 text-emerald-600 rounded">
              <span class="text-[11px] text-slate-700">Otomatis update status cucian ke Spreadsheet</span>
            </label>
          </div>
          <button type="submit" class="w-full py-2.5 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-xl shadow-md">
            Simpan Konfigurasi Default
          </button>
        </form>
      </div>
      <!-- PERIOD ARCHIVE -->
      ${archivePeriods.length > 0 ? `
      <div class="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs">
        <h4 class="text-xs font-bold text-slate-800 mb-3 flex items-center space-x-1.5">
          <i class="fa-solid fa-clock-rotate-left text-purple-600"></i>
          <span>Arsip Periode Lampau</span>
          <span class="ml-auto text-[9px] bg-purple-100 text-purple-700 font-bold px-2 py-0.5 rounded-lg">${archivePeriods.length} periode</span>
        </h4>
        <div class="space-y-2.5">
          ${archivePeriods.map(p => `
          <div class="bg-slate-50 rounded-xl p-3 border border-slate-100">
            <div class="flex items-center justify-between mb-1.5">
              <div>
                <h5 class="text-xs font-bold text-slate-800">${p.period_name}</h5>
                <p class="text-[10px] text-slate-400">${p.owner_email} Â· ${p.date_from} â†’ ${p.date_to || 'sekarang'}</p>
              </div>
              <span class="text-[9px] font-bold px-1.5 py-0.5 rounded-lg ${p.last_sync_status === 'Terhubung' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-500'}">
                ${p.last_sync_status || 'Belum sync'}
              </span>
            </div>
            <div class="flex space-x-2 mt-2">
              <button onclick="syncActivePeriod(${p.id})" class="flex-1 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-lg text-[10px] font-bold">
                <i class="fa-solid fa-rotate text-[9px]"></i> Sinkronkan
              </button>
              <button onclick="reactivatePeriod(${p.id})" class="flex-1 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-[10px] font-bold">
                <i class="fa-solid fa-rotate-left text-[9px]"></i> Aktifkan Kembali
              </button>
              ${p.spreadsheet_url ? `
              <a href="${p.spreadsheet_url}" target="_blank" class="px-3 py-1.5 bg-brand-50 border border-brand-200 text-brand-700 rounded-lg text-[10px] font-bold flex items-center">
                <i class="fa-solid fa-arrow-up-right-from-square text-[9px]"></i>
              </a>` : ''}
            </div>
          </div>
          `).join('')}
        </div>
      </div>
      ` : ''}
      <!-- Step by Step Setup Guide -->
      <div class="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs">
        <div class="flex items-center justify-between mb-2">
          <h4 class="text-xs font-bold text-slate-800 flex items-center space-x-1.5">
            <i class="fa-solid fa-code text-purple-600"></i>
            <span>Kode Google Apps Script Siap Pakai</span>
          </h4>
          <button onclick="copyAppsScriptCode()" class="text-[10px] bg-purple-50 text-purple-700 font-bold px-2 py-1 rounded-lg hover:bg-purple-100 border border-purple-200 flex items-center space-x-1">
            <i class="fa-regular fa-copy"></i>
            <span id="copy-script-btn-text">Salin Kode</span>
          </button>
        </div>
        <ol class="text-[11px] text-slate-600 space-y-1 mb-3 list-decimal list-inside">
          <li>Buka <a href="https://sheets.new" target="_blank" class="text-brand-600 underline font-semibold">Google Sheets</a> baru di akun Google Drive Anda.</li>
          <li>Klik menu <b>Ekstensi</b> â†’ <b>Apps Script</b>.</li>
          <li>Hapus kode bawaan dan tempel kode berikut:</li>
        </ol>
        <div class="relative bg-slate-900 rounded-xl p-3 text-[10px] font-mono text-emerald-400 overflow-x-auto max-h-44">
          <pre id="apps-script-code">function doPost(e) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getActiveSheet();
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(["Timestamp","Kode Transaksi","Nama Pelanggan","No WhatsApp",
        "Paket Layanan","Mesin","Berat (Kg)","Total Biaya (Rp)",
        "Status Terkini","Estimasi Selesai","Kasir / Operator"]);
      sheet.getRange(1,1,1,11).setFontWeight("bold").setBackground("#0284C7").setFontColor("#FFFFFF");
    }
    var data = JSON.parse(e.postData.contents);
    if (data.event === "BULK_SYNC" && data.items) {
      data.items.forEach(function(item) {
        sheet.appendRow([item.timestamp,item.transaction_code,item.customer_name,
          item.customer_phone,item.service_name,item.machine_code,
          item.weight_kg,item.total_cost,item.status,
          item.estimated_completion_time,item.staff_name]);
      });
    } else {
      sheet.appendRow([data.timestamp||new Date(),data.transaction_code||"-",
        data.customer_name||"-",data.customer_phone||"-",data.service_name||"-",
        data.machine_code||"-",data.weight_kg||0,data.total_cost||0,
        data.status||"-",data.estimated_completion_time||"-",data.staff_name||"Kasir"]);
    }
    return ContentService.createTextOutput(JSON.stringify({status:"ok"}))
      .setMimeType(ContentService.MimeType.JSON);
  } catch(err) {
    return ContentService.createTextOutput(JSON.stringify({status:"error",message:err.toString()}))
      .setMimeType(ContentService.MimeType.JSON);
  }
}</pre>
        </div>
        <ol start="4" class="text-[11px] text-slate-600 space-y-1 mt-3 list-decimal list-inside">
          <li>Klik <b>Deploy</b> â†’ <b>New Deployment</b> â†’ Pilih <b>Web app</b>.</li>
          <li>Setel <b>Who has access</b> ke: <b>Anyone</b>.</li>
          <li>Salin <b>Web app URL</b> dan tempelkan ke Webhook URL di form Periode atau Pengaturan Default.</li>
        </ol>
      </div>
      <!-- Live Feed Formula -->
      <div class="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs">
        <h4 class="text-xs font-bold text-slate-800 mb-2 flex items-center space-x-1.5">
          <i class="fa-solid fa-table-cells text-emerald-600"></i>
          <span>Rumus =IMPORTDATA (Tanpa Script)</span>
        </h4>
        <p class="text-[11px] text-slate-500 mb-2">Tempelkan langsung pada sel <b>A1</b> di Google Spreadsheet:</p>
        <div class="bg-slate-50 border border-slate-200 rounded-xl p-2.5 flex items-center justify-between">
          <code id="import-formula-text" class="text-[10px] text-slate-800 font-mono truncate mr-2">${importFormula}</code>
          <button onclick="copyImportDataFormula()" class="px-2 py-1 bg-white border border-slate-300 rounded-lg text-[10px] font-bold text-slate-700 hover:bg-slate-100 flex-shrink-0">Salin</button>
        </div>
      </div>
      <!-- Database Backup -->
      <div class="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs">
        <h4 class="text-xs font-bold text-slate-800 mb-2 flex items-center space-x-1.5">
          <i class="fa-solid fa-cloud-arrow-down text-blue-600"></i>
          <span>Unduh Rekap & Cadangan</span>
        </h4>
        <div class="grid grid-cols-3 gap-2">
          <a href="/api/export/transactions.xlsx" download class="p-2.5 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl text-center">
            <i class="fa-solid fa-file-excel text-emerald-700 text-sm mb-1"></i>
            <div class="text-[10px] font-bold text-emerald-900">Excel (.xlsx)</div>
          </a>
          <a href="/api/export/transactions.csv" download class="p-2.5 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl text-center">
            <i class="fa-solid fa-file-csv text-sky-700 text-sm mb-1"></i>
            <div class="text-[10px] font-bold text-sky-900">CSV Feed</div>
          </a>
          <a href="/api/owner/backup/database" download class="p-2.5 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-xl text-center">
            <i class="fa-solid fa-database text-purple-700 text-sm mb-1"></i>
            <div class="text-[10px] font-bold text-purple-900">Database</div>
          </a>
        </div>
      </div>
    </div>
    <!-- NEW PERIOD MODAL -->
    <div id="new-period-modal" class="hidden fixed inset-0 bg-black/50 z-50 flex items-end justify-center p-0">
      <div class="bg-white rounded-t-3xl w-full max-w-md p-5 pb-8 space-y-4 max-h-[92vh] overflow-y-auto">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-bold text-slate-900">Buat Periode Google Sheet Baru</h3>
          <button onclick="hideNewPeriodModal()" class="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 text-xs">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>
        <p class="text-[11px] text-slate-500 bg-brand-50 rounded-xl p-3">
          Periode baru akan langsung diaktifkan. Periode lama akan ditutup secara otomatis dan tersimpan di arsip.
        </p>
        <form id="new-period-form" onsubmit="handleCreateNewPeriod(event)" class="space-y-3 text-xs">
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Nama Periode <span class="text-red-500">*</span></label>
            <input type="text" id="np-period-name" required placeholder="Rekap Oktober 2026 / Q4 2026"
              class="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500">
          </div>
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Email Akun Google Drive <span class="text-red-500">*</span></label>
            <input type="email" id="np-owner-email" required placeholder="keuangan@gmail.com"
              class="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500">
            <span class="text-[9px] text-slate-400">Bisa beda akun dengan periode lama (misal: pindah ke email keuangan).</span>
          </div>
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Nama Spreadsheet Google <span class="text-red-500">*</span></label>
            <input type="text" id="np-sheet-name" required placeholder="Prestige Laundry - Oktober 2026"
              class="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500">
          </div>
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Webhook URL Apps Script Baru <span class="text-red-500">*</span></label>
            <input type="url" id="np-webhook-url" required placeholder="https://script.google.com/macros/s/.../exec"
              class="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500 font-mono text-[11px]">
          </div>
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Link Spreadsheet (opsional)</label>
            <input type="url" id="np-spreadsheet-url" placeholder="https://docs.google.com/spreadsheets/d/..."
              class="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500 font-mono text-[11px]">
            <span class="text-[9px] text-slate-400">Untuk tombol buka spreadsheet langsung dari aplikasi.</span>
          </div>
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Tanggal Mulai Periode</label>
            <input type="date" id="np-date-from" value="${todayStr}"
              class="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500">
          </div>
          <div class="pt-1 space-y-2">
            <label class="flex items-center space-x-2 cursor-pointer">
              <input type="checkbox" id="np-auto-sync" checked class="w-4 h-4 text-emerald-600 rounded">
              <span class="text-[11px] text-slate-700">Auto-sync transaksi baru ke Spreadsheet</span>
            </label>
            <label class="flex items-center space-x-2 cursor-pointer">
              <input type="checkbox" id="np-status-sync" checked class="w-4 h-4 text-emerald-600 rounded">
              <span class="text-[11px] text-slate-700">Auto-update status cucian ke Spreadsheet</span>
            </label>
          </div>
          <button type="submit" id="np-submit-btn" class="w-full py-3 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-xl shadow-md">
            Buat & Aktifkan Periode Ini
          </button>
        </form>
      </div>
    </div>
  `;
}
// ============================================================================
// 15. MANAGEMENT HUB (PUSAT MENU KELOLA: MESIN, PELANGGAN, RAK, PERSEDIAAN)
// ============================================================================
function renderManageHubScreen(activeTab = 'shelves', { machines = [], customers = [], shelves = [], inventory = [] } = {}) {
  const tabs = [
    { key: 'shelves', label: 'Kelola Rak', icon: 'fa-boxes-stacked', count: shelves.length },
    { key: 'inventory', label: 'Persediaan', icon: 'fa-box-open', count: inventory.length },
    { key: 'machines', label: 'Status Mesin', icon: 'fa-soap', count: machines.length },
    { key: 'customers', label: 'Pelanggan', icon: 'fa-users', count: customers.length }
  ];
  let tabContentHtml = '';
  if (activeTab === 'shelves') {
    tabContentHtml = renderManageShelvesView(shelves);
  } else if (activeTab === 'inventory') {
    tabContentHtml = renderManageInventoryView(inventory);
  } else if (activeTab === 'machines') {
    tabContentHtml = renderManageMachinesView(machines);
  } else if (activeTab === 'customers') {
    tabContentHtml = renderManageCustomersView(customers);
  }
  return `
    <div class="space-y-4 pb-6">
      <!-- Top Title Bar -->
      <div class="flex items-center justify-between">
        <div class="flex items-center space-x-2.5">
          <button onclick="historyBack()" class="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-600 text-xs hover:bg-slate-100 transition shadow-xs">
            <i class="fa-solid fa-arrow-left"></i>
          </button>
          <div>
            <h2 class="text-base font-bold text-slate-900">Pusat Kelola Laundry</h2>
            <p class="text-xs text-slate-500">Status mesin, pelanggan, rak penyimpanan & stok</p>
          </div>
        </div>
      </div>
      <!-- Pill Nav Tabs -->
      <div class="grid grid-cols-4 gap-1 p-1 bg-slate-100/90 rounded-2xl">
        ${tabs.map(t => {
          const isActive = activeTab === t.key;
          return `
            <button onclick="navigateTo('manage-hub', '${t.key}')" 
              class="py-2 px-1 text-center rounded-xl transition flex flex-col items-center justify-center ${isActive ? 'bg-white text-brand-700 font-bold shadow-xs' : 'text-slate-500 hover:text-slate-800 font-medium'}">
              <i class="fa-solid ${t.icon} text-xs mb-0.5 ${isActive ? 'text-brand-600' : 'text-slate-400'}"></i>
              <span class="text-[10px] truncate max-w-full">${t.label}</span>
            </button>
          `;
        }).join('')}
      </div>
      <!-- Tab View Content -->
      <div class="tab-view-container">
        ${tabContentHtml}
      </div>
    </div>
  `;
}
// Sub-View 1: Kelola Rak
function renderManageShelvesView(shelves = []) {
  const total = shelves.length;
  const occupied = shelves.filter(s => s.is_occupied).length;
  const available = total - occupied;
  return `
    <div class="space-y-3.5">
      <!-- Summary Chips -->
      <div class="grid grid-cols-3 gap-2">
        <div class="bg-white p-2.5 rounded-2xl border border-slate-100 shadow-xs text-center">
          <div class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Total Rak</div>
          <div class="text-base font-extrabold text-slate-800 mt-0.5">${total}</div>
        </div>
        <div class="bg-emerald-50 p-2.5 rounded-2xl border border-emerald-100 shadow-xs text-center">
          <div class="text-[10px] font-bold text-emerald-700 uppercase tracking-wider">Tersedia</div>
          <div class="text-base font-extrabold text-emerald-800 mt-0.5">${available}</div>
        </div>
        <div class="bg-rose-50 p-2.5 rounded-2xl border border-rose-100 shadow-xs text-center">
          <div class="text-[10px] font-bold text-rose-700 uppercase tracking-wider">Terisi</div>
          <div class="text-base font-extrabold text-rose-800 mt-0.5">${occupied}</div>
        </div>
      </div>
      <!-- Add Button -->
      <div class="flex items-center justify-between pt-1">
        <h3 class="text-xs font-bold text-slate-800 flex items-center space-x-1.5">
          <i class="fa-solid fa-boxes-stacked text-brand-600"></i>
          <span>Daftar Rak & Lokasi Penyimpanan</span>
        </h3>
        <button onclick="openAddShelfModal()" class="px-3 py-1.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs font-bold shadow-sm shadow-brand-500/20 transition flex items-center space-x-1">
          <i class="fa-solid fa-plus text-[10px]"></i>
          <span>Tambah Rak</span>
        </button>
      </div>
      <!-- Shelf Cards List -->
      <div class="space-y-2.5">
        ${shelves.length > 0 ? shelves.map(s => {
          const typeMap = {
            shelf: { label: 'Rak Susun', icon: 'fa-box-archive' },
            hanger: { label: 'Gantungan', icon: 'fa-shirt' },
            box: { label: 'Box / Container', icon: 'fa-box' }
          };
          const tInfo = typeMap[s.shelf_type] || typeMap.shelf;
          const isOcc = s.is_occupied;
          return `
            <div class="bg-white p-3.5 rounded-2xl border ${isOcc ? 'border-amber-200/80 bg-amber-50/20' : 'border-slate-100'} shadow-xs space-y-2">
              <div class="flex items-start justify-between">
                <div class="flex items-center space-x-2.5">
                  <div class="w-10 h-10 rounded-2xl ${isOcc ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'} flex items-center justify-center font-bold text-sm shadow-2xs">
                    <i class="fa-solid ${tInfo.icon}"></i>
                  </div>
                  <div>
                    <div class="flex items-center space-x-1.5">
                      <span class="text-xs font-extrabold font-mono text-slate-900 bg-slate-100 px-1.5 py-0.5 rounded">${s.shelf_code}</span>
                      <span class="text-xs font-bold text-slate-800">${s.name}</span>
                    </div>
                    <div class="text-[10px] text-slate-400 mt-0.5 flex items-center space-x-2">
                      <span>Tipe: <b>${tInfo.label}</b></span>
                      <span>•</span>
                      <span>Kapasitas: ${s.capacity || 1} keranjang</span>
                    </div>
                  </div>
                </div>
                <div class="flex items-center space-x-1">
                  <button onclick="openEditShelfModal(${s.id})" class="p-1.5 text-slate-500 hover:text-brand-600 bg-slate-100 hover:bg-brand-50 rounded-lg transition" title="Ubah Rak">
                    <i class="fa-solid fa-pen-to-square text-xs"></i>
                  </button>
                  <button onclick="deleteShelf(${s.id}, '${s.shelf_code}')" class="p-1.5 text-rose-500 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg transition" title="Hapus Rak">
                    <i class="fa-solid fa-trash-can text-xs"></i>
                  </button>
                </div>
              </div>
              <!-- Occupancy Status Banner -->
              <div class="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                ${isOcc ? `
                  <div class="flex items-center space-x-1.5 text-amber-900 font-bold">
                    <span class="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
                    <span>Terisi: <b class="font-mono text-brand-700">${s.active_transaction_code || '-'}</b> (${s.active_customer_name || '-'})</span>
                  </div>
                  <span class="px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-amber-100 text-amber-800 border border-amber-300">TERISI</span>
                ` : `
                  <div class="flex items-center space-x-1.5 text-emerald-700 font-bold">
                    <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
                    <span>Kosong & Siap Dipakai</span>
                  </div>
                  <span class="px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300">TERSEDIA</span>
                `}
              </div>
            </div>
          `;
        }).join('') : `
          <div class="bg-white rounded-2xl p-6 text-center border border-slate-100 shadow-xs">
            <i class="fa-solid fa-boxes-stacked text-2xl text-slate-300 mb-2"></i>
            <p class="text-xs font-bold text-slate-700">Belum Ada Rak Penyimpanan</p>
            <p class="text-[10px] text-slate-400 mt-0.5">Klik tombol Tambah Rak di atas untuk mendaftarkan rak kasir baru.</p>
          </div>
        `}
      </div>
    </div>
  `;
}
// Kalkulasi Metrik Inventaris (Safety Stock, EOQ, ROP) dalam SATUAN PCS
function calcInventoryMetrics(item) {
  const isDetergent = (item.item_code === 'INV-DET' || (item.notes && item.notes.includes('pcs')) || item.name.toLowerCase().includes('sabun') || item.name.toLowerCase().includes('deterjen'));
  const mlPerPcs = 30;
  let currentPcs, minAlertPcs, deductPcs;
  if (isDetergent) {
    currentPcs = Math.floor((item.current_stock || 0) / mlPerPcs);
    minAlertPcs = Math.ceil((item.min_stock_alert || 0) / mlPerPcs);
    deductPcs = 2; // Setiap proses cuci perlu 2 pcs (= 60 ml)
  } else {
    currentPcs = Math.floor(item.current_stock || 0);
    minAlertPcs = Math.ceil(item.min_stock_alert || 0);
    deductPcs = Math.max(1, Math.round(item.deduct_amount || 1));
  }
  // Parameter perhitungan standar dalam SATUAN PCS:
  // D = rata-rata konsumsi harian (pcs/hari) berdasarkan 10 order/hari
  const D = Math.max(1, Math.round(10 * deductPcs)); 
  const L = 2;     // Lead time pemesanan kembali (2 hari)
  const S = 10000; // Biaya pemesanan (Rp 10.000 per order)
  const H = 1000;  // Biaya simpan per pcs per tahun (Rp 1.000)
  // Safety Stock (SS) = Z (1.65 utk 95%) * sigmaD * sqrt(L), di mana sigmaD = 20% D
  const sigmaD = Math.max(1, D * 0.20);
  const SS = Math.ceil(1.65 * sigmaD * Math.sqrt(L));
  // Annual Demand (pcs/tahun)
  const annualD = D * 365;
  // EOQ (Economic Order Quantity) = sqrt(2 * D_tahunan * S / H) (satuan pcs)
  const EOQ = Math.ceil(Math.sqrt((2 * annualD * S) / H));
  // ROP (Reorder Point) = (D * L) + SS (satuan pcs)
  const ROP = Math.ceil((D * L) + SS);
  return { isDetergent, mlPerPcs, currentPcs, minAlertPcs, deductPcs, D, SS, EOQ, ROP };
}
// Sub-View 2: Kelola Persediaan (Stok Bahan Laundry)
function renderManageInventoryView(inventory = []) {
  const total = inventory.length;
  const safeCount = inventory.filter(i => i.status === 'safe').length;
  const warningCount = inventory.filter(i => i.status === 'warning').length;
  const emptyCount = inventory.filter(i => i.status === 'empty').length;
  const categoryIconMap = {
    chemical: { icon: 'fa-flask-vial', label: 'Bahan Kimia / Deterjen', color: 'bg-blue-100 text-blue-700' },
    packaging: { icon: 'fa-box', label: 'Kemasan & Plastik', color: 'bg-emerald-100 text-emerald-700' },
    stationery: { icon: 'fa-receipt', label: 'Kertas & Struk POS', color: 'bg-amber-100 text-amber-700' },
    energy: { icon: 'fa-fire-flame-curved', label: 'Energi & Gas Dryer', color: 'bg-rose-100 text-rose-700' }
  };
  return `
    <div class="space-y-3.5">
      <!-- Summary Status -->
      <div class="grid grid-cols-4 gap-1.5">
        <div class="bg-white p-2 rounded-2xl border border-slate-100 shadow-xs text-center">
          <div class="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Total</div>
          <div class="text-sm font-extrabold text-slate-800 mt-0.5">${total}</div>
        </div>
        <div class="bg-emerald-50 p-2 rounded-2xl border border-emerald-100 shadow-xs text-center">
          <div class="text-[9px] font-bold text-emerald-700 uppercase tracking-wider">Aman</div>
          <div class="text-sm font-extrabold text-emerald-800 mt-0.5">${safeCount}</div>
        </div>
        <div class="bg-amber-50 p-2 rounded-2xl border border-amber-100 shadow-xs text-center">
          <div class="text-[9px] font-bold text-amber-700 uppercase tracking-wider">Menipis</div>
          <div class="text-sm font-extrabold text-amber-800 mt-0.5">${warningCount}</div>
        </div>
        <div class="bg-rose-50 p-2 rounded-2xl border border-rose-100 shadow-xs text-center">
          <div class="text-[9px] font-bold text-rose-700 uppercase tracking-wider">Habis</div>
          <div class="text-sm font-extrabold text-rose-800 mt-0.5">${emptyCount}</div>
        </div>
      </div>
      <!-- Action Header -->
      <div class="flex items-center justify-between pt-1">
        <div>
          <h3 class="text-xs font-bold text-slate-800 flex items-center space-x-1.5">
            <i class="fa-solid fa-box-open text-brand-600"></i>
            <span>Stok Bahan & Kebijakan Pemakaian</span>
          </h3>
          <p class="text-[10px] text-slate-400">Otomatis berkurang saat pesanan terbuat / diproses</p>
        </div>
        <button onclick="openAddInventoryItemModal()" class="px-2.5 py-1.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs font-bold shadow-sm shadow-brand-500/20 transition flex items-center space-x-1">
          <i class="fa-solid fa-plus text-[10px]"></i>
          <span>Tambah Item</span>
        </button>
      </div>
      <!-- Inventory Cards -->
      <div class="space-y-3">
        ${inventory.map(item => {
          const m = calcInventoryMetrics(item);
          const catInfo = categoryIconMap[item.category] || { icon: 'fa-cube', label: item.category, color: 'bg-slate-100 text-slate-700' };
          const isSafe = item.status === 'safe';
          const isWarning = item.status === 'warning';
          const isEmpty = item.status === 'empty';
          const badgeClass = isSafe 
            ? 'bg-emerald-100 text-emerald-800 border-emerald-300' 
            : isWarning 
            ? 'bg-amber-100 text-amber-800 border-amber-300 animate-pulse' 
            : 'bg-rose-100 text-rose-800 border-rose-300 font-extrabold animate-bounce';
          const badgeLabel = isSafe ? '✓ Aman' : isWarning ? '⚠️ Menipis' : '✕ HABIS';
          const triggerLabelMap = {
            wash: 'Saat Cuci (Pencucian)',
            dry: 'Saat Kering (Dryer)',
            complete: 'Saat Lipat & Finishing',
            order_create: 'Saat Pesanan Dibuat'
          };
          const triggerLabel = triggerLabelMap[item.deduct_trigger] || item.deduct_trigger;
          const modeLabel = item.deduct_mode === 'per_kg' ? 'per Kg' : item.deduct_mode === 'per_order' ? 'per Pesanan' : 'per Siklus Mesin';
          return `
            <div class="bg-white p-4 rounded-2xl border ${isEmpty ? 'border-rose-300 bg-rose-50/20' : isWarning ? 'border-amber-200' : 'border-slate-100'} shadow-xs space-y-3">
              <div class="flex items-start justify-between">
                <div class="flex items-center space-x-3">
                  <div class="w-10 h-10 rounded-2xl ${catInfo.color} flex items-center justify-center font-bold text-base shadow-2xs">
                    <i class="fa-solid ${catInfo.icon}"></i>
                  </div>
                  <div>
                    <h4 class="text-xs font-extrabold text-slate-900">${item.name}</h4>
                    <span class="text-[10px] text-slate-400 font-mono">${item.item_code} • ${catInfo.label}</span>
                  </div>
                </div>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold border ${badgeClass}">
                  ${badgeLabel}
                </span>
              </div>
              <!-- Current Stock Numbers (Dinyatakan dalam bentuk ml dan pcs) -->
              <div class="grid grid-cols-2 gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-100 text-center">
                <div>
                  <div class="text-[10px] text-slate-400 font-medium">Stok Saat Ini</div>
                  <div class="text-base font-extrabold text-brand-800">
                    ${item.current_stock.toLocaleString('id-ID')} <span class="text-xs font-bold text-slate-600">${item.unit}</span>
                  </div>
                  <div class="text-[11px] font-bold text-brand-700 mt-0.5">
                    ${m.isDetergent ? `(${m.currentPcs} pcs @ 30ml)` : `(${m.currentPcs} pcs)`}
                  </div>
                </div>
                <div>
                  <div class="text-[10px] text-slate-400 font-medium">Batas Peringatan</div>
                  <div class="text-xs font-bold text-slate-700 mt-1">
                    ${item.min_stock_alert.toLocaleString('id-ID')} ${item.unit}
                  </div>
                  <div class="text-[10px] font-semibold text-slate-500 mt-0.5">
                    ${m.isDetergent ? `(${m.minAlertPcs} pcs)` : `(${m.minAlertPcs} pcs)`}
                  </div>
                </div>
              </div>
              <!-- Consumption Rule Display -->
              <div class="p-2 bg-brand-50/60 rounded-xl border border-brand-100 flex items-center justify-between text-[10px]">
                <div class="flex items-center space-x-1.5 text-slate-700">
                  <i class="fa-solid fa-bolt text-amber-500"></i>
                  <span>Pengurangan Otomatis: <b>${m.isDetergent ? `60 ml (2 pcs)` : `${item.deduct_amount} ${item.unit}`}</b> (${modeLabel})</span>
                </div>
                <span class="text-brand-700 bg-brand-100/70 px-2 py-0.5 rounded font-bold text-[9px]">${triggerLabel}</span>
              </div>
              <!-- Toggle Analisis EOQ, ROP & Safety Stock (Disembunyikan Secara Default dari UI Persediaan) -->
              <div class="pt-0.5">
                <button type="button" onclick="const p = document.getElementById('eoq-panel-${item.id}'); p.classList.toggle('hidden'); const ico = this.querySelector('.chevron-icon'); if (ico) ico.classList.toggle('rotate-180');" class="w-full py-2 px-3 bg-slate-50 hover:bg-slate-100 border border-slate-200/80 rounded-xl text-[10px] font-semibold text-slate-600 flex items-center justify-between transition">
                  <div class="flex items-center space-x-1.5 text-indigo-700 font-bold">
                    <i class="fa-solid fa-chart-pie"></i>
                    <span>Analisis EOQ, ROP & SS (Klik untuk melihat)</span>
                  </div>
                  <span class="text-[9px] text-slate-400 flex items-center space-x-1">
                    <span>Detail Metrik</span>
                    <i class="fa-solid fa-chevron-down chevron-icon transition-transform duration-200 text-[8px]"></i>
                  </span>
                </button>
                <div id="eoq-panel-${item.id}" class="hidden mt-2 bg-gradient-to-br from-indigo-50/80 via-white to-blue-50/60 border border-indigo-200/80 rounded-2xl p-3 space-y-2 shadow-2xs">
                <div class="flex items-center justify-between">
                  <div class="flex items-center space-x-1.5 text-indigo-950 font-extrabold text-xs">
                    <div class="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center text-[10px]">
                      <i class="fa-solid fa-chart-pie"></i>
                    </div>
                    <span>Kalkulasi Inventaris (Satuan pcs)</span>
                  </div>
                  <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                    ${m.isDetergent ? '1 pcs = 30 ml (2 pcs/proses)' : 'Satuan: pcs'}
                  </span>
                </div>
                <div class="grid grid-cols-3 gap-2 text-center pt-0.5">
                  <!-- Safety Stock (SS) -->
                  <div class="bg-white p-2 rounded-xl border border-slate-200/80 shadow-2xs">
                    <div class="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Safety Stock (SS)</div>
                    <div class="text-sm font-black text-amber-600 mt-0.5">${m.SS} <span class="text-[10px] font-bold text-slate-500">pcs</span></div>
                    <div class="text-[8px] text-slate-400 mt-0.5 font-medium">Cadangan aman</div>
                  </div>
                  <!-- EOQ -->
                  <div class="bg-white p-2 rounded-xl border border-slate-200/80 shadow-2xs">
                    <div class="text-[9px] font-bold text-slate-400 uppercase tracking-wider">EOQ</div>
                    <div class="text-sm font-black text-brand-600 mt-0.5">${m.EOQ} <span class="text-[10px] font-bold text-slate-500">pcs</span></div>
                    <div class="text-[8px] text-slate-400 mt-0.5 font-medium">Order paling ekonomis</div>
                  </div>
                  <!-- ROP -->
                  <div class="bg-white p-2 rounded-xl border border-slate-200/80 shadow-2xs">
                    <div class="text-[9px] font-bold text-slate-400 uppercase tracking-wider">ROP</div>
                    <div class="text-sm font-black ${m.currentPcs <= m.ROP ? 'text-rose-600 animate-pulse' : 'text-emerald-600'} mt-0.5">${m.ROP} <span class="text-[10px] font-bold text-slate-500">pcs</span></div>
                    <div class="text-[8px] text-slate-400 mt-0.5 font-medium">Titik pesan ulang</div>
                  </div>
                </div>
                <!-- Status ROP & Rekomendasi Restock -->
                ${m.currentPcs <= m.ROP ? `
                  <div class="bg-rose-50 border border-rose-200 rounded-xl p-2 text-[10px] text-rose-800 font-semibold flex items-start space-x-1.5">
                    <i class="fa-solid fa-triangle-exclamation text-rose-600 mt-0.5 text-xs"></i>
                    <div>
                      <b>Peringatan ROP:</b> Sisa stok (<b>${m.currentPcs} pcs</b>) sudah &le; titik pesan (<b>${m.ROP} pcs</b>). Segera pesan ulang sebanyak <b>${m.EOQ} pcs</b>${m.isDetergent ? ` (${(m.EOQ * 30).toLocaleString('id-ID')} ml)` : ''}.
                    </div>
                  </div>
                ` : `
                  <div class="bg-emerald-50/70 border border-emerald-200/60 rounded-xl px-2.5 py-1.5 text-[10px] text-emerald-800 font-medium flex items-center justify-between">
                    <div class="flex items-center space-x-1">
                      <i class="fa-solid fa-circle-check text-emerald-600 text-xs"></i>
                      <span>Stok aman: <b>${m.currentPcs} pcs</b> &gt; ROP <b>${m.ROP} pcs</b></span>
                    </div>
                    <span class="text-[9px] text-slate-400">Lead Time: 2 hari</span>
                  </div>
                `}
                </div>
              </div>
              <!-- Interactive Buttons: Restock, Consumption Policy, Logs -->
              <div class="grid grid-cols-3 gap-1.5 pt-1">
                <button onclick="openRestockModal(${item.id})" class="py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[10px] font-bold shadow-2xs transition flex items-center justify-center space-x-1">
                  <i class="fa-solid fa-plus text-[9px]"></i>
                  <span>Tambah Stok</span>
                </button>
                <button onclick="openDeductPolicyModal(${item.id})" class="py-2 bg-brand-50 hover:bg-brand-100 text-brand-800 border border-brand-200 rounded-xl text-[10px] font-bold transition flex items-center justify-center space-x-1">
                  <i class="fa-solid fa-sliders text-[9px]"></i>
                  <span>Atur Pemakaian</span>
                </button>
                <button onclick="openInventoryLogsModal(${item.id})" class="py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-[10px] font-bold transition flex items-center justify-center space-x-1">
                  <i class="fa-solid fa-clock-rotate-left text-[9px]"></i>
                  <span>Riwayat</span>
                </button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}
// Sub-View 3: Kelola Status Mesin (Quick View inside Manage Hub)
function renderManageMachinesView(machines = []) {
  return renderMachineManagementScreen(machines);
}
// Sub-View 4: Kelola Pelanggan (Quick View inside Manage Hub)
function renderManageCustomersView(customers = []) {
  return renderCustomerManagementScreen(customers);
}
// EOQ/SS/ROP calculation helpers for inventory items (pcs-based for ml items with 30ml/pcs)


// ============================================================================
// OWNER EXECUTIVE DATA CENTER - FORMAT TABEL (6 DOMAIN DATA TERPISAH)
// ============================================================================
function renderOwnerDataCenterScreen(activeTab = 'users', {
  users = [],
  transactions = [],
  logs = [],
  inventory = [],
  machines = [],
  maintenanceRequests = [],
  cashflow = null
} = {}) {
  const tabs = [
    { key: 'users', label: '1. Data User', icon: 'fa-users', count: users.length },
    { key: 'transactions', label: '2. Transaksi', icon: 'fa-receipt', count: transactions.length },
    { key: 'inventory-usage', label: '3. Pemakaian Stok', icon: 'fa-flask-vial', count: logs.filter(l => l.change_type === 'auto_deduct').length },
    { key: 'inventory-stock', label: '4. Stok & EOQ', icon: 'fa-cubes-stacked', count: inventory.length },
    { key: 'machines', label: '5. Rawat Mesin', icon: 'fa-screwdriver-wrench', count: machines.length },
    { key: 'finance', label: '6. Keuangan', icon: 'fa-money-bill-transfer', count: null }
  ];

  let tabTableHtml = '';

  // -------------------------------------------------------------
  // TABEL 1: DATA USER
  // -------------------------------------------------------------
  if (activeTab === 'users') {
    const totalStaff = users.filter(u => u.role === 'staff').length;
    const totalCust = users.filter(u => u.role === 'customer').length;
    const totalOwner = users.filter(u => u.role === 'owner').length;

    tabTableHtml = `
      <div class="space-y-3">
        <div class="flex items-center justify-between text-[11px] bg-purple-50/70 border border-purple-200 p-2.5 rounded-xl font-medium text-purple-900">
          <span><b>Total:</b> ${users.length} Akun Terdaftar (Owner: <b>${totalOwner}</b>, Staf: <b>${totalStaff}</b>, Pelanggan: <b>${totalCust}</b>)</span>
          <div class="flex items-center space-x-1.5">
            <button onclick="openAddStaffModal()" class="px-2 py-1 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-[10px] font-bold shadow-2xs transition">+ Staf</button>
            <button onclick="openAddCustomerModal()" class="px-2 py-1 bg-brand-600 hover:bg-brand-700 text-white rounded-lg text-[10px] font-bold shadow-2xs transition">+ Pelanggan</button>
          </div>
        </div>

        <div class="overflow-x-auto bg-white rounded-2xl border border-slate-200/80 shadow-2xs">
          <table class="w-full text-[11px] text-left border-collapse whitespace-nowrap">
            <thead class="bg-slate-50 text-slate-600 uppercase text-[9px] font-bold border-b border-slate-200">
              <tr>
                <th class="py-2.5 px-3">No</th>
                <th class="py-2.5 px-3">ID</th>
                <th class="py-2.5 px-3">Nama Pengguna</th>
                <th class="py-2.5 px-3">Role</th>
                <th class="py-2.5 px-3">No. Handphone</th>
                <th class="py-2.5 px-3">Email</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              ${users.map((u, idx) => `
                <tr class="hover:bg-slate-50/80 transition">
                  <td class="py-2.5 px-3 text-slate-400 font-semibold">${idx + 1}</td>
                  <td class="py-2.5 px-3 font-mono text-slate-400">#${u.id}</td>
                  <td class="py-2.5 px-3 font-bold text-slate-900">${u.name}</td>
                  <td class="py-2.5 px-3">
                    <span class="px-2 py-0.5 rounded-full text-[9px] font-bold border ${u.role === 'owner' ? 'bg-purple-100 text-purple-800 border-purple-200' : u.role === 'staff' ? 'bg-blue-100 text-blue-800 border-blue-200' : 'bg-emerald-100 text-emerald-800 border-emerald-200'}">
                      ${u.role.toUpperCase()}
                    </span>
                  </td>
                  <td class="py-2.5 px-3 font-mono text-slate-700">${u.phone || '-'}</td>
                  <td class="py-2.5 px-3 text-slate-500">${u.email || '-'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // -------------------------------------------------------------
  // TABEL 2: DATA TRANSAKSI
  // -------------------------------------------------------------
  else if (activeTab === 'transactions') {
    const totalOmzet = transactions.reduce((sum, t) => sum + (t.total_cost || t.total_amount || 0), 0);
    const totalPaid = transactions.filter(t => t.payment_status === 'paid').length;

    tabTableHtml = `
      <div class="space-y-3">
        <div class="flex items-center justify-between text-[11px] bg-sky-50/70 border border-sky-200 p-2.5 rounded-xl font-medium text-sky-900">
          <span><b>Rekap:</b> ${transactions.length} Transaksi (${totalPaid} Lunas)</span>
          <span>Total Omzet: <b class="text-emerald-700">${formatRupiah(totalOmzet)}</b></span>
        </div>

        <div class="overflow-x-auto bg-white rounded-2xl border border-slate-200/80 shadow-2xs max-h-[65vh]">
          <table class="w-full text-[11px] text-left border-collapse whitespace-nowrap">
            <thead class="bg-slate-50 text-slate-600 uppercase text-[9px] font-bold border-b border-slate-200 sticky top-0 z-10">
              <tr>
                <th class="py-2.5 px-3">No</th>
                <th class="py-2.5 px-3">Kode Order</th>
                <th class="py-2.5 px-3">Pelanggan</th>
                <th class="py-2.5 px-3">Layanan</th>
                <th class="py-2.5 px-3 text-center">Berat/Qty</th>
                <th class="py-2.5 px-3 text-right">Total (Rp)</th>
                <th class="py-2.5 px-3 text-center">Bayar</th>
                <th class="py-2.5 px-3 text-center">Status</th>
                <th class="py-2.5 px-3">Tanggal</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              ${transactions.map((t, idx) => `
                <tr class="hover:bg-slate-50/80 transition">
                  <td class="py-2.5 px-3 text-slate-400 font-semibold">${idx + 1}</td>
                  <td class="py-2.5 px-3 font-bold font-mono text-brand-800">${t.transaction_code}</td>
                  <td class="py-2.5 px-3 font-semibold text-slate-800">${t.customer_name || 'Walk-in'}</td>
                  <td class="py-2.5 px-3 text-slate-600">${t.service_name || 'Reguler'}</td>
                  <td class="py-2.5 px-3 text-center font-mono text-slate-600">${t.weight_kg ? `${t.weight_kg} kg` : '-'}</td>
                  <td class="py-2.5 px-3 text-right font-bold font-mono text-emerald-700">${formatRupiah(t.total_cost || t.total_amount || 0)}</td>
                  <td class="py-2.5 px-3 text-center">
                    <span class="px-2 py-0.5 rounded-full text-[9px] font-bold ${t.payment_status === 'paid' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">
                      ${t.payment_status === 'paid' ? 'Lunas' : 'Belum'}
                    </span>
                  </td>
                  <td class="py-2.5 px-3 text-center">
                    <span class="px-2 py-0.5 rounded-md text-[9px] font-bold uppercase bg-slate-100 text-slate-700">
                      ${t.status}
                    </span>
                  </td>
                  <td class="py-2.5 px-3 text-slate-400 font-mono text-[10px]">${t.created_at ? t.created_at.slice(0, 16) : '-'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // -------------------------------------------------------------
  // TABEL 3: DATA PEMAKAIAN PERSEDIAAN
  // -------------------------------------------------------------
  else if (activeTab === 'inventory-usage') {
    const usageLogs = logs.filter(l => l.change_type === 'auto_deduct' || (l.amount < 0 || l.change_amount < 0));
    const totalDetMl = usageLogs
      .filter(l => (l.item_name && l.item_name.toLowerCase().includes('sabun')) || (l.notes && l.notes.includes('INV-DET')) || l.inventory_id === 1)
      .reduce((sum, l) => sum + Math.abs(l.amount || l.change_amount || 0), 0);
    const totalDetPcs = Math.round((totalDetMl / 30) * 10) / 10;

    tabTableHtml = `
      <div class="space-y-3">
        <div class="flex items-center justify-between text-[11px] bg-amber-50/70 border border-amber-200 p-2.5 rounded-xl font-medium text-amber-900">
          <span><b>Sabun Terpakai:</b> ${totalDetMl.toLocaleString('id-ID')} ml (≈ <b>${totalDetPcs} pcs</b> @ 30ml)</span>
          <span><b>Aktivitas:</b> ${usageLogs.length} Kali Pengurangan Otomatis</span>
        </div>

        <div class="overflow-x-auto bg-white rounded-2xl border border-slate-200/80 shadow-2xs max-h-[65vh]">
          <table class="w-full text-[11px] text-left border-collapse whitespace-nowrap">
            <thead class="bg-slate-50 text-slate-600 uppercase text-[9px] font-bold border-b border-slate-200 sticky top-0 z-10">
              <tr>
                <th class="py-2.5 px-3">No</th>
                <th class="py-2.5 px-3">Waktu</th>
                <th class="py-2.5 px-3">Item Persediaan</th>
                <th class="py-2.5 px-3 text-right">Jumlah (ml)</th>
                <th class="py-2.5 px-3 text-right">Jumlah (pcs)</th>
                <th class="py-2.5 px-3">Kode Order</th>
                <th class="py-2.5 px-3">Petugas</th>
                <th class="py-2.5 px-3">Keterangan</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              ${usageLogs.length === 0 ? `
                <tr><td colspan="8" class="text-center py-6 text-slate-400">Belum ada catatan log pemakaian.</td></tr>
              ` : usageLogs.map((l, idx) => {
                const usedAmt = Math.abs(l.amount || l.change_amount || 0);
                const isDet = (l.item_name && l.item_name.toLowerCase().includes('sabun')) || (l.notes && l.notes.includes('INV-DET')) || l.inventory_id === 1;
                const usedPcs = isDet ? Math.round((usedAmt / 30) * 10) / 10 : '-';

                return `
                  <tr class="hover:bg-slate-50/80 transition">
                    <td class="py-2.5 px-3 text-slate-400 font-semibold">${idx + 1}</td>
                    <td class="py-2.5 px-3 font-mono text-[10px] text-slate-500">${l.created_at ? l.created_at.slice(0, 16) : '-'}</td>
                    <td class="py-2.5 px-3 font-bold text-slate-900">${l.item_name || 'Deterjen'}</td>
                    <td class="py-2.5 px-3 text-right font-bold font-mono text-rose-600">-${usedAmt} ${l.unit || 'ml'}</td>
                    <td class="py-2.5 px-3 text-right font-bold font-mono text-amber-700">${usedPcs !== '-' ? `${usedPcs} pcs` : '-'}</td>
                    <td class="py-2.5 px-3 font-mono font-bold text-brand-700">${l.transaction_code || '-'}</td>
                    <td class="py-2.5 px-3 text-slate-600">${l.user_name || 'Sistem'}</td>
                    <td class="py-2.5 px-3 text-slate-500 max-w-xs truncate">${l.notes || 'Pengurangan otomatis siklus cuci'}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // -------------------------------------------------------------
  // TABEL 4: DATA STOK PERSEDIAAN (LENGKAP DENGAN EOQ & ROP)
  // -------------------------------------------------------------
  else if (activeTab === 'inventory-stock') {
    tabTableHtml = `
      <div class="space-y-3">
        <div class="flex items-center justify-between text-[11px] bg-indigo-50/70 border border-indigo-200 p-2.5 rounded-xl font-medium text-indigo-900">
          <span><b>Kalkulasi EOQ & ROP Satuan pcs:</b> Sabun cuci 1 pcs = 30ml (konsumsi 2 pcs / 60ml per proses cuci)</span>
          <span class="text-[10px] bg-indigo-200 text-indigo-900 font-bold px-2 py-0.5 rounded-md">Lead Time: 2 Hari</span>
        </div>

        <div class="overflow-x-auto bg-white rounded-2xl border border-slate-200/80 shadow-2xs">
          <table class="w-full text-[11px] text-left border-collapse whitespace-nowrap">
            <thead class="bg-slate-50 text-slate-600 uppercase text-[9px] font-bold border-b border-slate-200">
              <tr>
                <th class="py-2.5 px-3">No</th>
                <th class="py-2.5 px-3">Kode & Nama Item</th>
                <th class="py-2.5 px-3 text-right">Stok Fisik</th>
                <th class="py-2.5 px-3 text-right">Stok (pcs)</th>
                <th class="py-2.5 px-3 text-right">Batas Alert</th>
                <th class="py-2.5 px-3 text-center">Safety Stock (SS)</th>
                <th class="py-2.5 px-3 text-center">EOQ (Order)</th>
                <th class="py-2.5 px-3 text-center">ROP (Pesan Ulang)</th>
                <th class="py-2.5 px-3 text-center">Status</th>
                <th class="py-2.5 px-3 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              ${inventory.map((item, idx) => {
                const m = calcInventoryMetrics(item);
                const isUnderRop = m.currentPcs <= m.ROP;

                return `
                  <tr class="hover:bg-slate-50/80 transition ${isUnderRop ? 'bg-amber-50/30' : ''}">
                    <td class="py-2.5 px-3 text-slate-400 font-semibold">${idx + 1}</td>
                    <td class="py-2.5 px-3">
                      <div class="font-bold text-slate-900">${item.name}</div>
                      <div class="text-[9px] font-mono text-slate-400">${item.item_code}</div>
                    </td>
                    <td class="py-2.5 px-3 text-right font-bold font-mono text-slate-800">${item.current_stock.toLocaleString('id-ID')} ${item.unit}</td>
                    <td class="py-2.5 px-3 text-right font-black font-mono text-brand-700">${m.currentPcs} pcs</td>
                    <td class="py-2.5 px-3 text-right text-slate-500 font-mono">${item.min_stock_alert} ${item.unit}</td>
                    <td class="py-2.5 px-3 text-center font-bold font-mono text-amber-700">${m.SS} pcs</td>
                    <td class="py-2.5 px-3 text-center font-bold font-mono text-brand-700">${m.EOQ} pcs</td>
                    <td class="py-2.5 px-3 text-center font-bold font-mono ${isUnderRop ? 'text-rose-600 animate-pulse' : 'text-emerald-700'}">${m.ROP} pcs</td>
                    <td class="py-2.5 px-3 text-center">
                      <span class="px-2 py-0.5 rounded-full text-[9px] font-bold border ${isUnderRop ? 'bg-rose-100 text-rose-800 border-rose-200' : 'bg-emerald-100 text-emerald-800 border-emerald-200'}">
                        ${isUnderRop ? `⚠️ Pesan ${m.EOQ} pcs` : '✓ Aman'}
                      </span>
                    </td>
                    <td class="py-2.5 px-3 text-center">
                      <button onclick="openRestockModal(${item.id})" class="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[10px] font-bold transition">Restock</button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // -------------------------------------------------------------
  // TABEL 5: DATA MAINTENANCE MESIN
  // -------------------------------------------------------------
  else if (activeTab === 'machines') {
    const needMaint = machines.filter(m => {
      const std = m.standard_maintenance_hours || 500;
      const cur = parseFloat(m.total_hours_used ?? m.total_operational_hours ?? 0);
      return (cur / std) >= 0.8;
    }).length;

    tabTableHtml = `
      <div class="space-y-3">
        <div class="flex items-center justify-between text-[11px] bg-teal-50/70 border border-teal-200 p-2.5 rounded-xl font-medium text-teal-900">
          <span><b>Mesin:</b> ${machines.length} Total (${needMaint} Mencapai &ge; 80% Jam Ideal)</span>
          <span class="text-[10px] bg-teal-200 text-teal-900 font-bold px-2 py-0.5 rounded-md">Jadwal Otomatis: H+1</span>
        </div>

        <div class="overflow-x-auto bg-white rounded-2xl border border-slate-200/80 shadow-2xs">
          <table class="w-full text-[11px] text-left border-collapse whitespace-nowrap">
            <thead class="bg-slate-50 text-slate-600 uppercase text-[9px] font-bold border-b border-slate-200">
              <tr>
                <th class="py-2.5 px-3">No</th>
                <th class="py-2.5 px-3">Kode</th>
                <th class="py-2.5 px-3">Nama Mesin</th>
                <th class="py-2.5 px-3 text-center">Tipe</th>
                <th class="py-2.5 px-3 text-right">Jam Terpakai</th>
                <th class="py-2.5 px-3 text-right">Standar Servis</th>
                <th class="py-2.5 px-3 text-center">Progress %</th>
                <th class="py-2.5 px-3">Jadwal Servis</th>
                <th class="py-2.5 px-3 text-center">Status</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              ${machines.map((m, idx) => {
                const std = m.standard_maintenance_hours || 500;
                const cur = parseFloat(m.total_hours_used ?? m.total_operational_hours ?? 0);
                const pct = Math.min(100, Math.round((cur / std) * 100));
                const isWarn = pct >= 80;

                return `
                  <tr class="hover:bg-slate-50/80 transition ${isWarn ? 'bg-amber-50/30' : ''}">
                    <td class="py-2.5 px-3 text-slate-400 font-semibold">${idx + 1}</td>
                    <td class="py-2.5 px-3 font-mono font-bold text-slate-800">${m.machine_code || `M-${m.id}`}</td>
                    <td class="py-2.5 px-3 font-bold text-slate-900">${m.name}</td>
                    <td class="py-2.5 px-3 text-center text-slate-500 uppercase text-[9px]">${m.machine_type}</td>
                    <td class="py-2.5 px-3 text-right font-mono font-bold text-slate-800">${cur.toFixed(1)} Jam</td>
                    <td class="py-2.5 px-3 text-right font-mono text-slate-600">${std} Jam</td>
                    <td class="py-2.5 px-3 text-center">
                      <span class="font-extrabold ${pct >= 100 ? 'text-rose-600' : pct >= 80 ? 'text-amber-600' : 'text-emerald-600'}">${pct}%</span>
                    </td>
                    <td class="py-2.5 px-3 font-mono text-[10px] text-slate-600">${m.maintenance_scheduled_at ? m.maintenance_scheduled_at.slice(0, 16) : (isWarn ? 'H+1 Terjadwal' : '-')}</td>
                    <td class="py-2.5 px-3 text-center">
                      <span class="px-2 py-0.5 rounded-full text-[9px] font-bold ${m.status === 'available' ? 'bg-emerald-100 text-emerald-800' : m.status === 'maintenance' ? 'bg-rose-100 text-rose-800' : 'bg-blue-100 text-blue-800'}">
                        ${m.status.toUpperCase()}
                      </span>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // -------------------------------------------------------------
  // TABEL 6: DATA KEUANGAN MASUK DAN KELUAR
  // -------------------------------------------------------------
  else if (activeTab === 'finance') {
    const pemasukan = cashflow ? cashflow.total_pemasukan : transactions.reduce((sum, t) => sum + (t.total_cost || t.total_amount || 0), 0);
    const pengeluaran = cashflow ? cashflow.total_pengeluaran : logs.filter(l => l.change_type === 'restock').reduce((sum, l) => sum + (l.cost || 0), 0);
    const labaBersih = pemasukan - pengeluaran;

    // Combine transactions as Inflows and restock as Outflows
    const cashFlowEntries = [
      ...transactions.map(t => ({
        type: 'inflow',
        date: t.created_at || '',
        category: 'Transaksi Laundry',
        ref: t.transaction_code,
        name: t.customer_name || 'Pelanggan',
        amount: t.total_cost || t.total_amount || 0
      })),
      ...logs.filter(l => l.change_type === 'restock' && l.cost).map(l => ({
        type: 'outflow',
        date: l.created_at || '',
        category: 'Pembelian Stok Persediaan',
        ref: `INV-#${l.inventory_id}`,
        name: l.item_name || 'Restock Stok',
        amount: l.cost || 0
      }))
    ].sort((a, b) => (b.date > a.date ? 1 : -1));

    tabTableHtml = `
      <div class="space-y-3">
        <div class="grid grid-cols-3 gap-2 text-center">
          <div class="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl">
            <div class="text-[9px] font-bold uppercase text-emerald-700">Total Pemasukan</div>
            <div class="text-xs font-black text-emerald-950 mt-0.5">${formatRupiah(pemasukan)}</div>
          </div>
          <div class="p-2.5 bg-rose-50 border border-rose-200 rounded-xl">
            <div class="text-[9px] font-bold uppercase text-rose-700">Total Pengeluaran</div>
            <div class="text-xs font-black text-rose-950 mt-0.5">${formatRupiah(pengeluaran)}</div>
          </div>
          <div class="p-2.5 bg-indigo-50 border border-indigo-200 rounded-xl">
            <div class="text-[9px] font-bold uppercase text-indigo-700">Laba Bersih</div>
            <div class="text-xs font-black text-indigo-950 mt-0.5">${formatRupiah(labaBersih)}</div>
          </div>
        </div>

        <div class="overflow-x-auto bg-white rounded-2xl border border-slate-200/80 shadow-2xs max-h-[60vh]">
          <table class="w-full text-[11px] text-left border-collapse whitespace-nowrap">
            <thead class="bg-slate-50 text-slate-600 uppercase text-[9px] font-bold border-b border-slate-200 sticky top-0 z-10">
              <tr>
                <th class="py-2.5 px-3">No</th>
                <th class="py-2.5 px-3">Tanggal</th>
                <th class="py-2.5 px-3 text-center">Arus</th>
                <th class="py-2.5 px-3">Kategori</th>
                <th class="py-2.5 px-3">Keterangan / Ref</th>
                <th class="py-2.5 px-3 text-right">Masuk (Debit)</th>
                <th class="py-2.5 px-3 text-right">Keluar (Kredit)</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              ${cashFlowEntries.slice(0, 50).map((e, idx) => `
                <tr class="hover:bg-slate-50/80 transition">
                  <td class="py-2.5 px-3 text-slate-400 font-semibold">${idx + 1}</td>
                  <td class="py-2.5 px-3 font-mono text-[10px] text-slate-500">${e.date ? e.date.slice(0, 16) : '-'}</td>
                  <td class="py-2.5 px-3 text-center">
                    <span class="px-2 py-0.5 rounded-full text-[9px] font-bold ${e.type === 'inflow' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}">
                      ${e.type === 'inflow' ? '🟢 MASUK' : '🔴 KELUAR'}
                    </span>
                  </td>
                  <td class="py-2.5 px-3 font-semibold text-slate-700">${e.category}</td>
                  <td class="py-2.5 px-3 font-mono text-slate-800">${e.ref} (${e.name})</td>
                  <td class="py-2.5 px-3 text-right font-mono font-bold ${e.type === 'inflow' ? 'text-emerald-700' : 'text-slate-300'}">
                    ${e.type === 'inflow' ? `+${formatRupiah(e.amount)}` : '-'}
                  </td>
                  <td class="py-2.5 px-3 text-right font-mono font-bold ${e.type === 'outflow' ? 'text-rose-700' : 'text-slate-300'}">
                    ${e.type === 'outflow' ? `-${formatRupiah(e.amount)}` : '-'}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // Shell Layout
  return `
    <div class="space-y-4">
      <!-- Header -->
      <div class="flex items-center justify-between">
        <div class="flex items-center space-x-2.5">
          <button onclick="navigateTo('profile')" class="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-600 text-xs hover:bg-slate-100 transition shadow-xs">
            <i class="fa-solid fa-arrow-left"></i>
          </button>
          <div>
            <h2 class="text-base font-bold text-slate-900">Pusat Data Outlet (Tabel)</h2>
            <p class="text-[10px] text-slate-500">Pemisahan 6 domain data & rekapitulasi perhitungan tabel</p>
          </div>
        </div>
        <button onclick="openExportChoiceModal()" class="px-2.5 py-1.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white rounded-xl text-xs font-bold shadow-2xs transition flex items-center space-x-1.5 active:scale-95">
          <i class="fa-solid fa-download text-xs"></i>
          <span>Unduh Excel/PDF</span>
        </button>
      </div>

      <!-- Pill Tabs -->
      <div class="flex items-center space-x-1.5 overflow-x-auto pb-1 no-scrollbar">
        ${tabs.map(t => {
          const isActive = t.key === activeTab;
          const activeClass = isActive 
            ? 'bg-purple-700 text-white shadow-xs font-bold' 
            : 'bg-white text-slate-600 hover:bg-slate-50 border border-slate-200 font-medium';
          return `
            <button onclick="navigateTo('owner-data', '${t.key}', false)" 
              class="px-3 py-1.5 rounded-xl text-xs whitespace-nowrap transition flex items-center space-x-1.5 ${activeClass}">
              <i class="fa-solid ${t.icon} text-[10px]"></i>
              <span>${t.label}</span>
              ${t.count !== null ? `<span class="text-[9px] px-1.5 py-0.2 rounded-full ${isActive ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-600'} font-bold">${t.count}</span>` : ''}
            </button>
          `;
        }).join('')}
      </div>

      <!-- Tab Table -->
      <div class="pt-0.5">
        ${tabTableHtml}
      </div>
    </div>
  `;
}
