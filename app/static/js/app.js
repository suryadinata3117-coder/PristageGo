/**
 * Prestige Laundry - Core Application Logic, Router, and WebSocket Engine
 */

// Application State
const state = {
  user: null,
  token: localStorage.getItem('prestige_token') || null,
  currentScreen: 'login',
  screenHistory: [],
  activeTrackingId: null,
  notifications: [],
  unreadCount: 0,
  ws: null,
  historyFilter: 'all'
};

// --- Initialization ---
document.addEventListener('DOMContentLoaded', async () => {
  startClock();
  setupAudioContext();
  
  if (state.token) {
    try {
      const res = await apiRequest('/api/auth/me');
      if (res && res.id) {
        state.user = res;
        setupWebSocket();
        // Restore previous screen from session storage if available
        const savedScreen = sessionStorage.getItem('prestige_screen');
        const savedTrackingId = sessionStorage.getItem('prestige_tracking_id');
        if (savedScreen && savedScreen !== 'login' && savedScreen !== 'register') {
          if (savedScreen === 'tracking' && savedTrackingId) {
            state.activeTrackingId = parseInt(savedTrackingId);
          }
          navigateTo(savedScreen);
        } else {
          navigateTo('dashboard');
        }
        loadUnreadCount();
        return;
      }
    } catch (e) {
      console.warn('Session expired or invalid token:', e);
      localStorage.removeItem('prestige_token');
      state.token = null;
    }
  }

  // Fallback to login screen
  navigateTo('login');
});

// Real-time phone top bar clock
function startClock() {
  const clockEl = document.getElementById('phone-clock');
  const update = () => {
    const now = new Date();
    if (clockEl) {
      clockEl.textContent = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    }
  };
  update();
  setInterval(update, 10000);
}

// Audio synthesizer for notification chimes (No external sound file required!)
let audioCtx = null;
function setupAudioContext() {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) audioCtx = new AudioContext();
  } catch (e) {
    console.warn('AudioContext not available:', e);
  }
}

function playChime(isReady = false) {
  if (!audioCtx) setupAudioContext();
  if (!audioCtx) return;
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }

  try {
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = 'sine';
    if (isReady) {
      // Pleasant high double chime for "Ready for Pickup"
      osc.frequency.setValueAtTime(587.33, now);       // D5
      osc.frequency.setValueAtTime(880.00, now + 0.15); // A5
      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.6);
    } else {
      // Gentle notification pop
      osc.frequency.setValueAtTime(523.25, now);       // C5
      osc.frequency.setValueAtTime(659.25, now + 0.1);  // E5
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.4);
    }
  } catch (e) {
    console.warn('Chime playback error:', e);
  }
}

// Frame mode toggle (Mobile Shell vs Full Screen)
let isFullScreen = false;
function toggleFrameMode() {
  const frame = document.getElementById('mobile-frame');
  const txt = document.getElementById('frame-toggle-text');
  isFullScreen = !isFullScreen;
  if (isFullScreen) {
    frame.classList.add('full-width');
    if (txt) txt.textContent = 'Mode Ponsel';
  } else {
    frame.classList.remove('full-width');
    if (txt) txt.textContent = 'Layar Penuh';
  }
}

// --- API Request Wrapper ---
async function apiRequest(endpoint, method = 'GET', body = null) {
  const headers = { 
    'Content-Type': 'application/json',
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    'Pragma': 'no-cache'
  };
  if (state.token) {
    headers['Authorization'] = `Bearer ${state.token}`;
  }

  const options = { method, headers, cache: 'no-store' };
  if (body) {
    options.body = JSON.stringify(body);
  }

  const res = await fetch(endpoint, options);
  if (!res.ok) {
    let errorDetail = 'Terjadi kesalahan pada sistem.';
    try {
      const err = await res.json();
      if (typeof err.detail === 'string') {
        errorDetail = err.detail;
      } else if (Array.isArray(err.detail)) {
        errorDetail = err.detail.map(d => (d.loc ? d.loc.slice(1).join('.') + ': ' : '') + d.msg).join('; ');
      } else if (err.detail && typeof err.detail === 'object') {
        errorDetail = JSON.stringify(err.detail);
      } else if (err.message) {
        errorDetail = err.message;
      }
    } catch (e) {}
    throw new Error(errorDetail);
  }
  return res.json();
}

// --- WebSocket Real-time Push Engine ---
function setupWebSocket() {
  if (!state.user) return;
  if (state.ws) {
    state.ws.close();
  }

  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = `${protocol}//${window.location.host}/ws?user_id=${state.user.id}`;
  state.ws = new WebSocket(wsUrl);

  const badgeEl = document.getElementById('ws-status-badge');

  state.ws.onopen = () => {
    if (badgeEl) badgeEl.textContent = 'Real-Time Terhubung';
  };

  state.ws.onclose = () => {
    if (badgeEl) badgeEl.textContent = 'Menghubungkan Ulang...';
    setTimeout(setupWebSocket, 4000);
  };

  state.ws.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      handleIncomingRealtimeMessage(data);
    } catch (e) {
      console.warn('WS parse error:', e);
    }
  };
}

function handleIncomingRealtimeMessage(data) {
  console.log('Real-Time Message:', data);

  if (data.type === 'STATUS_CHANGED' || data.type === 'DELAY_ALERT' || data.type === 'SHELF_UPDATED' || data.type === 'PAYMENT_UPDATED') {
    const notif = data.notification;
    const isReady = notif && notif.is_ready_for_pickup;
    const isDelay = data.type === 'DELAY_ALERT';
    
    playChime(isReady || isDelay);
    loadUnreadCount();

    // Show simulated Push Notification Banner
    if (notif) {
      showPushBanner(notif.title, notif.message, notif.transaction_id);
    }

    // Attempt browser native notification if permitted
    if (notif && 'Notification' in window && Notification.permission === 'granted') {
      new Notification(notif.title, {
        body: notif.message,
        icon: '/static/icons/shirt.png'
      });
    }

    // Refresh current screen if on tracking or dashboard
    const txId = (notif && notif.transaction_id) || data.transaction_id;
    if (state.currentScreen === 'tracking' && state.activeTrackingId === txId) {
      viewTrackingDetail(txId);
    } else if (['dashboard', 'history', 'machines', 'manage-hub', 'owner-data'].includes(state.currentScreen)) {
      navigateTo(state.currentScreen, state.currentSubTab || null, false);
    }
  } else if (data.type === 'GLOBAL_UPDATE' || data.type === 'MAINTENANCE_SCHEDULED' || data.type === 'MACHINE_STATUS_CHANGED') {
    // For Staff / Owner dashboards to live update active transactions & machines
    if (['dashboard', 'history', 'machines', 'manage-hub', 'owner-data'].includes(state.currentScreen)) {
      navigateTo(state.currentScreen, state.currentSubTab || null, false);
    }
  }
}

// Push Banner Controls
function showPushBanner(title, message, transactionId) {
  const banner = document.getElementById('push-banner');
  const titleEl = document.getElementById('push-title');
  const msgEl = document.getElementById('push-message');
  const actionBtn = document.getElementById('push-action-btn');

  if (titleEl) titleEl.textContent = title;
  if (msgEl) msgEl.textContent = message;

  if (actionBtn) {
    actionBtn.onclick = () => {
      dismissPushBanner();
      if (transactionId) viewTrackingDetail(transactionId);
    };
  }

  banner.classList.remove('hidden');

  // Auto-dismiss after 8 seconds
  setTimeout(() => {
    dismissPushBanner();
  }, 8000);
}

function dismissPushBanner() {
  const banner = document.getElementById('push-banner');
  if (banner) banner.classList.add('hidden');
}

// Request Browser Notification Permission
function requestBrowserNotificationPermission() {
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission();
  }
}

// --- Navigation & Routing ---
async function navigateTo(screen, params = null, pushHistory = true) {
  if (pushHistory && state.currentScreen && state.currentScreen !== screen) {
    if (state.screenHistory[state.screenHistory.length - 1] !== state.currentScreen) {
      state.screenHistory.push(state.currentScreen);
    }
  }
  state.currentScreen = screen;
  if (params) {
    state.currentSubTab = params;
  }

  // Persist current screen so refresh restores position
  if (screen !== 'login' && screen !== 'register') {
    sessionStorage.setItem('prestige_screen', screen);
    if (screen === 'tracking' && (params || state.activeTrackingId)) {
      sessionStorage.setItem('prestige_tracking_id', params || state.activeTrackingId);
    }
  }

  updateHeaderAndNav();

  const container = document.getElementById('screen-container');
  container.innerHTML = `
    <div class="flex items-center justify-center h-64">
      <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-brand-600"></div>
    </div>
  `;

  try {
    switch (screen) {
      case 'login':
        container.innerHTML = renderLoginScreen();
        break;
      case 'register':
        container.innerHTML = renderRegisterScreen();
        break;
      case 'dashboard':
        await renderCurrentRoleDashboard(container);
        break;
      case 'new-transaction':
        const [custs, machs, srvs] = await Promise.all([
          apiRequest('/api/customers'),
          apiRequest('/api/machines'),
          apiRequest('/api/services')
        ]);
        container.innerHTML = renderNewTransactionScreen(custs, machs, srvs);
        recalculateTransactionForm();
        break;
      case 'tracking':
        const txId = params || state.activeTrackingId;
        if (!txId) {
          // Find first active transaction
          const active = await apiRequest('/api/transactions/active');
          if (active && active.length > 0) {
            state.activeTrackingId = active[0].id;
            const tx = await apiRequest(`/api/transactions/${active[0].id}`);
            container.innerHTML = renderLaundryTrackingScreen(tx);
          } else {
            const recent = await apiRequest('/api/transactions?limit=5');
            container.innerHTML = renderCustomerTrackingSearchScreen(recent);
          }
        } else {
          state.activeTrackingId = txId;
          const tx = await apiRequest(`/api/transactions/${txId}`);
          container.innerHTML = renderLaundryTrackingScreen(tx);
        }
        break;
      case 'history':
        const allTxs = await apiRequest('/api/transactions');
        container.innerHTML = renderHistoryScreen(allTxs, state.historyFilter);
        break;
      case 'notifications':
        const notifs = await apiRequest('/api/notifications');
        state.notifications = notifs;
        container.innerHTML = renderNotificationsScreen(notifs);
        break;
      case 'profile':
        container.innerHTML = renderProfileScreen(state.user);
        break;
      case 'machines':
        const machines = await apiRequest('/api/machines');
        container.innerHTML = renderMachineManagementScreen(machines);
        break;
      case 'services':
        const services = await apiRequest('/api/services');
        container.innerHTML = renderServiceManagementScreen(services);
        break;
      case 'staff':
        const staffList = await apiRequest('/api/staff');
        container.innerHTML = renderStaffManagementScreen(staffList);
        break;
      case 'customers':
        const customers = await apiRequest('/api/customers');
        container.innerHTML = renderCustomerManagementScreen(customers);
        break;
      case 'manage-hub':
        const activeSubTab = params || 'shelves';
        const [mList, cList, shList, invList] = await Promise.all([
          apiRequest('/api/machines').catch(() => []),
          apiRequest('/api/customers').catch(() => []),
          apiRequest('/api/shelves').catch(() => []),
          apiRequest('/api/inventory').catch(() => [])
        ]);
        container.innerHTML = renderManageHubScreen(activeSubTab, {
          machines: mList,
          customers: cList,
          shelves: shList,
          inventory: invList
        });
        break;
      case 'owner-data':
        if (!state.user || state.user.role !== 'owner') {
          alert('Akses Ditolak: Pusat Data hanya dapat diakses oleh Pemilik Outlet (Owner).');
          navigateTo('dashboard');
          return;
        }
        const ownerSubTab = params || 'users';
        const [odUsers, odTxs, odLogs, odInv, odMachs, odMaintReqs, odCashflow] = await Promise.all([
          apiRequest('/api/users').catch(() => []),
          apiRequest('/api/transactions').catch(() => []),
          apiRequest('/api/inventory/logs').catch(() => []),
          apiRequest('/api/inventory').catch(() => []),
          apiRequest('/api/machines').catch(() => []),
          apiRequest('/api/maintenance-requests').catch(() => []),
          apiRequest('/api/reports/cashflow').catch(() => null)
        ]);
        container.innerHTML = renderOwnerDataCenterScreen(ownerSubTab, {
          users: odUsers,
          transactions: odTxs,
          logs: odLogs,
          inventory: odInv,
          machines: odMachs,
          maintenanceRequests: odMaintReqs,
          cashflow: odCashflow
        });
        break;
      case 'google-integration':
        if (!state.user || state.user.role !== 'owner') {
          alert('Akses Ditolak: Menu Integrasi Google Drive hanya dapat diakses oleh Pemilik (Owner).');
          navigateTo('dashboard');
          return;
        }
        const [gSettings, gPeriods] = await Promise.all([
          apiRequest('/api/owner/google-integration'),
          apiRequest('/api/owner/google-periods')
        ]);
        container.innerHTML = renderGoogleIntegrationScreen(gSettings, 0, gPeriods);
        break;
      default:
        container.innerHTML = `<div class="p-4 text-center text-xs text-slate-500">Halaman tidak ditemukan.</div>`;
    }
  } catch (err) {
    container.innerHTML = `
      <div class="bg-rose-50 border border-rose-200 rounded-2xl p-4 text-center text-rose-800 text-xs">
        <i class="fa-solid fa-triangle-exclamation text-base mb-1"></i>
        <div class="font-bold">Gagal memuat data</div>
        <p class="text-[11px] mt-1 text-rose-600">${err.message}</p>
        <button onclick="navigateTo('dashboard')" class="mt-3 px-3 py-1 bg-white border border-rose-300 rounded-lg font-bold">Kembali ke Beranda</button>
      </div>
    `;
  }
}

function historyBack() {
  while (state.screenHistory.length > 0) {
    const prev = state.screenHistory.pop();
    if (prev && prev !== state.currentScreen) {
      navigateTo(prev, null, false);
      return;
    }
  }
  navigateTo('dashboard', null, false);
}

async function renderCurrentRoleDashboard(container) {
  if (!state.user) return;
  const role = state.user.role;

  if (role === 'customer') {
    const [activeTxs, recentTxs] = await Promise.all([
      apiRequest('/api/transactions/active'),
      apiRequest('/api/transactions?limit=5')
    ]);
    container.innerHTML = renderCustomerDashboard(state.user, activeTxs, recentTxs);
  } else if (role === 'staff') {
    const [activeTxs, machines] = await Promise.all([
      apiRequest('/api/transactions/active'),
      apiRequest('/api/machines')
    ]);
    container.innerHTML = renderStaffDashboard(state.user, {}, activeTxs, machines);
    // Terapkan preferensi tersimpan: sembunyikan/tampilkan status mesin
    initMachineStatusPanel();
  } else if (role === 'owner') {
    const stats = await apiRequest('/api/dashboard/stats');
    container.innerHTML = renderOwnerDashboard(state.user, stats);
  }
}

// Update Top App Bar & Bottom Navigation according to Active Role
function updateHeaderAndNav() {
  const headerRole = document.getElementById('header-user-role');
  const bottomNav = document.getElementById('bottom-nav');
  const headerActions = document.getElementById('header-user-actions');

  if (!state.user || state.currentScreen === 'login' || state.currentScreen === 'register') {
    bottomNav.classList.add('hidden');
    if (headerActions) headerActions.classList.add('hidden');
    if (headerRole) headerRole.textContent = 'Prestige Laundry';
    return;
  }

  if (headerActions) headerActions.classList.remove('hidden');
  const role = state.user.role;
  const roleLabels = { owner: 'Pemilik (Owner)', staff: 'Staf Kasir', customer: 'Pelanggan' };
  if (headerRole) headerRole.textContent = roleLabels[role] || role;

  // For customers: no bottom navigation bar (clean header profile & dashboard actions)
  if (role === 'customer') {
    bottomNav.classList.add('hidden');
    bottomNav.innerHTML = '';
    return;
  }

  bottomNav.classList.remove('hidden');

  // Build role-specific bottom nav items for Staff and Owner
  let navItems = [];
  if (role === 'staff') {
    navItems = [
      { screen: 'dashboard', label: 'Beranda', icon: 'fa-house' },
      { screen: 'manage-hub', label: 'Kelola', icon: 'fa-boxes-stacked' },
      { screen: 'new-transaction', label: 'Order Baru', icon: 'fa-plus', isFab: true },
      { screen: 'history', label: 'Riwayat', icon: 'fa-receipt' },
      { screen: 'profile', label: 'Profil', icon: 'fa-user' }
    ];
  } else if (role === 'owner') {
    navItems = [
      { screen: 'history', label: 'Transaksi', icon: 'fa-receipt' },
      { screen: 'dashboard', label: 'Beranda', icon: 'fa-chart-pie', isFab: true },
      { screen: 'profile', label: 'Profil', icon: 'fa-user' }
    ];
  }

  bottomNav.innerHTML = navItems.map(item => {
    if (item.isFab) {
      return `
        <div class="nav-fab-wrap">
          <button onclick="navigateTo('${item.screen}')" class="nav-fab-btn" title="${item.label}">
            <i class="fa-solid ${item.icon}"></i>
          </button>
          <span class="nav-fab-label">${item.label}</span>
        </div>
      `;
    }
    const isActive = state.currentScreen === item.screen;
    const activeClass = isActive ? 'active text-brand-600' : 'text-slate-500';
    const clickHandler = item.isAction ? 'openQRScannerModal()' : `navigateTo('${item.screen}')`;
    return `
      <button onclick="${clickHandler}" class="nav-item ${activeClass} relative">
        <i class="fa-solid ${item.icon} text-base mb-1 ${item.isSpecial ? 'text-brand-600 text-lg' : ''}"></i>
        <span>${item.label}</span>
        ${item.hasBadge && state.unreadCount > 0 ? `
          <span class="absolute top-1 right-3 w-2 h-2 bg-rose-500 rounded-full"></span>
        ` : ''}
      </button>
    `;
  }).join('');
}

// --- Notification Badge Counter ---
async function loadUnreadCount() {
  if (!state.user) return;
  try {
    const res = await apiRequest('/api/notifications/unread-count');
    state.unreadCount = res.unread_count || 0;
    const badgeEl = document.getElementById('unread-bell-badge');
    if (badgeEl) {
      if (state.unreadCount > 0) {
        badgeEl.textContent = state.unreadCount;
        badgeEl.classList.remove('hidden');
      } else {
        badgeEl.classList.add('hidden');
      }
    }
  } catch (e) {}
}

async function markAllNotificationsRead() {
  try {
    await apiRequest('/api/notifications/read-all', 'PUT');
    state.unreadCount = 0;
    loadUnreadCount();
    navigateTo('notifications');
  } catch (e) {
    alert('Gagal menandai notifikasi: ' + e.message);
  }
}

async function handleNotificationClick(notifId, txId) {
  try {
    await apiRequest(`/api/notifications/${notifId}/read`, 'PUT');
    loadUnreadCount();
    if (txId) {
      viewTrackingDetail(txId);
    }
  } catch (e) {}
}

// --- Form & Action Handlers ---

async function handleLoginSubmit(event) {
  event.preventDefault();
  const ident = document.getElementById('login-identifier').value.trim();
  const pw = document.getElementById('login-password').value;

  try {
    const res = await apiRequest('/api/auth/login', 'POST', {
      phone_or_email: ident,
      password: pw
    });
    state.token = res.access_token;
    state.user = res.user;
    localStorage.setItem('prestige_token', res.access_token);
    setupWebSocket();
    requestBrowserNotificationPermission();
    navigateTo('dashboard');
  } catch (e) {
    alert('Login gagal: ' + e.message);
  }
}

async function handleRegisterSubmit(event) {
  event.preventDefault();
  const name = document.getElementById('reg-name').value.trim();
  const phone = document.getElementById('reg-phone').value.trim();
  const email = document.getElementById('reg-email').value.trim() || null;
  const pw = document.getElementById('reg-password').value;

  try {
    const res = await apiRequest('/api/auth/register', 'POST', {
      name, phone, email, password: pw
    });
    state.token = res.access_token;
    state.user = res.user;
    localStorage.setItem('prestige_token', res.access_token);
    setupWebSocket();
    navigateTo('dashboard');
  } catch (e) {
    alert('Registrasi gagal: ' + e.message);
  }
}

function quickFillLogin(role) {
  const identInput = document.getElementById('login-identifier');
  const pwInput = document.getElementById('login-password');
  if (role === 'owner') {
    identInput.value = 'owner@prestigelaundry.id';
    pwInput.value = 'owner123';
  } else if (role === 'staff') {
    identInput.value = '081298765432';
    pwInput.value = 'staff123';
  } else if (role === 'customer') {
    identInput.value = '081234567890';
    pwInput.value = 'cust123';
  }
  // Auto submit
  const form = document.getElementById('login-form');
  if (form) form.dispatchEvent(new Event('submit', { cancelable: true }));
}

function toggleDemoSwitcher() {
  const menu = document.getElementById('demo-switcher-menu');
  if (menu) menu.classList.toggle('hidden');
}

async function switchRoleDemo(targetRole) {
  const menu = document.getElementById('demo-switcher-menu');
  if (menu) menu.classList.add('hidden');

  let ident = '081234567890', pw = 'cust123';
  if (targetRole === 'owner') {
    ident = 'owner@prestigelaundry.id';
    pw = 'owner123';
  } else if (targetRole === 'staff') {
    ident = '081298765432';
    pw = 'staff123';
  }

  try {
    const res = await apiRequest('/api/auth/login', 'POST', { phone_or_email: ident, password: pw });
    state.token = res.access_token;
    state.user = res.user;
    localStorage.setItem('prestige_token', res.access_token);
    setupWebSocket();
    navigateTo('dashboard');
  } catch (e) {
    alert('Gagal berganti peran demo: ' + e.message);
  }
}

function confirmLogoutModal() {
  const html = `
    <div class="text-center space-y-3 py-1">
      <div class="w-14 h-14 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto text-2xl shadow-sm">
        <i class="fa-solid fa-arrow-right-from-bracket"></i>
      </div>
      <div>
        <h3 class="text-base font-bold text-slate-900">Konfirmasi Keluar Akun</h3>
        <p class="text-xs text-slate-500 mt-1 leading-relaxed">Apakah Anda yakin ingin keluar dari akun Prestige Laundry?</p>
      </div>
      <div class="pt-2 flex items-center space-x-2">
        <button type="button" onclick="closeModal()" class="flex-1 py-2.5 border border-slate-200 rounded-xl font-bold text-slate-600 hover:bg-slate-50 text-xs transition">
          Batal
        </button>
        <button type="button" onclick="closeModal(); logout()" class="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs shadow-md shadow-rose-500/25 transition">
          Ya, Keluar
        </button>
      </div>
    </div>
  `;
  openModal(html);
}

function logout() {
  state.token = null;
  state.user = null;
  localStorage.removeItem('prestige_token');
  if (state.ws) state.ws.close();
  navigateTo('login');
}

function togglePasswordVisibility(id) {
  const el = document.getElementById(id);
  if (el) el.type = el.type === 'password' ? 'text' : 'password';
}

// --- Inline Customer Search / Typing Helper ---
function filterInlineCustomerOptions(searchTerm) {
  const sel = document.getElementById('tx-customer-id');
  if (!sel) return;
  const term = searchTerm.toLowerCase().trim();
  let firstMatch = null;
  for (let i = 0; i < sel.options.length; i++) {
    const opt = sel.options[i];
    if (i === 0 && !opt.value) continue;
    const txt = opt.textContent.toLowerCase();
    if (!term || txt.includes(term)) {
      opt.style.display = '';
      if (!firstMatch && opt.value) firstMatch = opt;
    } else {
      opt.style.display = 'none';
    }
  }
  if (firstMatch && term) {
    firstMatch.selected = true;
  }
}

// --- Granular Laundry Duration Calculator ---
// Cuci: 45 mnt, Pengering: 45 mnt, Setrika + Lipat: 15 mnt/kg, Lipat saja: 5 mnt/kg
function calculateStandardLaundryMinutes(serviceType, weightKg) {
  const w = Math.max(1, parseFloat(weightKg || 1));
  if (serviceType === 'dry_only') {
    return 45 + Math.round(5 * w); // 45 mnt kering + 5 mnt/kg lipat
  } else if (serviceType === 'wash_only') {
    return 45 + Math.round(5 * w); // 45 mnt cuci + 5 mnt/kg lipat
  } else {
    // wash_and_dry (Cuci 45 mnt + Kering 45 mnt + Setrika/Lipat 15 mnt/kg)
    return 45 + 45 + Math.round(15 * w);
  }
}

// --- Flexible Estimation Presets & Live Calculations ---
let currentEstPreset = 'cycle';

function setEstimationPreset(presetType) {
  currentEstPreset = presetType;
  const customContainer = document.getElementById('custom-eta-container');
  const finalEtaInput = document.getElementById('tx-final-estimated-time');
  const estTimeEl = document.getElementById('calc-est-time');
  const serviceSelect = document.getElementById('tx-service-id');
  const weightInput = document.getElementById('tx-weight');

  // Highlight active button
  const presetButtons = document.querySelectorAll('.est-preset-btn');
  presetButtons.forEach(btn => {
    btn.className = 'est-preset-btn py-1.5 px-2 bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-[10px] font-bold hover:bg-slate-100 transition';
  });
  const activeBtn = document.getElementById(`preset-${presetType}`);
  if (activeBtn) {
    activeBtn.className = 'est-preset-btn py-1.5 px-2 bg-brand-50 text-brand-700 border border-brand-300 rounded-xl text-[10px] font-bold hover:bg-brand-100 transition ring-1 ring-brand-400';
  }

  const now = new Date();
  let targetDate = new Date();
  const weight = parseFloat(weightInput ? weightInput.value || 5 : 5);

  let sType = 'wash_and_dry';
  if (serviceSelect && serviceSelect.selectedIndex > 0) {
    sType = serviceSelect.options[serviceSelect.selectedIndex].dataset.type || 'wash_and_dry';
  }

  if (presetType === 'cycle') {
    if (customContainer) customContainer.classList.add('hidden');
    const durMin = calculateStandardLaundryMinutes(sType, weight);
    targetDate = new Date(now.getTime() + durMin * 60000);
  } else if (presetType === '4hours' || presetType === 'heavy_standard') {
    if (customContainer) customContainer.classList.add('hidden');
    targetDate = new Date(now.getTime() + 4 * 3600000);
  } else if (presetType === 'heavy_fast') {
    if (customContainer) customContainer.classList.add('hidden');
    targetDate = new Date(now.getTime() + 2 * 3600000); // 2 jam kilat
  } else if (presetType === 'sameday') {
    if (customContainer) customContainer.classList.add('hidden');
    targetDate = new Date(now.getTime() + 6 * 3600000); // Hari ini (+6 Jam)
  } else if (presetType === '1day') {
    if (customContainer) customContainer.classList.add('hidden');
    targetDate = new Date(now.getTime() + 24 * 3600000);
  } else if (presetType === '2days') {
    if (customContainer) customContainer.classList.add('hidden');
    targetDate = new Date(now.getTime() + 48 * 3600000);
  } else if (presetType === 'custom') {
    if (customContainer) customContainer.classList.remove('hidden');
    const customEtaInput = document.getElementById('tx-custom-eta');
    if (customEtaInput && !customEtaInput.value) {
      const isoLocal = new Date(now.getTime() - now.getTimezoneOffset() * 60000 + 24 * 3600000).toISOString().slice(0, 16);
      customEtaInput.value = isoLocal;
      targetDate = new Date(customEtaInput.value);
    } else if (customEtaInput && customEtaInput.value) {
      targetDate = new Date(customEtaInput.value);
    }
  }

  const isoTarget = targetDate.toISOString();
  if (finalEtaInput) finalEtaInput.value = isoTarget;
  if (estTimeEl) {
    estTimeEl.textContent = formatFriendlyETA(isoTarget);
  }
}

function handleCustomETAChange(val) {
  if (!val) return;
  const d = new Date(val);
  const isoTarget = d.toISOString();
  const finalEtaInput = document.getElementById('tx-final-estimated-time');
  const estTimeEl = document.getElementById('calc-est-time');
  if (finalEtaInput) finalEtaInput.value = isoTarget;
  if (estTimeEl) estTimeEl.textContent = formatFriendlyETA(isoTarget);
}

// --- Live Transaction Form Calculations with Weight Warning (>10kg) ---
function recalculateTransactionForm() {
  const serviceSelect = document.getElementById('tx-service-id');
  const weightInput = document.getElementById('tx-weight');
  const durationEl = document.getElementById('calc-duration');
  const costEl = document.getElementById('calc-total-cost');
  const weightWarning = document.getElementById('tx-weight-warning');

  const weight = parseFloat(weightInput ? weightInput.value || 1 : 1);

  // Overload Warning (>10kg)
  if (weightWarning) {
    if (weight > 10.0) {
      weightWarning.classList.remove('hidden');
    } else {
      weightWarning.classList.add('hidden');
    }
  }

  if (!serviceSelect || !serviceSelect.value) {
    if (durationEl) durationEl.textContent = '-';
    if (costEl) costEl.textContent = 'Rp 0';
    return;
  }

  const opt = serviceSelect.options[serviceSelect.selectedIndex];
  const price = parseFloat(opt.dataset.price || 0);
  const unit = opt.dataset.unit;
  const sType = opt.dataset.type || 'wash_and_dry';

  // Use actual service process times from data attributes if available, else fallback defaults
  const tCuci   = parseInt(opt.dataset.tCuci   || opt.dataset.processCuci   || 45);
  const tKering  = parseInt(opt.dataset.tKering  || opt.dataset.processKering  || 45);
  const tSetrika = parseInt(opt.dataset.tSetrika || opt.dataset.processSetrika || 15);
  const tLipat   = parseInt(opt.dataset.tLipat   || opt.dataset.processLipat   || 5);

  // Calculate duration from actual service process times
  let duration = 0;
  if (sType === 'wash_and_dry') {
    duration = tCuci + tKering + Math.round(tSetrika * weight);
  } else if (sType === 'dry_only') {
    duration = tKering + Math.round(tLipat * weight);
  } else if (sType === 'wash_only') {
    duration = tCuci + Math.round(tLipat * weight);
  } else {
    duration = tCuci + tKering + Math.round(tSetrika * weight);
  }

  // Total cost
  let totalCost = price;
  if (unit === 'per_kg') {
    totalCost = Math.round(price * Math.max(1, weight));
  }

  if (durationEl) {
    let descBreakdown = `${duration} Menit`;
    if (sType === 'wash_and_dry') {
      descBreakdown += ` (Cuci ${tCuci}m + Kering ${tKering}m + Setrika/Lipat ${Math.round(tSetrika * weight)}m)`;
    } else if (sType === 'dry_only') {
      descBreakdown += ` (Kering ${tKering}m + Lipat ${Math.round(tLipat * weight)}m)`;
    } else if (sType === 'wash_only') {
      descBreakdown += ` (Cuci ${tCuci}m + Lipat ${Math.round(tLipat * weight)}m)`;
    }
    durationEl.textContent = descBreakdown;
  }
  if (costEl) costEl.textContent = formatRupiah(totalCost);

  // Update estimation with current preset
  setEstimationPreset(currentEstPreset || 'cycle');
}


async function handleNewTransactionSubmit(event) {
  event.preventDefault();
  const customerId = parseInt(document.getElementById('tx-customer-id').value);
  const serviceId = parseInt(document.getElementById('tx-service-id').value);
  const machineVal = document.getElementById('tx-machine-id').value;
  const machineId = machineVal ? parseInt(machineVal) : null;
  const weight = parseFloat(document.getElementById('tx-weight').value || 5.0);
  const paymentMethod = document.getElementById('tx-payment-method') ? document.getElementById('tx-payment-method').value : 'cash';
  const paymentStatus = document.getElementById('tx-payment-status') ? document.getElementById('tx-payment-status').value : 'paid';
  const estTimeVal = document.getElementById('tx-final-estimated-time') ? document.getElementById('tx-final-estimated-time').value : null;
  const notes = document.getElementById('tx-notes').value.trim() || null;

  try {
    const res = await apiRequest('/api/transactions', 'POST', {
      customer_id: customerId,
      service_id: serviceId,
      machine_id: machineId,
      weight_kg: weight,
      payment_method: paymentMethod,
      payment_status: paymentStatus,
      estimated_completion_time: estTimeVal || undefined,
      notes: notes
    });

    alert(`Pesanan ${res.transaction_code} berhasil dibuat!`);
    viewTrackingDetail(res.id);
  } catch (e) {
    alert('Gagal membuat transaksi: ' + e.message);
  }
}

// Advance laundry status directly (for Staff)
async function advanceStatus(transactionId, nextStatus) {
  if (nextStatus === 'Drying') {
    openDryerSelectModal(transactionId);
    return;
  }
  if (nextStatus === 'Ready for Pickup') {
    openShelfModal(transactionId);
    return;
  }
  if (nextStatus === 'Picked Up') {
    openPickupPaymentModal(transactionId);
    return;
  }

  // Status labels for confirmation modal
  const statusLabels = {
    'Machine Assigned': 'Mesin Ditentukan',
    'Washing': 'Sedang Mencuci',
    'Drying': 'Sedang Mengeringkan',
    'Completed': 'Cucian Selesai',
    'Ready for Pickup': 'Siap Diambil',
    'Picked Up': 'Sudah Diambil'
  };
  const label = statusLabels[nextStatus] || nextStatus;

  // Show confirmation modal
  const confirmHtml = `
    <div class="space-y-4">
      <div class="flex items-center space-x-3 pb-3 border-b border-slate-100">
        <div class="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
          <i class="fa-solid fa-triangle-exclamation text-base"></i>
        </div>
        <div>
          <h3 class="text-sm font-bold text-slate-900">Konfirmasi Perubahan Status</h3>
          <p class="text-xs text-slate-500">Pastikan tindakan sudah benar sebelum melanjutkan</p>
        </div>
      </div>
      <div class="bg-brand-50 border border-brand-200 rounded-2xl p-3 text-center">
        <p class="text-xs text-slate-600 mb-1">Perbarui status menjadi:</p>
        <p class="text-sm font-extrabold text-brand-700">${label}</p>
      </div>
      <div class="flex space-x-2">
        <button onclick="closeModal()" class="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition">
          Batal
        </button>
        <button onclick="confirmAdvanceStatus(${transactionId}, '${nextStatus}')" class="flex-1 py-2.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow transition flex items-center justify-center space-x-1.5">
          <i class="fa-solid fa-check"></i>
          <span>Ya, Perbarui</span>
        </button>
      </div>
    </div>
  `;
  openModal(confirmHtml);
}

async function confirmAdvanceStatus(transactionId, nextStatus) {
  closeModal();
  try {
    await apiRequest(`/api/transactions/${transactionId}/status`, 'PUT', {
      status: nextStatus
    });
    if (nextStatus === 'Ready for Pickup') {
      playChime(true);
    }
    if (state.currentScreen === 'dashboard' || state.currentScreen === 'history') {
      navigateTo(state.currentScreen, state.currentSubTab || null, false);
    } else if (state.currentScreen === 'tracking') {
      viewTrackingDetail(transactionId);
    }
  } catch (e) {
    alert('Gagal memperbarui status: ' + e.message);
  }
}

// Modal Pemilihan Mesin Pengering (Dryer)
async function openDryerSelectModal(txId) {
  try {
    const [tx, machines] = await Promise.all([
      apiRequest(`/api/transactions/${txId}`),
      apiRequest('/api/machines')
    ]);

    // Filter dryer and all-in-1 machines
    const dryers = machines.filter(m => m.machine_type === 'dryer' || m.machine_type === 'washer_dryer');

    const modalHtml = `
      <div class="space-y-3.5 text-xs text-slate-800">
        <div class="flex items-center justify-between border-b border-slate-100 pb-2">
          <div class="flex items-center space-x-2">
            <div class="w-8 h-8 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center font-bold">
              <i class="fa-solid fa-wind"></i>
            </div>
            <div>
              <h3 class="text-sm font-bold text-slate-900">Pilih Mesin Pengering (Dryer)</h3>
              <p class="text-[10px] text-slate-500 font-mono">${tx.transaction_code} (${tx.customer_name} • ${tx.weight_kg}kg)</p>
            </div>
          </div>
          <button onclick="closeModal()" class="text-slate-400 hover:text-slate-600 text-sm">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>

        <form onsubmit="handleDryerSelectSubmit(event, ${tx.id})" class="space-y-3">
          <div>
            <label class="block font-bold text-slate-700 mb-1.5">Pilih Unit Pengering yang Siap Digunakan <span class="text-rose-500">*</span></label>
            <div class="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
              ${dryers.map(m => {
                const isAvail = m.status === 'available';
                const isInUse = m.status === 'in_use';
                const statusBadge = isAvail 
                  ? '<span class="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">✓ Tersedia</span>'
                  : isInUse 
                  ? '<span class="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-100 text-amber-800 border border-amber-300">Sedang Dipakai</span>'
                  : '<span class="px-1.5 py-0.5 rounded text-[9px] font-bold bg-rose-100 text-rose-800 border border-rose-300">Perbaikan</span>';

                return `
                  <label class="p-2.5 rounded-xl border flex items-center justify-between cursor-pointer transition ${isAvail ? 'bg-white hover:bg-orange-50/60 border-slate-200 hover:border-orange-300' : 'bg-slate-50 opacity-60 border-slate-200'}">
                    <div class="flex items-center space-x-2.5">
                      <input type="radio" name="selected_dryer_id" value="${m.id}" ${isAvail ? 'checked' : 'disabled'} class="w-4 h-4 text-orange-600">
                      <div>
                        <div class="flex items-center space-x-1.5">
                          <span class="font-mono font-bold text-slate-900">${m.machine_code}</span>
                          <span class="font-semibold text-slate-700">${m.name}</span>
                        </div>
                        <div class="text-[10px] text-slate-400">Kapasitas: ${m.capacity_kg} kg • ${m.machine_type === 'washer_dryer' ? 'All-in-1' : 'Pengering Gas/Listrik'}</div>
                      </div>
                    </div>
                    <div>${statusBadge}</div>
                  </label>
                `;
              }).join('')}
            </div>
          </div>

          <div>
            <label class="block font-semibold text-slate-700 mb-1">Catatan Pengeringan (Opsional)</label>
            <input type="text" id="modal-dryer-notes" placeholder="Contoh: Suhu medium, waktu 45 menit"
              class="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-orange-500 font-medium">
          </div>

          <div class="pt-2 flex items-center space-x-2">
            <button type="submit" class="flex-1 py-2.5 bg-orange-600 hover:bg-orange-700 text-white font-bold rounded-xl shadow-md shadow-orange-500/20 transition flex items-center justify-center space-x-1.5">
              <i class="fa-solid fa-wind"></i>
              <span>Mulai Pengeringan & Bebaskan Mesin Cuci</span>
            </button>
            <button type="button" onclick="closeModal()" class="px-4 py-2.5 border border-slate-200 rounded-xl font-bold text-slate-600 hover:bg-slate-50">
              Batal
            </button>
          </div>
        </form>
      </div>
    `;
    openModal(modalHtml);
  } catch (e) {
    alert('Gagal membuka form pemilihan pengering: ' + e.message);
  }
}

async function handleDryerSelectSubmit(event, txId) {
  event.preventDefault();
  const selectedRadio = document.querySelector('input[name="selected_dryer_id"]:checked');
  if (!selectedRadio) {
    alert('Silakan pilih salah satu mesin pengering yang tersedia.');
    return;
  }
  const dryerId = parseInt(selectedRadio.value);
  const notes = document.getElementById('modal-dryer-notes')?.value.trim() || undefined;

  try {
    await apiRequest(`/api/transactions/${txId}/status`, 'PUT', {
      status: 'Drying',
      machine_id: dryerId,
      notes: notes
    });
    closeModal();
    if (state.currentScreen === 'dashboard' || state.currentScreen === 'history') {
      navigateTo(state.currentScreen, state.currentSubTab || null, false);
    } else if (state.currentScreen === 'tracking') {
      viewTrackingDetail(txId);
    }
  } catch (e) {
    alert('Gagal memproses pengeringan: ' + e.message);
  }
}

function viewTrackingDetail(transactionId) {
  state.activeTrackingId = transactionId;
  navigateTo('tracking', transactionId);
}

function filterHistory(status) {
  state.historyFilter = status;
  navigateTo('history');
}

// Machine status switch
async function changeMachineStatus(machineId, newStatus) {
  try {
    await apiRequest(`/api/machines/${machineId}/status?status=${newStatus}`, 'PUT');
    navigateTo('machines', null, false);
  } catch (e) {
    alert('Gagal mengubah status mesin: ' + e.message);
  }
}

// Edit Machine Modal (Owner)
async function openEditMachineModal(machineId) {
  try {
    const machines = await apiRequest('/api/machines');
    const machine = machines.find(m => m.id === machineId);
    if (!machine) {
      alert('Data mesin tidak ditemukan.');
      return;
    }

    const html = `
      <div class="space-y-3 text-xs text-slate-800">
        <div class="flex items-center space-x-2 border-b border-slate-100 pb-2">
          <div class="w-8 h-8 rounded-xl bg-brand-100 text-brand-700 flex items-center justify-center font-bold">
            <i class="fa-solid fa-gears"></i>
          </div>
          <div>
            <h3 class="text-sm font-bold text-slate-900">Ubah Data Mesin</h3>
            <p class="text-[10px] text-slate-500">Perbarui spesifikasi atau status operasional</p>
          </div>
        </div>

        <form onsubmit="handleEditMachineSubmit(event, ${machine.id})" class="space-y-3">
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Kode Mesin (Unik)</label>
            <input type="text" id="modal-edit-m-code" value="${machine.machine_code || ''}" required class="w-full p-2 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500 font-mono uppercase">
          </div>
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Nama Mesin</label>
            <input type="text" id="modal-edit-m-name" value="${machine.name || ''}" required class="w-full p-2 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500">
          </div>
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Tipe Mesin</label>
              <select id="modal-edit-m-type" class="w-full p-2 border border-slate-200 rounded-xl outline-none">
                <option value="washer" ${machine.machine_type === 'washer' ? 'selected' : ''}>Mesin Cuci (Washer)</option>
                <option value="dryer" ${machine.machine_type === 'dryer' ? 'selected' : ''}>Pengering (Dryer)</option>
                <option value="washer_dryer" ${machine.machine_type === 'washer_dryer' ? 'selected' : ''}>Cuci & Kering (All in 1)</option>
              </select>
            </div>
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Kapasitas (Kg)</label>
              <input type="number" step="0.5" id="modal-edit-m-cap" value="${machine.capacity_kg || 10.5}" class="w-full p-2 border border-slate-200 rounded-xl outline-none">
            </div>
          </div>
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Status Operasional</label>
            <select id="modal-edit-m-status" class="w-full p-2 border border-slate-200 rounded-xl outline-none">
              <option value="available" ${machine.status === 'available' ? 'selected' : ''}>Tersedia</option>
              <option value="in_use" ${machine.status === 'in_use' ? 'selected' : ''}>Sedang Dipakai</option>
              <option value="maintenance" ${machine.status === 'maintenance' ? 'selected' : ''}>Perbaikan / Rusak</option>
            </select>
          </div>
          <div class="pt-2 flex items-center space-x-2">
            <button type="submit" class="flex-1 py-2.5 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-xl shadow-md transition">
              Simpan Perubahan
            </button>
            <button type="button" onclick="closeModal()" class="px-4 py-2.5 border border-slate-200 rounded-xl font-bold text-slate-600 hover:bg-slate-50">
              Batal
            </button>
          </div>
        </form>
      </div>
    `;
    openModal(html);
  } catch (e) {
    alert('Gagal membuka form edit mesin: ' + e.message);
  }
}

async function handleEditMachineSubmit(event, machineId) {
  event.preventDefault();
  const code = document.getElementById('modal-edit-m-code').value.trim();
  const name = document.getElementById('modal-edit-m-name').value.trim();
  const type = document.getElementById('modal-edit-m-type').value;
  const cap = parseFloat(document.getElementById('modal-edit-m-cap').value);
  const status = document.getElementById('modal-edit-m-status').value;

  try {
    await apiRequest(`/api/machines/${machineId}`, 'PUT', {
      machine_code: code,
      name: name,
      machine_type: type,
      capacity_kg: cap,
      status: status
    });
    closeModal();
    alert('Data mesin berhasil diperbarui!');
    navigateTo('machines', null, false);
  } catch (e) {
    alert('Gagal memperbarui mesin: ' + e.message);
  }
}

// --- MODALS SYSTEM ---
function openModal(contentHtml) {
  const container = document.getElementById('modal-container');
  const box = document.getElementById('modal-box');
  box.innerHTML = `
    <button onclick="closeModal()" class="absolute top-3 right-3 text-slate-400 hover:text-slate-700 text-xs w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center">
      <i class="fa-solid fa-xmark"></i>
    </button>
    ${contentHtml}
  `;
  container.classList.remove('hidden');
}

function closeModal() {
  const container = document.getElementById('modal-container');
  container.classList.add('hidden');
}

// 1. Thermal Receipt Modal & Printing
async function openThermalReceiptModal(txId) {
  try {
    const tx = await apiRequest(`/api/transactions/${txId}`);
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(tx.transaction_code)}`;

    const payStatusLabel = tx.payment_status === 'paid' 
      ? '<span class="text-emerald-700 font-bold">✓ LUNAS</span>' 
      : tx.payment_status === 'pay_on_pickup' 
      ? '<span class="text-amber-700 font-bold">⏳ BAYAR SAAT AMBIL</span>' 
      : '<span class="text-rose-700 font-bold">✕ BELUM LUNAS</span>';

    const payMethodLabel = tx.payment_method === 'qris' 
      ? 'QRIS' 
      : tx.payment_method === 'transfer' 
      ? 'Transfer Bank' 
      : 'Tunai (Cash)';

    const receiptHtml = `
      <div class="thermal-receipt text-center">
        <div class="font-extrabold text-sm uppercase tracking-wider text-slate-900">PRESTIGE LAUNDRY</div>
        <div class="text-[10px] text-slate-600">Self-Service & Express Laundry</div>
        <div class="text-[9px] text-slate-500">Jl. Melati Raya No. 45, Jakarta</div>
        <div class="text-[9px] text-slate-500">WhatsApp: 0812-9876-5432</div>
        
        <div class="my-2 border-b border-dashed border-slate-300"></div>

        <div class="text-left text-[11px] space-y-1">
          <div class="flex justify-between">
            <span class="text-slate-500">No. Transaksi:</span>
            <span class="font-bold font-mono text-slate-900">${tx.transaction_code}</span>
          </div>
          <div class="flex justify-between">
            <span class="text-slate-500">Waktu Masuk:</span>
            <span>${formatWIB(tx.created_at)}</span>
          </div>
          <div class="flex justify-between">
            <span class="text-slate-500">Pelanggan:</span>
            <span class="font-bold text-slate-900">${tx.customer_name}</span>
          </div>
          <div class="flex justify-between">
            <span class="text-slate-500">No. WhatsApp:</span>
            <span>${tx.customer_phone || '-'}</span>
          </div>
          <div class="flex justify-between">
            <span class="text-slate-500">Kasir / Operator:</span>
            <span>${tx.staff_name || 'Kasir'}</span>
          </div>
          ${tx.shelf_number ? `
            <div class="flex justify-between bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
              <span class="text-emerald-800 font-bold">Lokasi Rak:</span>
              <span class="font-extrabold text-emerald-900">${tx.shelf_number}</span>
            </div>
          ` : ''}
        </div>

        <div class="my-2 border-b border-dashed border-slate-300"></div>

        <div class="text-left text-[11px] space-y-1">
          <div class="font-bold text-slate-900">${tx.service_name}</div>
          <div class="flex justify-between text-[10px] text-slate-600">
            <span>Mesin: ${tx.machine_code || '-'} (${tx.weight_kg} kg)</span>
            <span class="font-semibold">${formatRupiah(tx.total_cost)}</span>
          </div>
        </div>

        ${tx.notes ? `
          <div class="my-2 border-b border-dashed border-slate-300"></div>
          <div class="text-left text-[10px] bg-amber-50 p-2 rounded-lg border border-amber-200/80 text-amber-900">
            <span class="font-bold block text-[9px] uppercase tracking-wider text-amber-700">Catatan Khusus:</span>
            <span class="font-medium">${tx.notes}</span>
          </div>
        ` : ''}

        <div class="my-2 border-b border-dashed border-slate-300"></div>

        <div class="flex justify-between items-center text-xs font-bold text-slate-900">
          <span>TOTAL BIAYA:</span>
          <span class="text-brand-700 text-sm font-extrabold">${formatRupiah(tx.total_cost)}</span>
        </div>
        <div class="flex justify-between items-center text-[10px] mt-1 pt-1 border-t border-dotted border-slate-200">
          <span class="text-slate-600">Pembayaran (${payMethodLabel}):</span>
          <span>${payStatusLabel}</span>
        </div>

        <!-- PRINTABLE QR CODE ON RECEIPT -->
        <div class="my-2.5 p-2 bg-slate-50 border border-dashed border-slate-300 rounded-xl flex flex-col items-center justify-center">
          <div class="text-[9px] font-bold uppercase tracking-wider text-slate-500 mb-1">Scan QR Pengambilan</div>
          <img src="${qrUrl}" alt="QR ${tx.transaction_code}" class="w-28 h-28 mx-auto rounded" onerror="renderFallbackQR(this, '${tx.transaction_code}')" />
          <div class="text-[10px] font-mono font-bold mt-1 tracking-wider text-slate-800">${tx.transaction_code}</div>
        </div>

        <div class="my-2 py-1.5 bg-slate-100 rounded-xl text-center">
          <div class="text-[9px] font-bold text-slate-500">ESTIMASI SELESAI</div>
          <div class="text-xs font-extrabold text-brand-700">${formatWIB(tx.estimated_completion_time)}</div>
          <div class="text-[9px] text-slate-500 mt-0.5">Status Saat Ini: <b>${tx.status_label_id}</b></div>
        </div>

        <div class="text-[9px] text-slate-400 leading-tight">
          Harap tunjukkan Kode QR atau struk ini saat mengambil cucian.<br>
          Terima kasih telah mencuci di Prestige Laundry!
        </div>

        <!-- 1-Click Print Buttons inside Preview -->
        <div class="mt-4 space-y-2">
          <div class="grid grid-cols-2 gap-2">
            <button onclick="printOrderReceipt(${tx.id})" class="py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 shadow-sm transition">
              <i class="fa-solid fa-print text-amber-400 text-xs"></i>
              <span>Cetak Struk (80mm)</span>
            </button>
            <button onclick="printOrderQRLabel(${tx.id})" class="py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 shadow-sm transition">
              <i class="fa-solid fa-tag text-xs"></i>
              <span>Cetak Label (60mm)</span>
            </button>
          </div>
          <button onclick="closeModal()" class="w-full py-1.5 border border-slate-200 hover:bg-slate-50 rounded-xl text-xs font-semibold text-slate-600">
            Tutup Peninjau
          </button>
        </div>
      </div>
    `;
    openModal(receiptHtml);
  } catch (e) {
    alert('Gagal membuka nota: ' + e.message);
  }
}

// Print full thermal receipt (58mm / 80mm)
async function printOrderReceipt(txId) {
  try {
    const tx = await apiRequest(`/api/transactions/${txId}`);
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(tx.transaction_code)}`;
    const printArea = document.getElementById('print-area');

    if (!printArea) {
      window.print();
      return;
    }

    const payStatusStr = tx.payment_status === 'paid' ? 'Lunas' : tx.payment_status === 'pay_on_pickup' ? 'Bayar Saat Ambil' : 'Belum Lunas';
    const payMethodStr = tx.payment_method === 'qris' ? 'QRIS' : tx.payment_method === 'transfer' ? 'Transfer' : 'Tunai';

    printArea.innerHTML = `
      <div style="font-family: 'Courier New', Courier, monospace; width: 100%; max-width: 80mm; margin: 0 auto; text-align: center; color: #000; font-size: 11px; line-height: 1.3;">
        <div style="font-size: 14px; font-weight: bold; letter-spacing: 1px;">PRESTIGE LAUNDRY</div>
        <div style="font-size: 10px;">Self-Service & Express Laundry</div>
        <div style="font-size: 9px;">Jl. Melati Raya No. 45, Jakarta</div>
        <div style="font-size: 9px;">WhatsApp: 0812-9876-5432</div>
        <div style="border-top: 1px dashed #000; margin: 6px 0;"></div>
        
        <div style="text-align: left; font-size: 10px;">
          <div style="display: flex; justify-content: space-between;"><span>No. Transaksi:</span><span style="font-weight: bold; font-family: monospace;">${tx.transaction_code}</span></div>
          <div style="display: flex; justify-content: space-between;"><span>Tanggal:</span><span>${formatWIB(tx.created_at)}</span></div>
          <div style="display: flex; justify-content: space-between;"><span>Pelanggan:</span><span style="font-weight: bold;">${tx.customer_name}</span></div>
          <div style="display: flex; justify-content: space-between;"><span>No. HP:</span><span>${tx.customer_phone || '-'}</span></div>
          <div style="display: flex; justify-content: space-between;"><span>Kasir:</span><span>${tx.staff_name || 'Kasir'}</span></div>
          ${tx.shelf_number ? `<div style="display: flex; justify-content: space-between; font-weight: bold;"><span>Lokasi Rak:</span><span>${tx.shelf_number}</span></div>` : ''}
        </div>

        <div style="border-top: 1px dashed #000; margin: 6px 0;"></div>

        <div style="text-align: left; font-size: 10px;">
          <div style="font-weight: bold;">${tx.service_name}</div>
          <div style="display: flex; justify-content: space-between;">
            <span>Mesin: ${tx.machine_code || '-'} (${tx.weight_kg} kg)</span>
            <span style="font-weight: bold;">${formatRupiah(tx.total_cost)}</span>
          </div>
        </div>

        ${tx.notes ? `
          <div style="border-top: 1px dashed #000; margin: 6px 0;"></div>
          <div style="text-align: left; font-size: 9px;">
            <b>Catatan Khusus:</b> ${tx.notes}
          </div>
        ` : ''}

        <div style="border-top: 1px dashed #000; margin: 6px 0;"></div>

        <div style="display: flex; justify-content: space-between; font-size: 12px; font-weight: bold;">
          <span>TOTAL BIAYA:</span>
          <span>${formatRupiah(tx.total_cost)}</span>
        </div>
        <div style="text-align: left; font-size: 9px; margin-top: 2px;">Pembayaran: <b>${payStatusStr} (${payMethodStr})</b></div>

        <div style="margin: 8px 0; text-align: center;">
          <div style="font-size: 9px; font-weight: bold; margin-bottom: 2px;">KODE QR PENGAMBILAN:</div>
          <img src="${qrUrl}" alt="QR" style="width: 120px; height: 120px; margin: 0 auto; display: block;" />
          <div style="font-family: monospace; font-size: 11px; font-weight: bold; margin-top: 2px;">${tx.transaction_code}</div>
        </div>

        <div style="border: 1px solid #000; padding: 4px; margin: 6px 0;">
          <div style="font-size: 9px; font-weight: bold;">ESTIMASI SELESAI:</div>
          <div style="font-size: 11px; font-weight: bold;">${formatWIB(tx.estimated_completion_time)}</div>
        </div>

        <div style="font-size: 9px; margin-top: 6px; line-height: 1.2;">
          Bawa struk atau tunjukkan Kode QR ini saat mengambil pakaian.<br>
          Terima kasih!
        </div>
      </div>
    `;

    // Wait 300ms for QR image to buffer, then trigger print
    setTimeout(() => {
      window.print();
    }, 300);
  } catch (e) {
    alert('Gagal memproses cetak nota: ' + e.message);
  }
}

// Print compact sticker label for laundry basket/bag/hanger
async function printOrderQRLabel(txId) {
  try {
    const tx = await apiRequest(`/api/transactions/${txId}`);
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(tx.transaction_code)}`;
    const printArea = document.getElementById('print-area');

    if (!printArea) {
      window.print();
      return;
    }

    printArea.innerHTML = `
      <div style="font-family: 'Courier New', Courier, monospace; width: 100%; max-width: 60mm; margin: 0 auto; text-align: center; color: #000; padding: 6px; border: 2px solid #000; border-radius: 6px;">
        <div style="font-size: 11px; font-weight: bold; letter-spacing: 0.5px;">PRESTIGE LAUNDRY</div>
        <div style="font-size: 8px; margin-bottom: 4px;">LABEL KERANJANG CUCIAN</div>
        
        <img src="${qrUrl}" alt="QR" style="width: 110px; height: 110px; margin: 0 auto; display: block;" />
        
        <div style="font-family: monospace; font-size: 12px; font-weight: bold; margin: 3px 0;">${tx.transaction_code}</div>
        
        <div style="text-align: left; font-size: 9px; border-top: 1px dashed #000; padding-top: 3px; margin-top: 3px; line-height: 1.3;">
          <div><b>Pelanggan:</b> ${tx.customer_name}</div>
          <div><b>Layanan:</b> ${tx.service_name} (${tx.weight_kg}kg)</div>
          <div><b>Mesin:</b> ${tx.machine_code || '-'}</div>
          ${tx.shelf_number ? `<div><b>Lokasi Rak:</b> ${tx.shelf_number}</div>` : ''}
          ${tx.notes ? `<div><b>Catatan:</b> ${tx.notes}</div>` : ''}
          <div><b>Est:</b> ${formatWIB(tx.estimated_completion_time).split(',')[1] || tx.estimated_completion_time}</div>
        </div>
      </div>
    `;

    setTimeout(() => {
      window.print();
    }, 300);
  } catch (e) {
    alert('Gagal memproses cetak stiker: ' + e.message);
  }
}


// 2. Add Customer Modal
function openAddCustomerModal() {
  const html = `
    <h3 class="text-sm font-bold text-slate-900 mb-3">Tambah Pelanggan Baru</h3>
    <form onsubmit="handleAddCustomerSubmit(event)" class="space-y-3 text-xs">
      <div>
        <label class="block font-semibold text-slate-700 mb-1">Nama Lengkap <span class="text-rose-500">*</span></label>
        <input type="text" id="modal-cust-name" required placeholder="Nama Pelanggan" class="w-full p-2 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500">
      </div>
      <div>
        <label class="block font-semibold text-slate-700 mb-1">Nomor WhatsApp / HP <span class="text-rose-500">*</span></label>
        <input type="tel" id="modal-cust-phone" required placeholder="0812xxxxxxxx" class="w-full p-2 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500">
      </div>
      <div>
        <label class="block font-semibold text-slate-700 mb-1">Email (Opsional)</label>
        <input type="email" id="modal-cust-email" placeholder="nama@email.com" class="w-full p-2 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500">
      </div>
      <div>
        <label class="block font-semibold text-slate-700 mb-1">Kata Sandi (Password) <span class="text-rose-500">*</span></label>
        <input type="password" id="modal-cust-password" required placeholder="Minimal 6 karakter" class="w-full p-2 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500">
      </div>
      <button type="submit" class="w-full py-2 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-xl shadow transition">
        Simpan Pelanggan
      </button>
    </form>
  `;
  openModal(html);
}

async function handleAddCustomerSubmit(event) {
  event.preventDefault();
  const name = document.getElementById('modal-cust-name').value.trim();
  const phone = document.getElementById('modal-cust-phone').value.trim();
  const email = document.getElementById('modal-cust-email').value.trim() || null;
  const password = document.getElementById('modal-cust-password').value;

  try {
    await apiRequest('/api/customers', 'POST', { name, phone, email, password: password || ('cust' + phone.slice(-4)) });
    closeModal();
    alert('Pelanggan berhasil ditambahkan!');
    if (state.currentScreen === 'new-transaction' || state.currentScreen === 'customers') {
      navigateTo(state.currentScreen, state.currentSubTab || null, false);
    }
  } catch (e) {
    alert('Gagal menambah pelanggan: ' + e.message);
  }
}

// 3. Add Machine Modal
function openAddMachineModal() {
  const html = `
    <h3 class="text-sm font-bold text-slate-900 mb-3">Tambah Mesin Laundry Baru</h3>
    <form onsubmit="handleAddMachineSubmit(event)" class="space-y-3 text-xs">
      <div>
        <label class="block font-semibold text-slate-700 mb-1">Kode Mesin (Unik)</label>
        <input type="text" id="modal-m-code" required placeholder="Contoh: WS-04, DR-04" class="w-full p-2 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500 font-mono uppercase">
      </div>
      <div>
        <label class="block font-semibold text-slate-700 mb-1">Nama Mesin</label>
        <input type="text" id="modal-m-name" required placeholder="Mesin Cuci LG Commercial 04" class="w-full p-2 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500">
      </div>
      <div class="grid grid-cols-2 gap-2">
        <div>
          <label class="block font-semibold text-slate-700 mb-1">Tipe Mesin</label>
          <select id="modal-m-type" class="w-full p-2 border border-slate-200 rounded-xl outline-none">
            <option value="washer">Mesin Cuci (Washer)</option>
            <option value="dryer">Pengering (Dryer)</option>
            <option value="washer_dryer">Cuci & Kering (All in 1)</option>
          </select>
        </div>
        <div>
          <label class="block font-semibold text-slate-700 mb-1">Kapasitas (Kg)</label>
          <input type="number" step="0.5" id="modal-m-cap" value="10.5" class="w-full p-2 border border-slate-200 rounded-xl outline-none">
        </div>
      </div>
      <div>
        <label class="block font-semibold text-slate-700 mb-1">Waktu Ideal / Standar Maintenance (Jam) <span class="text-rose-500">*</span></label>
        <input type="number" step="1" id="modal-m-std-hours" value="500" required placeholder="Contoh: 500 Jam" class="w-full p-2 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500 font-semibold">
        <p class="text-[10px] text-slate-400 mt-1">Sistem otomatis menghitung jadwal maintenance 1 hari setelah pemakaian mencapai 80% dari jam ini.</p>
      </div>
      <button type="submit" class="w-full py-2 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-xl shadow transition">
        Simpan Mesin
      </button>
    </form>
  `;
  openModal(html);
}

async function handleAddMachineSubmit(event) {
  event.preventDefault();
  const code = document.getElementById('modal-m-code').value.trim();
  const name = document.getElementById('modal-m-name').value.trim();
  const type = document.getElementById('modal-m-type').value;
  const cap = parseFloat(document.getElementById('modal-m-cap').value);
  const stdHours = parseFloat(document.getElementById('modal-m-std-hours').value) || 500;

  try {
    await apiRequest('/api/machines', 'POST', {
      machine_code: code,
      name: name,
      machine_type: type,
      capacity_kg: cap,
      standard_maintenance_hours: stdHours,
      status: 'available'
    });
    closeModal();
    alert('Mesin berhasil ditambahkan!');
    navigateTo('machines', null, false);
  } catch (e) {
    alert('Gagal menambah mesin: ' + e.message);
  }
}

// Edit Machine Modal (Owner)
async function openEditMachineModal(machineId) {
  try {
    const machines = await apiRequest('/api/machines');
    const m = machines.find(item => item.id === machineId);
    if (!m) {
      alert('Data mesin tidak ditemukan.');
      return;
    }
    const html = `
      <h3 class="text-sm font-bold text-slate-900 mb-3">Ubah Data Mesin</h3>
      <form onsubmit="handleEditMachineSubmit(event, ${m.id})" class="space-y-3 text-xs">
        <div>
          <label class="block font-semibold text-slate-700 mb-1">Kode Mesin</label>
          <input type="text" id="modal-edit-m-code" value="${m.machine_code}" disabled class="w-full p-2 border border-slate-200 rounded-xl bg-slate-100 font-mono text-slate-500">
        </div>
        <div>
          <label class="block font-semibold text-slate-700 mb-1">Nama Mesin</label>
          <input type="text" id="modal-edit-m-name" required value="${m.name}" class="w-full p-2 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500">
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Tipe Mesin</label>
            <select id="modal-edit-m-type" class="w-full p-2 border border-slate-200 rounded-xl outline-none">
              <option value="washer" ${m.machine_type === 'washer' ? 'selected' : ''}>Mesin Cuci (Washer)</option>
              <option value="dryer" ${m.machine_type === 'dryer' ? 'selected' : ''}>Pengering (Dryer)</option>
              <option value="washer_dryer" ${m.machine_type === 'washer_dryer' ? 'selected' : ''}>Cuci & Kering (All in 1)</option>
            </select>
          </div>
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Kapasitas (Kg)</label>
            <input type="number" step="0.5" id="modal-edit-m-cap" value="${m.capacity_kg}" class="w-full p-2 border border-slate-200 rounded-xl outline-none">
          </div>
        </div>
        <div>
          <label class="block font-semibold text-slate-700 mb-1">Waktu Ideal / Standar Maintenance (Jam) <span class="text-rose-500">*</span></label>
          <input type="number" step="1" id="modal-edit-m-std-hours" value="${m.standard_maintenance_hours || 500}" required class="w-full p-2 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500 font-semibold">
          <p class="text-[10px] text-slate-400 mt-1">Sistem otomatis menghitung jadwal maintenance 1 hari setelah pemakaian mencapai 80% dari jam ini.</p>
        </div>
        <div class="flex space-x-2 pt-2">
          <button type="button" onclick="closeModal()" class="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition">Batal</button>
          <button type="submit" class="flex-1 py-2 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-xl shadow transition">Simpan Perubahan</button>
        </div>
      </form>
    `;
    openModal(html);
  } catch (e) {
    alert('Gagal membuka form edit mesin: ' + e.message);
  }
}

async function handleEditMachineSubmit(event, machineId) {
  event.preventDefault();
  const name = document.getElementById('modal-edit-m-name').value.trim();
  const type = document.getElementById('modal-edit-m-type').value;
  const cap = parseFloat(document.getElementById('modal-edit-m-cap').value);
  const stdHours = parseFloat(document.getElementById('modal-edit-m-std-hours').value) || 500;
  try {
    await apiRequest(`/api/machines/${machineId}`, 'PUT', {
      name: name,
      machine_type: type,
      capacity_kg: cap,
      standard_maintenance_hours: stdHours
    });
    closeModal();
    alert('Data mesin berhasil diperbarui!');
    navigateTo('machines', null, false);
  } catch (e) {
    alert('Gagal memperbarui mesin: ' + e.message);
  }
}

async function deleteMachine(machineId, machineName) {
  if (!confirm(`Apakah Anda yakin ingin menghapus mesin ${machineName || ''}? Data mesin akan dihapus dari sistem.`)) {
    return;
  }
  try {
    await apiRequest(`/api/machines/${machineId}`, 'DELETE');
    alert('Mesin berhasil dihapus!');
    navigateTo('machines', null, false);
  } catch (e) {
    alert('Gagal menghapus mesin: ' + e.message);
  }
}

async function deleteService(serviceId, serviceName) {
  if (state.user && state.user.role !== 'owner') {
    alert('Hanya Pemilik (Owner) yang berwenang menghapus paket layanan.');
    return;
  }
  if (!confirm(`Apakah Anda yakin ingin menghapus layanan "${serviceName || ''}"? Layanan ini tidak akan muncul lagi pada katalog pemesanan.`)) {
    return;
  }
  try {
    await apiRequest(`/api/services/${serviceId}`, 'DELETE');
    alert('Layanan berhasil dihapus!');
    navigateTo('services', null, false);
  } catch (e) {
    alert('Gagal menghapus layanan: ' + e.message);
  }
}

async function completeMachineMaintenance(machineId) {
  if (state.user && state.user.role !== 'owner') {
    alert('Hanya Pemilik (Owner) atau Teknisi yang berwenang menyelesaikan servis mesin.');
    return;
  }
  try {
    await apiRequest(`/api/machines/${machineId}/complete_maintenance`, 'POST');
    alert('Servis selesai! Mesin kini kembali berstatus Tersedia.');
    if (['dashboard', 'machines'].includes(state.currentScreen)) {
      navigateTo(state.currentScreen, null, false);
    }
  } catch (e) {
    alert('Gagal menyelesaikan servis: ' + e.message);
  }
}

async function changeMachineStatus(machineId, status) {
  if (status === 'available') {
    return completeMachineMaintenance(machineId);
  }
  return quickSetMachineStatus(machineId, status);
}

/// 4. Tracking Pipeline Preset & Preview Helpers
function applyTrackingPreset(preset, prefix) {
  const chkMachine = document.getElementById(`${prefix}-step-machine`);
  const chkWash = document.getElementById(`${prefix}-step-washing`);
  const chkDry = document.getElementById(`${prefix}-step-drying`);
  const chkFold = document.getElementById(`${prefix}-step-completed`);

  const procCuci = document.getElementById(`${prefix === 'add' ? 'proc-cuci' : 'edit-proc-cuci'}`);
  const procKering = document.getElementById(`${prefix === 'add' ? 'proc-kering' : 'edit-proc-kering'}`);
  const procSetrika = document.getElementById(`${prefix === 'add' ? 'proc-setrika' : 'edit-proc-setrika'}`);
  const procLipat = document.getElementById(`${prefix === 'add' ? 'proc-lipat' : 'edit-proc-lipat'}`);

  if (preset === 'komplit') {
    if (chkMachine) chkMachine.checked = true;
    if (chkWash) chkWash.checked = true;
    if (chkDry) chkDry.checked = true;
    if (chkFold) chkFold.checked = true;

    if (procCuci) procCuci.checked = true;
    if (procKering) procKering.checked = true;
    if (procSetrika) procSetrika.checked = true;
    if (procLipat) procLipat.checked = true;
  } else if (preset === 'wash_only') {
    if (chkMachine) chkMachine.checked = true;
    if (chkWash) chkWash.checked = true;
    if (chkDry) chkDry.checked = false;
    if (chkFold) chkFold.checked = false;

    if (procCuci) procCuci.checked = true;
    if (procKering) procKering.checked = false;
    if (procSetrika) procSetrika.checked = false;
    if (procLipat) procLipat.checked = false;
  } else if (preset === 'dry_only') {
    if (chkMachine) chkMachine.checked = true;
    if (chkWash) chkWash.checked = false;
    if (chkDry) chkDry.checked = true;
    if (chkFold) chkFold.checked = false;

    if (procCuci) procCuci.checked = false;
    if (procKering) procKering.checked = true;
    if (procSetrika) procSetrika.checked = false;
    if (procLipat) procLipat.checked = false;
  } else if (preset === 'iron_only') {
    if (chkMachine) chkMachine.checked = false;
    if (chkWash) chkWash.checked = false;
    if (chkDry) chkDry.checked = false;
    if (chkFold) chkFold.checked = true;

    if (procCuci) procCuci.checked = false;
    if (procKering) procKering.checked = false;
    if (procSetrika) procSetrika.checked = true;
    if (procLipat) procLipat.checked = true;
  }
  renderTrackingModalPreview(prefix);
}

function renderTrackingModalPreview(prefix) {
  const container = document.getElementById(`${prefix}-tracking-preview`);
  if (!container) return;

  const chkMachine = document.getElementById(`${prefix}-step-machine`)?.checked;
  const chkWash = document.getElementById(`${prefix}-step-washing`)?.checked;
  const chkDry = document.getElementById(`${prefix}-step-drying`)?.checked;
  const chkFold = document.getElementById(`${prefix}-step-completed`)?.checked;

  const steps = [
    { label: 'Antre', icon: 'fa-hourglass-start' }
  ];
  if (chkMachine) steps.push({ label: 'Masuk Mesin', icon: 'fa-gears' });
  if (chkWash) steps.push({ label: 'Cuci', icon: 'fa-soap' });
  if (chkDry) steps.push({ label: 'Kering', icon: 'fa-wind' });
  if (chkFold) steps.push({ label: 'Lipat', icon: 'fa-shirt' });
  steps.push({ label: 'Siap Ambil', icon: 'fa-bag-shopping' });
  steps.push({ label: 'Selesai', icon: 'fa-circle-check' });

  container.innerHTML = steps.map((st, i, arr) => `
    <span class="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded-md bg-white border border-slate-200 text-slate-800 text-[10px] font-bold shadow-2xs">
      <i class="fa-solid ${st.icon} text-[8px] text-brand-600"></i>
      <span>${st.label}</span>
    </span>
    ${i < arr.length - 1 ? '<i class="fa-solid fa-arrow-right text-[8px] text-slate-400"></i>' : ''}
  `).join('');
}

window.applyTrackingPreset = applyTrackingPreset;
window.renderTrackingModalPreview = renderTrackingModalPreview;

// Add Service Modal with Custom Tracking Pipeline
function openAddServiceModal() {
  const html = `
    <div class="space-y-3 text-xs text-slate-800 max-h-[85vh] overflow-y-auto pr-1">
      <div class="flex items-center space-x-2 border-b border-slate-100 pb-2">
        <div class="w-8 h-8 rounded-xl bg-brand-100 text-brand-700 flex items-center justify-center font-bold">
          <i class="fa-solid fa-layer-group"></i>
        </div>
        <div>
          <h3 class="text-sm font-bold text-slate-900">Tambah Paket Layanan Baru</h3>
          <p class="text-[10px] text-slate-500">Atur tarif, durasi, dan kustom alur tracking transaksi</p>
        </div>
      </div>

      <form onsubmit="handleAddServiceSubmit(event)" class="space-y-3">
        <div>
          <label class="block font-semibold text-slate-700 mb-1">Kode Layanan (Unik) <span class="text-rose-500">*</span></label>
          <input type="text" id="modal-s-code" required placeholder="Contoh: SRV-EXP" class="w-full p-2 border border-slate-200 rounded-xl outline-none uppercase font-mono font-bold">
        </div>
        <div>
          <label class="block font-semibold text-slate-700 mb-1">Nama Layanan <span class="text-rose-500">*</span></label>
          <input type="text" id="modal-s-name" required placeholder="Contoh: Cuci Komplit Kilat 2 Jam" class="w-full p-2 border border-slate-200 rounded-xl outline-none">
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Durasi Standar</label>
            <div class="flex space-x-1.5">
              <input type="number" id="modal-s-dur-val" value="60" min="1" class="w-2/3 p-2 border border-slate-200 rounded-xl outline-none font-bold">
              <select id="modal-s-dur-unit" class="w-1/3 p-2 border border-slate-200 rounded-xl outline-none bg-white text-xs font-semibold">
                <option value="minutes" selected>Menit</option>
                <option value="hours">Jam</option>
                <option value="days">Hari</option>
              </select>
            </div>
          </div>
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Harga (Rp) <span class="text-rose-500">*</span></label>
            <input type="number" id="modal-s-price" value="25000" step="500" class="w-full p-2 border border-slate-200 rounded-xl outline-none font-bold">
          </div>
        </div>
        <div>
          <label class="block font-semibold text-slate-700 mb-1">Unit Perhitungan</label>
          <select id="modal-s-unit" class="w-full p-2 border border-slate-200 rounded-xl outline-none">
            <option value="per_load">Per Load / Per Siklus Mesin</option>
            <option value="per_kg">Per Kilogram (Kg)</option>
          </select>
        </div>

        <!-- Custom Tracking Steps Configuration -->
        <div class="p-3 bg-brand-50/50 border border-brand-200 rounded-2xl space-y-2.5">
          <div class="flex items-center justify-between">
            <label class="block font-bold text-slate-900 flex items-center space-x-1.5">
              <i class="fa-solid fa-route text-brand-600"></i>
              <span>Kustom Alur Pelacakan (Tracking Pipeline):</span>
            </label>
          </div>

          <!-- Fast Presets -->
          <div class="flex items-center flex-wrap gap-1">
            <span class="text-[10px] text-slate-500 font-semibold mr-1">Preset:</span>
            <button type="button" onclick="applyTrackingPreset('komplit', 'add')" class="px-2 py-0.5 bg-white hover:bg-brand-50 hover:text-brand-700 border border-slate-200 rounded-lg text-[10px] font-bold transition">
              🫧 Cuci & Kering
            </button>
            <button type="button" onclick="applyTrackingPreset('wash_only', 'add')" class="px-2 py-0.5 bg-white hover:bg-blue-50 hover:text-blue-700 border border-slate-200 rounded-lg text-[10px] font-bold transition">
              💧 Cuci Saja
            </button>
            <button type="button" onclick="applyTrackingPreset('dry_only', 'add')" class="px-2 py-0.5 bg-white hover:bg-orange-50 hover:text-orange-700 border border-slate-200 rounded-lg text-[10px] font-bold transition">
              💨 Kering Saja
            </button>
            <button type="button" onclick="applyTrackingPreset('iron_only', 'add')" class="px-2 py-0.5 bg-white hover:bg-purple-50 hover:text-purple-700 border border-slate-200 rounded-lg text-[10px] font-bold transition">
              👔 Setrika Saja
            </button>
          </div>

          <!-- Step Checkboxes -->
          <div class="grid grid-cols-2 gap-2 bg-white p-2.5 rounded-xl border border-brand-100 text-[11px]">
            <label class="flex items-center space-x-2 text-slate-400 cursor-not-allowed">
              <input type="checkbox" checked disabled class="w-4 h-4 rounded text-brand-600">
              <span class="font-bold text-slate-700">1. Antre (Wajib)</span>
            </label>
            <label class="flex items-center space-x-2 cursor-pointer text-slate-700">
              <input type="checkbox" id="add-step-machine" checked onchange="renderTrackingModalPreview('add')" class="w-4 h-4 rounded text-brand-600">
              <span class="font-semibold">2. Masuk Mesin</span>
            </label>
            <label class="flex items-center space-x-2 cursor-pointer text-slate-700">
              <input type="checkbox" id="add-step-washing" checked onchange="renderTrackingModalPreview('add')" class="w-4 h-4 rounded text-brand-600">
              <span class="font-semibold">3. Cuci (Washing)</span>
            </label>
            <label class="flex items-center space-x-2 cursor-pointer text-slate-700">
              <input type="checkbox" id="add-step-drying" checked onchange="renderTrackingModalPreview('add')" class="w-4 h-4 rounded text-brand-600">
              <span class="font-semibold">4. Kering (Drying)</span>
            </label>
            <label class="flex items-center space-x-2 cursor-pointer text-slate-700">
              <input type="checkbox" id="add-step-completed" checked onchange="renderTrackingModalPreview('add')" class="w-4 h-4 rounded text-brand-600">
              <span class="font-semibold">5. Setrika / Lipat</span>
            </label>
            <label class="flex items-center space-x-2 text-slate-400 cursor-not-allowed">
              <input type="checkbox" checked disabled class="w-4 h-4 rounded text-brand-600">
              <span class="font-bold text-slate-700">6. Siap Ambil (Wajib)</span>
            </label>
          </div>

          <!-- Live Step Flow Preview -->
          <div class="space-y-1">
            <span class="text-[10px] font-bold text-slate-600">Alur yang Ditampilkan ke Pelanggan & Staf:</span>
            <div id="add-tracking-preview" class="p-2 bg-slate-100 rounded-xl flex items-center flex-wrap gap-1 min-h-[32px]">
              <!-- Populated dynamically -->
            </div>
          </div>
        </div>

        <!-- Granular Process Time Configuration -->
        <div class="p-3 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
          <label class="block font-bold text-slate-800">Kebijakan Durasi Pengerjaan Internal (Estimasi):</label>
          <div class="grid grid-cols-2 gap-2">
            <label class="flex items-center space-x-2 cursor-pointer text-slate-700">
              <input type="checkbox" id="proc-cuci" checked class="w-4 h-4 text-brand-600 rounded">
              <span>🫧 Cuci</span>
            </label>
            <label class="flex items-center space-x-2 cursor-pointer text-slate-700">
              <input type="checkbox" id="proc-kering" checked class="w-4 h-4 text-brand-600 rounded">
              <span>💨 Kering</span>
            </label>
            <label class="flex items-center space-x-2 cursor-pointer text-slate-700">
              <input type="checkbox" id="proc-setrika" checked class="w-4 h-4 text-brand-600 rounded">
              <span>👔 Setrika Uap</span>
            </label>
            <label class="flex items-center space-x-2 cursor-pointer text-slate-700">
              <input type="checkbox" id="proc-lipat" checked class="w-4 h-4 text-brand-600 rounded">
              <span>📦 Lipat Rapi</span>
            </label>
          </div>

          <div class="pt-2 border-t border-slate-200 grid grid-cols-2 gap-2 text-[11px]">
            <div>
              <label class="block text-slate-600">Waktu Cuci (Mnt)</label>
              <input type="number" id="modal-p-cuci" value="45" min="0" max="180" class="w-full p-1.5 border border-slate-200 rounded-lg bg-white">
            </div>
            <div>
              <label class="block text-slate-600">Waktu Kering (Mnt)</label>
              <input type="number" id="modal-p-kering" value="45" min="0" max="180" class="w-full p-1.5 border border-slate-200 rounded-lg bg-white">
            </div>
            <div>
              <label class="block text-slate-600">Setrika (Mnt/Kg)</label>
              <input type="number" id="modal-p-setrika" value="15" min="0" max="60" class="w-full p-1.5 border border-slate-200 rounded-lg bg-white">
            </div>
            <div>
              <label class="block text-slate-600">Lipat (Mnt/Kg)</label>
              <input type="number" id="modal-p-lipat" value="5" min="0" max="30" class="w-full p-1.5 border border-slate-200 rounded-lg bg-white">
            </div>
          </div>
        </div>

        <div>
          <label class="block font-semibold text-slate-700 mb-1">Deskripsi Singkat</label>
          <input type="text" id="modal-s-desc" placeholder="Contoh: Paket hemat higienis dengan pewangi premium..." class="w-full p-2 border border-slate-200 rounded-xl outline-none">
        </div>
        <div class="pt-2 flex items-center space-x-2">
          <button type="submit" class="flex-1 py-2.5 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-xl shadow-md transition">
            Simpan Layanan
          </button>
          <button type="button" onclick="closeModal()" class="px-4 py-2.5 border border-slate-200 rounded-xl font-bold text-slate-600 hover:bg-slate-50">
            Batal
          </button>
        </div>
      </form>
    </div>
  `;
  openModal(html);
  setTimeout(() => renderTrackingModalPreview('add'), 50);
}

async function handleAddServiceSubmit(event) {
  event.preventDefault();
  const code = document.getElementById('modal-s-code').value.trim();
  const name = document.getElementById('modal-s-name').value.trim();
  const durVal = parseFloat(document.getElementById('modal-s-dur-val').value) || 0;
  const durUnit = document.getElementById('modal-s-dur-unit').value;
  let dur = Math.round(durVal);
  if (durUnit === 'hours') dur = Math.round(durVal * 60);
  else if (durUnit === 'days') dur = Math.round(durVal * 1440);

  const price = parseFloat(document.getElementById('modal-s-price').value);
  const unit = document.getElementById('modal-s-unit').value;
  const desc = document.getElementById('modal-s-desc').value.trim() || null;

  // Custom Tracking Steps
  const steps = ['Waiting'];
  if (document.getElementById('add-step-machine')?.checked) steps.push('Machine Assigned');
  if (document.getElementById('add-step-washing')?.checked) steps.push('Washing');
  if (document.getElementById('add-step-drying')?.checked) steps.push('Drying');
  if (document.getElementById('add-step-completed')?.checked) steps.push('Completed');
  steps.push('Ready for Pickup');
  steps.push('Picked Up');

  const trackingStepsJson = JSON.stringify(steps);
  let sType = 'wash_and_dry';
  if (steps.includes('Washing') && !steps.includes('Drying')) sType = 'wash_only';
  else if (!steps.includes('Washing') && steps.includes('Drying')) sType = 'dry_only';

  const procs = [];
  if (document.getElementById('proc-cuci')?.checked) procs.push('cuci');
  if (document.getElementById('proc-kering')?.checked) procs.push('kering');
  if (document.getElementById('proc-setrika')?.checked) procs.push('setrika');
  if (document.getElementById('proc-lipat')?.checked) procs.push('lipat');
  const procStr = procs.length > 0 ? procs.join(',') : 'cuci,kering,setrika,lipat';

  const tCuci = parseInt(document.getElementById('modal-p-cuci')?.value || '45');
  const tKering = parseInt(document.getElementById('modal-p-kering')?.value || '45');
  const tSetrika = parseInt(document.getElementById('modal-p-setrika')?.value || '15');
  const tLipat = parseInt(document.getElementById('modal-p-lipat')?.value || '5');

  try {
    await apiRequest('/api/services', 'POST', {
      service_code: code,
      name: name,
      duration_minutes: dur,
      price: price,
      price_unit: unit,
      service_type: sType,
      tracking_steps: trackingStepsJson,
      processes: procStr,
      process_time_cuci: tCuci,
      process_time_kering: tKering,
      process_time_setrika_per_kg: tSetrika,
      process_time_lipat_per_kg: tLipat,
      description: desc
    });
    closeModal();
    alert('Layanan berhasil ditambahkan!');
    navigateTo('services', null, false);
  } catch (e) {
    alert('Gagal membuat layanan: ' + e.message);
  }
}

// Edit Service Modal (Owner)
async function openEditServiceModal(serviceId) {
  try {
    const services = await apiRequest('/api/services');
    const service = services.find(s => s.id === serviceId);
    if (!service) {
      alert('Layanan tidak ditemukan.');
      return;
    }

    const procs = (service.processes || 'cuci,kering,setrika,lipat').split(',').map(p => p.trim());

    // Parse existing tracking steps or fallback
    let currentSteps = [];
    if (service.tracking_steps) {
      try {
        const raw = typeof service.tracking_steps === 'string' ? JSON.parse(service.tracking_steps) : service.tracking_steps;
        if (Array.isArray(raw)) {
          currentSteps = raw.map(s => typeof s === 'string' ? s : s.key);
        }
      } catch (e) {}
    }
    if (currentSteps.length === 0) {
      if (service.service_type === 'wash_only') {
        currentSteps = ['Waiting', 'Machine Assigned', 'Washing', 'Completed', 'Ready for Pickup', 'Picked Up'];
      } else if (service.service_type === 'dry_only') {
        currentSteps = ['Waiting', 'Machine Assigned', 'Drying', 'Completed', 'Ready for Pickup', 'Picked Up'];
      } else {
        currentSteps = ['Waiting', 'Machine Assigned', 'Washing', 'Drying', 'Completed', 'Ready for Pickup', 'Picked Up'];
      }
    }

    let durVal = service.duration_minutes || 60;
    let durUnit = 'minutes';
    if (durVal >= 1440 && durVal % 1440 === 0) {
      durVal = durVal / 1440;
      durUnit = 'days';
    } else if (durVal >= 60 && durVal % 60 === 0) {
      durVal = durVal / 60;
      durUnit = 'hours';
    }

    const html = `
      <div class="space-y-3 text-xs text-slate-800 max-h-[85vh] overflow-y-auto pr-1">
        <div class="flex items-center space-x-2 border-b border-slate-100 pb-2">
          <div class="w-8 h-8 rounded-xl bg-brand-100 text-brand-700 flex items-center justify-center font-bold">
            <i class="fa-solid fa-shirt"></i>
          </div>
          <div>
            <h3 class="text-sm font-bold text-slate-900">Ubah Kebijakan Layanan</h3>
            <p class="text-[10px] text-slate-500">Perbarui tarif, durasi, dan kustom alur tracking</p>
          </div>
        </div>

        <form onsubmit="handleEditServiceSubmit(event, ${service.id})" class="space-y-3">
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Nama Layanan <span class="text-rose-500">*</span></label>
            <input type="text" id="modal-edit-s-name" value="${service.name || ''}" required class="w-full p-2 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500 font-bold">
          </div>
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Durasi Standar</label>
              <div class="flex space-x-1.5">
                <input type="number" id="modal-edit-s-dur-val" value="${durVal}" min="1" class="w-2/3 p-2 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500 font-bold">
                <select id="modal-edit-s-dur-unit" class="w-1/3 p-2 border border-slate-200 rounded-xl outline-none bg-white text-xs font-semibold">
                  <option value="minutes" ${durUnit === 'minutes' ? 'selected' : ''}>Menit</option>
                  <option value="hours" ${durUnit === 'hours' ? 'selected' : ''}>Jam</option>
                  <option value="days" ${durUnit === 'days' ? 'selected' : ''}>Hari</option>
                </select>
              </div>
            </div>
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Harga (Rp) <span class="text-rose-500">*</span></label>
              <input type="number" id="modal-edit-s-price" value="${service.price || 0}" step="500" class="w-full p-2 border border-slate-200 rounded-xl outline-none font-bold">
            </div>
          </div>
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Unit Perhitungan</label>
            <select id="modal-edit-s-unit" class="w-full p-2 border border-slate-200 rounded-xl outline-none">
              <option value="per_load" ${service.price_unit === 'per_load' ? 'selected' : ''}>Per Load / Per Siklus Mesin</option>
              <option value="per_kg" ${service.price_unit === 'per_kg' ? 'selected' : ''}>Per Kilogram (Kg)</option>
            </select>
          </div>

          <!-- Custom Tracking Steps Configuration -->
          <div class="p-3 bg-brand-50/50 border border-brand-200 rounded-2xl space-y-2.5">
            <div class="flex items-center justify-between">
              <label class="block font-bold text-slate-900 flex items-center space-x-1.5">
                <i class="fa-solid fa-route text-brand-600"></i>
                <span>Kustom Alur Pelacakan (Tracking Pipeline):</span>
              </label>
            </div>

            <!-- Fast Presets -->
            <div class="flex items-center flex-wrap gap-1">
              <span class="text-[10px] text-slate-500 font-semibold mr-1">Preset:</span>
              <button type="button" onclick="applyTrackingPreset('komplit', 'edit')" class="px-2 py-0.5 bg-white hover:bg-brand-50 hover:text-brand-700 border border-slate-200 rounded-lg text-[10px] font-bold transition">
                🫧 Cuci & Kering
              </button>
              <button type="button" onclick="applyTrackingPreset('wash_only', 'edit')" class="px-2 py-0.5 bg-white hover:bg-blue-50 hover:text-blue-700 border border-slate-200 rounded-lg text-[10px] font-bold transition">
                💧 Cuci Saja
              </button>
              <button type="button" onclick="applyTrackingPreset('dry_only', 'edit')" class="px-2 py-0.5 bg-white hover:bg-orange-50 hover:text-orange-700 border border-slate-200 rounded-lg text-[10px] font-bold transition">
                💨 Kering Saja
              </button>
              <button type="button" onclick="applyTrackingPreset('iron_only', 'edit')" class="px-2 py-0.5 bg-white hover:bg-purple-50 hover:text-purple-700 border border-slate-200 rounded-lg text-[10px] font-bold transition">
                👔 Setrika Saja
              </button>
            </div>

            <!-- Step Checkboxes -->
            <div class="grid grid-cols-2 gap-2 bg-white p-2.5 rounded-xl border border-brand-100 text-[11px]">
              <label class="flex items-center space-x-2 text-slate-400 cursor-not-allowed">
                <input type="checkbox" checked disabled class="w-4 h-4 rounded text-brand-600">
                <span class="font-bold text-slate-700">1. Antre (Wajib)</span>
              </label>
              <label class="flex items-center space-x-2 cursor-pointer text-slate-700">
                <input type="checkbox" id="edit-step-machine" ${currentSteps.includes('Machine Assigned') ? 'checked' : ''} onchange="renderTrackingModalPreview('edit')" class="w-4 h-4 rounded text-brand-600">
                <span class="font-semibold">2. Masuk Mesin</span>
              </label>
              <label class="flex items-center space-x-2 cursor-pointer text-slate-700">
                <input type="checkbox" id="edit-step-washing" ${currentSteps.includes('Washing') ? 'checked' : ''} onchange="renderTrackingModalPreview('edit')" class="w-4 h-4 rounded text-brand-600">
                <span class="font-semibold">3. Cuci (Washing)</span>
              </label>
              <label class="flex items-center space-x-2 cursor-pointer text-slate-700">
                <input type="checkbox" id="edit-step-drying" ${currentSteps.includes('Drying') ? 'checked' : ''} onchange="renderTrackingModalPreview('edit')" class="w-4 h-4 rounded text-brand-600">
                <span class="font-semibold">4. Kering (Drying)</span>
              </label>
              <label class="flex items-center space-x-2 cursor-pointer text-slate-700">
                <input type="checkbox" id="edit-step-completed" ${currentSteps.includes('Completed') ? 'checked' : ''} onchange="renderTrackingModalPreview('edit')" class="w-4 h-4 rounded text-brand-600">
                <span class="font-semibold">5. Setrika / Lipat</span>
              </label>
              <label class="flex items-center space-x-2 text-slate-400 cursor-not-allowed">
                <input type="checkbox" checked disabled class="w-4 h-4 rounded text-brand-600">
                <span class="font-bold text-slate-700">6. Siap Ambil (Wajib)</span>
              </label>
            </div>

            <!-- Live Step Flow Preview -->
            <div class="space-y-1">
              <span class="text-[10px] font-bold text-slate-600">Alur yang Ditampilkan ke Pelanggan & Staf:</span>
              <div id="edit-tracking-preview" class="p-2 bg-slate-100 rounded-xl flex items-center flex-wrap gap-1 min-h-[32px]">
                <!-- Populated dynamically -->
              </div>
            </div>
          </div>

          <!-- Process Policy Configuration -->
          <div class="p-3 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
            <label class="block font-bold text-slate-800">Kebijakan Durasi Pengerjaan Internal (Estimasi):</label>
            <div class="grid grid-cols-2 gap-2">
              <label class="flex items-center space-x-2 cursor-pointer text-slate-700">
                <input type="checkbox" id="edit-proc-cuci" ${procs.includes('cuci') ? 'checked' : ''} class="w-4 h-4 text-brand-600 rounded">
                <span>🫧 Cuci</span>
              </label>
              <label class="flex items-center space-x-2 cursor-pointer text-slate-700">
                <input type="checkbox" id="edit-proc-kering" ${procs.includes('kering') ? 'checked' : ''} class="w-4 h-4 text-brand-600 rounded">
                <span>💨 Kering</span>
              </label>
              <label class="flex items-center space-x-2 cursor-pointer text-slate-700">
                <input type="checkbox" id="edit-proc-setrika" ${procs.includes('setrika') ? 'checked' : ''} class="w-4 h-4 text-brand-600 rounded">
                <span>👔 Setrika Uap</span>
              </label>
              <label class="flex items-center space-x-2 cursor-pointer text-slate-700">
                <input type="checkbox" id="edit-proc-lipat" ${procs.includes('lipat') ? 'checked' : ''} class="w-4 h-4 text-brand-600 rounded">
                <span>📦 Lipat Rapi</span>
              </label>
            </div>

            <div class="pt-2 border-t border-slate-200 grid grid-cols-2 gap-2 text-[11px]">
              <div>
                <label class="block text-slate-600">Waktu Cuci (Mnt)</label>
                <input type="number" id="edit-p-cuci" value="${service.process_time_cuci ?? 45}" min="0" max="180" class="w-full p-1.5 border border-slate-200 rounded-lg bg-white">
              </div>
              <div>
                <label class="block text-slate-600">Waktu Kering (Mnt)</label>
                <input type="number" id="edit-p-kering" value="${service.process_time_kering ?? 45}" min="0" max="180" class="w-full p-1.5 border border-slate-200 rounded-lg bg-white">
              </div>
              <div>
                <label class="block text-slate-600">Setrika (Mnt/Kg)</label>
                <input type="number" id="edit-p-setrika" value="${service.process_time_setrika_per_kg ?? 15}" min="0" max="60" class="w-full p-1.5 border border-slate-200 rounded-lg bg-white">
              </div>
              <div>
                <label class="block text-slate-600">Lipat (Mnt/Kg)</label>
                <input type="number" id="edit-p-lipat" value="${service.process_time_lipat_per_kg ?? 5}" min="0" max="30" class="w-full p-1.5 border border-slate-200 rounded-lg bg-white">
              </div>
            </div>
          </div>

          <div>
            <label class="block font-semibold text-slate-700 mb-1">Deskripsi Layanan</label>
            <input type="text" id="modal-edit-s-desc" value="${service.description || ''}" class="w-full p-2 border border-slate-200 rounded-xl outline-none">
          </div>
          <div class="pt-2 flex items-center space-x-2">
            <button type="submit" class="flex-1 py-2.5 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-xl shadow-md transition">
              Simpan Perubahan
            </button>
            <button type="button" onclick="closeModal()" class="px-4 py-2.5 border border-slate-200 rounded-xl font-bold text-slate-600 hover:bg-slate-50">
              Batal
            </button>
          </div>
        </form>
      </div>
    `;
    openModal(html);
    setTimeout(() => renderTrackingModalPreview('edit'), 50);
  } catch (e) {
    alert('Gagal membuka form edit layanan: ' + e.message);
  }
}

async function handleEditServiceSubmit(event, serviceId) {
  event.preventDefault();
  const name = document.getElementById('modal-edit-s-name').value.trim();
  const durVal = parseFloat(document.getElementById('modal-edit-s-dur-val').value) || 0;
  const durUnit = document.getElementById('modal-edit-s-dur-unit').value;
  let dur = Math.round(durVal);
  if (durUnit === 'hours') dur = Math.round(durVal * 60);
  else if (durUnit === 'days') dur = Math.round(durVal * 1440);

  const price = parseFloat(document.getElementById('modal-edit-s-price').value);
  const unit = document.getElementById('modal-edit-s-unit').value;
  const desc = document.getElementById('modal-edit-s-desc').value.trim() || null;

  // Custom Tracking Steps
  const steps = ['Waiting'];
  if (document.getElementById('edit-step-machine')?.checked) steps.push('Machine Assigned');
  if (document.getElementById('edit-step-washing')?.checked) steps.push('Washing');
  if (document.getElementById('edit-step-drying')?.checked) steps.push('Drying');
  if (document.getElementById('edit-step-completed')?.checked) steps.push('Completed');
  steps.push('Ready for Pickup');
  steps.push('Picked Up');

  const trackingStepsJson = JSON.stringify(steps);
  let sType = 'wash_and_dry';
  if (steps.includes('Washing') && !steps.includes('Drying')) sType = 'wash_only';
  else if (!steps.includes('Washing') && steps.includes('Drying')) sType = 'dry_only';

  const procs = [];
  if (document.getElementById('edit-proc-cuci')?.checked) procs.push('cuci');
  if (document.getElementById('edit-proc-kering')?.checked) procs.push('kering');
  if (document.getElementById('edit-proc-setrika')?.checked) procs.push('setrika');
  if (document.getElementById('edit-proc-lipat')?.checked) procs.push('lipat');
  const procStr = procs.length > 0 ? procs.join(',') : 'cuci,kering,setrika,lipat';

  const tCuci = parseInt(document.getElementById('edit-p-cuci')?.value || '45');
  const tKering = parseInt(document.getElementById('edit-p-kering')?.value || '45');
  const tSetrika = parseInt(document.getElementById('edit-p-setrika')?.value || '15');
  const tLipat = parseInt(document.getElementById('edit-p-lipat')?.value || '5');

  try {
    await apiRequest(`/api/services/${serviceId}`, 'PUT', {
      name: name,
      duration_minutes: dur,
      price: price,
      price_unit: unit,
      service_type: sType,
      tracking_steps: trackingStepsJson,
      processes: procStr,
      process_time_cuci: tCuci,
      process_time_kering: tKering,
      process_time_setrika_per_kg: tSetrika,
      process_time_lipat_per_kg: tLipat,
      description: desc
    });
    closeModal();
    alert('Layanan berhasil diperbarui!');
    navigateTo('services', null, false);
  } catch (e) {
    alert('Gagal memperbarui layanan: ' + e.message);
  }
}

// Quick start order for specific customer
async function startOrderForCustomer(customerId) {
  await navigateTo('new-transaction');
  const sel = document.getElementById('tx-customer-id');
  if (sel) {
    sel.value = customerId;
  }
}

// 5. Add Staff Modal
function openAddStaffModal() {
  const html = `
    <h3 class="text-sm font-bold text-slate-900 mb-3">Tambah Staf Laundry Baru</h3>
    <form onsubmit="handleAddStaffSubmit(event)" class="space-y-3 text-xs">
      <div>
        <label class="block font-semibold text-slate-700 mb-1">Nama Staf</label>
        <input type="text" id="modal-st-name" required placeholder="Nama Lengkap Staf" class="w-full p-2 border border-slate-200 rounded-xl outline-none">
      </div>
      <div>
        <label class="block font-semibold text-slate-700 mb-1">Nomor WhatsApp / HP</label>
        <input type="tel" id="modal-st-phone" required placeholder="0812xxxxxxxx" class="w-full p-2 border border-slate-200 rounded-xl outline-none">
      </div>
      <div>
        <label class="block font-semibold text-slate-700 mb-1">Email</label>
        <input type="email" id="modal-st-email" placeholder="staf@prestigelaundry.id" class="w-full p-2 border border-slate-200 rounded-xl outline-none">
      </div>
      <div>
        <label class="block font-semibold text-slate-700 mb-1">Kata Sandi Awal</label>
        <input type="password" id="modal-st-pw" required placeholder="Minimal 6 karakter" class="w-full p-2 border border-slate-200 rounded-xl outline-none">
      </div>
      <button type="submit" class="w-full py-2 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-xl shadow transition">
        Buat Akun Staf
      </button>
    </form>
  `;
  openModal(html);
}

async function handleAddStaffSubmit(event) {
  event.preventDefault();
  const name = document.getElementById('modal-st-name').value.trim();
  const phone = document.getElementById('modal-st-phone').value.trim();
  const email = document.getElementById('modal-st-email').value.trim() || null;
  const pw = document.getElementById('modal-st-pw').value;

  try {
    await apiRequest('/api/staff', 'POST', { name, phone, email, password: pw });
    closeModal();
    alert('Akun staf berhasil dibuat!');
    navigateTo('staff');
  } catch (e) {
    alert('Gagal membuat staf: ' + e.message);
  }
}

// 6. Edit Profile Modal
function openEditProfileModal() {
  const html = `
    <h3 class="text-sm font-bold text-slate-900 mb-3">Perbarui Profil Anda</h3>
    <form onsubmit="handleEditProfileSubmit(event)" class="space-y-3 text-xs">
      <div>
        <label class="block font-semibold text-slate-700 mb-1">Nama Lengkap</label>
        <input type="text" id="modal-pr-name" value="${state.user.name}" required class="w-full p-2 border border-slate-200 rounded-xl outline-none">
      </div>
      <div>
        <label class="block font-semibold text-slate-700 mb-1">Nomor HP</label>
        <input type="tel" id="modal-pr-phone" value="${state.user.phone}" required class="w-full p-2 border border-slate-200 rounded-xl outline-none">
      </div>
      <div>
        <label class="block font-semibold text-slate-700 mb-1">Email</label>
        <input type="email" id="modal-pr-email" value="${state.user.email || ''}" class="w-full p-2 border border-slate-200 rounded-xl outline-none">
      </div>
      <div>
        <label class="block font-semibold text-slate-700 mb-1">Kata Sandi Baru (Kosongkan jika tidak ganti)</label>
        <input type="password" id="modal-pr-pw" placeholder="••••••••" class="w-full p-2 border border-slate-200 rounded-xl outline-none">
      </div>
      <button type="submit" class="w-full py-2 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-xl shadow transition">
        Simpan Perubahan
      </button>
    </form>
  `;
  openModal(html);
}

async function handleEditProfileSubmit(event) {
  event.preventDefault();
  const name = document.getElementById('modal-pr-name').value.trim();
  const phone = document.getElementById('modal-pr-phone').value.trim();
  const email = document.getElementById('modal-pr-email').value.trim() || null;
  const pw = document.getElementById('modal-pr-pw').value;

  const updates = { name, phone, email };
  if (pw) updates.password = pw;

  try {
    const res = await apiRequest('/api/auth/profile', 'PUT', updates);
    state.user = res.user;
    closeModal();
    alert('Profil berhasil diperbarui!');
    navigateTo('profile');
  } catch (e) {
    alert('Gagal memperbarui profil: ' + e.message);
  }
}

// Customer Management Handlers (Owner & Staff)
function searchCustomers(query) {
  const q = (query || '').toLowerCase().trim();
  const container = document.getElementById('customer-list-container');
  if (!container) return;
  const cards = container.children;
  for (let card of cards) {
    const text = card.textContent.toLowerCase();
    card.style.display = text.includes(q) ? '' : 'none';
  }
}

async function deleteCustomerAccount(customerId, customerName) {
  if (!confirm(`Apakah Anda yakin ingin menghapus data pelanggan ${customerName || ''}?`)) {
    return;
  }
  try {
    await apiRequest(`/api/customers/${customerId}`, 'DELETE');
    alert('Data pelanggan berhasil dihapus.');
    navigateTo('customers', null, false);
  } catch (e) {
    alert('Gagal menghapus data pelanggan: ' + e.message);
  }
}

// Staff Account Management Handlers (Owner Only)
async function toggleStaffActive(staffId, newActive) {
  try {
    await apiRequest(`/api/staff/${staffId}`, 'PUT', { is_active: newActive === true || newActive === 'true' });
    alert('Status akun staf berhasil diperbarui!');
    navigateTo('staff', null, false);
  } catch (e) {
    alert('Gagal memperbarui status staf: ' + e.message);
  }
}

async function deleteStaffAccount(staffId, staffName) {
  if (!confirm(`Apakah Anda yakin ingin menghapus akun staf ${staffName || ''}?`)) {
    return;
  }
  try {
    await apiRequest(`/api/staff/${staffId}`, 'DELETE');
    alert('Akun staf berhasil dihapus.');
    navigateTo('staff', null, false);
  } catch (e) {
    alert('Gagal menghapus staf: ' + e.message);
  }
}

// Staff Order Filter Handler
function setStaffOrderFilter(filter) {
  state.staffOrderFilter = filter;
  if (state.currentScreen === 'dashboard' && state.user && state.user.role === 'staff') {
    const container = document.getElementById('screen-container');
    renderCurrentRoleDashboard(container);
  }
}

window.searchCustomers = searchCustomers;
window.deleteCustomerAccount = deleteCustomerAccount;
window.toggleStaffActive = toggleStaffActive;
window.deleteStaffAccount = deleteStaffAccount;
window.setStaffOrderFilter = setStaffOrderFilter;

// 7. Price Catalog Modal
async function openPriceCatalogModal() {
  try {
    const services = await apiRequest('/api/services');
    const html = `
      <h3 class="text-sm font-bold text-slate-900 mb-2">Katalog & Tarif Prestige Laundry</h3>
      <p class="text-[11px] text-slate-500 mb-3">Layanan laundry profesional modern dengan mesin berteknologi tinggi</p>

      <div class="space-y-2.5 max-h-[60vh] overflow-y-auto pr-1">
        ${services.map(s => `
          <div class="p-3 bg-slate-50 rounded-xl border border-slate-100">
            <div class="flex justify-between items-center mb-1">
              <span class="text-xs font-bold text-slate-800">${s.name}</span>
              <span class="text-xs font-extrabold text-brand-700">${formatRupiah(s.price)}</span>
            </div>
            <p class="text-[10px] text-slate-500 leading-tight">${s.description || 'Layanan prima berkualitas'}</p>
            <div class="flex justify-between items-center text-[9px] text-slate-400 mt-1.5 pt-1.5 border-t border-slate-200/50">
              <span>⏱ Durasi: <b>${s.duration_minutes} Menit</b></span>
              <span>Satuan: <b>${s.price_unit === 'per_kg' ? 'Per Kg' : 'Per Load'}</b></span>
            </div>
          </div>
        `).join('')}
      </div>

      <button onclick="closeModal()" class="w-full mt-3 py-2 bg-slate-800 text-white text-xs font-bold rounded-xl">
        Tutup
      </button>
    `;
    openModal(html);
  } catch (e) {
    alert('Gagal membuka katalog: ' + e.message);
  }
}

// ============================================================================
// GOOGLE DRIVE & SPREADSHEET ACTION HANDLERS (OWNER ONLY)
// ============================================================================

async function handleSaveGoogleSettings(event) {
  event.preventDefault();
  const ownerEmail = document.getElementById('g-owner-email').value.trim();
  const sheetName = document.getElementById('g-sheet-name').value.trim();
  const webhookUrl = document.getElementById('g-webhook-url').value.trim();
  const autoSync = document.getElementById('g-auto-sync').checked;
  const statusSync = document.getElementById('g-status-sync').checked;

  try {
    const res = await apiRequest('/api/owner/google-integration', 'POST', {
      owner_email: ownerEmail,
      spreadsheet_name: sheetName,
      webhook_url: webhookUrl,
      auto_sync_enabled: autoSync,
      sync_on_status_change: statusSync
    });
    alert('Pengaturan Google Drive & Spreadsheet berhasil disimpan!');
    navigateTo('google-integration');
  } catch (e) {
    alert('Gagal menyimpan pengaturan: ' + e.message);
  }
}

async function testGoogleWebhookConnection() {
  const webhookInput = document.getElementById('g-webhook-url');
  const url = webhookInput ? webhookInput.value.trim() : '';
  if (!url) {
    alert('Silakan masukkan Webhook URL Google Apps Script terlebih dahulu.');
    return;
  }

  try {
    const res = await apiRequest('/api/owner/google-integration/test', 'POST', { webhook_url: url });
    alert('Sukses! ' + res.message);
    navigateTo('google-integration');
  } catch (e) {
    alert('Uji koneksi gagal: ' + e.message);
  }
}

async function bulkSyncGoogleSpreadsheet() {
  if (!confirm('Apakah Anda ingin menyinkronkan seluruh riwayat transaksi ke Google Spreadsheet sekarang?')) {
    return;
  }

  try {
    const res = await apiRequest('/api/owner/google-integration/sync-all', 'POST');
    alert('Berhasil! ' + res.message);
    navigateTo('google-integration');
  } catch (e) {
    alert('Sinkronisasi massal gagal: ' + e.message);
  }
}

function copyAppsScriptCode() {
  const codeEl = document.getElementById('apps-script-code');
  const btnText = document.getElementById('copy-script-btn-text');
  if (!codeEl) return;

  navigator.clipboard.writeText(codeEl.textContent).then(() => {
    if (btnText) btnText.textContent = 'Tersalin! ✔';
    setTimeout(() => {
      if (btnText) btnText.textContent = 'Salin Kode';
    }, 3000);
  }).catch(err => {
    alert('Gagal menyalin kode: ' + err);
  });
}

function copyImportDataFormula() {
  const textEl = document.getElementById('import-formula-text');
  if (!textEl) return;
  navigator.clipboard.writeText(textEl.textContent).then(() => {
    alert('Rumus =IMPORTDATA berhasil disalin ke clipboard!');
  }).catch(err => {
    alert('Gagal menyalin rumus: ' + err);
  });
}

// --- Multi-Period Google Sheet Handlers ---

function showNewPeriodModal() {
  const modal = document.getElementById('new-period-modal');
  if (modal) modal.classList.remove('hidden');
}

function hideNewPeriodModal() {
  const modal = document.getElementById('new-period-modal');
  if (modal) modal.classList.add('hidden');
}

async function handleCreateNewPeriod(event) {
  event.preventDefault();
  const btn = document.getElementById('np-submit-btn');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Menyimpan...';
  }

  const periodName = document.getElementById('np-period-name').value.trim();
  const ownerEmail = document.getElementById('np-owner-email').value.trim();
  const sheetName = document.getElementById('np-sheet-name').value.trim();
  const webhookUrl = document.getElementById('np-webhook-url').value.trim();
  const spreadsheetUrl = (document.getElementById('np-spreadsheet-url')?.value || '').trim();
  const dateFrom = document.getElementById('np-date-from').value;
  const autoSync = document.getElementById('np-auto-sync').checked;
  const statusSync = document.getElementById('np-status-sync').checked;

  try {
    const res = await apiRequest('/api/owner/google-periods', 'POST', {
      period_name: periodName,
      owner_email: ownerEmail,
      spreadsheet_name: sheetName,
      webhook_url: webhookUrl,
      spreadsheet_url: spreadsheetUrl,
      date_from: dateFrom,
      auto_sync_enabled: autoSync,
      sync_on_status_change: statusSync
    });

    alert(`Periode '${periodName}' berhasil dibuat dan diaktifkan!`);
    hideNewPeriodModal();
    navigateTo('google-integration');
  } catch (e) {
    alert('Gagal membuat periode baru: ' + e.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Buat & Aktifkan Periode Ini';
    }
  }
}

async function syncActivePeriod(periodId) {
  if (!confirm('Sinkronkan transaksi periode ini ke Google Spreadsheet sekarang?')) {
    return;
  }

  try {
    const res = await apiRequest(`/api/owner/google-periods/${periodId}/sync`, 'POST');
    alert(res.message);
    navigateTo('google-integration');
  } catch (e) {
    alert('Gagal sinkronisasi periode: ' + e.message);
  }
}

async function reactivatePeriod(periodId) {
  if (!confirm('Apakah Anda yakin ingin mengaktifkan kembali periode ini sebagai tujuan utama sinkronisasi?')) {
    return;
  }

  try {
    const res = await apiRequest(`/api/owner/google-periods/${periodId}/activate`, 'PUT');
    alert(`Periode '${res.period_name}' kini kembali aktif!`);
    navigateTo('google-integration');
  } catch (e) {
    alert('Gagal mengaktifkan periode: ' + e.message);
  }
}

// ============================================================================
// CUSTOMER TRACKING SEARCH HELPER
// ============================================================================

async function executeCustomerTrackingSearch(query = null) {
  let searchVal = query;
  if (!searchVal) {
    const inp1 = document.getElementById('customer-track-input');
    const inp2 = document.getElementById('customer-track-alt-input');
    searchVal = (inp1 ? inp1.value : inp2 ? inp2.value : '').trim();
  }
  if (!searchVal) {
    alert('Silakan masukkan nomor resi atau kode transaksi (contoh: PL-260915-001).');
    return;
  }
  try {
    const allTxs = await apiRequest('/api/transactions');
    const cleanSearch = searchVal.toUpperCase().trim();
    const found = allTxs.find(t => (t.transaction_code || '').toUpperCase().includes(cleanSearch) || (t.customer_phone || '').includes(cleanSearch));
    if (found) {
      viewTrackingDetail(found.id);
    } else {
      alert(`Pesanan dengan resi "${searchVal}" tidak ditemukan. Harap periksa kembali nomor resi pada nota Anda.`);
    }
  } catch (e) {
    alert('Gagal mencari transaksi: ' + e.message);
  }
}

window.executeCustomerTrackingSearch = executeCustomerTrackingSearch;

// ============================================================================
// QUICK SEARCH & QR SCANNER HELPERS (STAFF & OWNER)
// ============================================================================

async function executeStaffFastSearch(query = null) {
  const inputEl = document.getElementById('staff-search-input');
  const searchVal = (query !== null ? query : (inputEl ? inputEl.value : '')).trim().toLowerCase();

  if (!searchVal) {
    alert('Silakan masukkan nomor pesanan atau nomor HP pelanggan.');
    return;
  }

  try {
    const allTxs = await apiRequest('/api/transactions');
    const matched = allTxs.filter(t => {
      const code = (t.transaction_code || '').toLowerCase();
      const phone = (t.customer_phone || '').toLowerCase();
      const name = (t.customer_name || '').toLowerCase();
      return code.includes(searchVal) || phone.includes(searchVal) || name.includes(searchVal);
    });

    if (matched.length === 0) {
      alert(`Pesanan dengan kata kunci "${searchVal}" tidak ditemukan.`);
    } else if (matched.length === 1) {
      closeModal();
      viewTrackingDetail(matched[0].id);
    } else {
      // Multiple matches: show quick selector modal
      const modalHtml = `
        <div class="space-y-3">
          <div class="flex items-center justify-between pb-2 border-b border-slate-100">
            <h3 class="text-sm font-bold text-slate-900">Ditemukan ${matched.length} Pesanan</h3>
            <button onclick="closeModal()" class="text-slate-400 hover:text-slate-600"><i class="fa-solid fa-xmark"></i></button>
          </div>
          <p class="text-xs text-slate-500">Pilih salah satu pesanan untuk membuka pelacakan:</p>
          <div class="space-y-2 max-h-64 overflow-y-auto">
            ${matched.map(t => `
              <div onclick="closeModal(); viewTrackingDetail(${t.id})" 
                class="p-2.5 bg-slate-50 hover:bg-brand-50 border border-slate-200 hover:border-brand-300 rounded-xl cursor-pointer transition flex items-center justify-between">
                <div>
                  <div class="text-xs font-bold font-mono text-brand-700">${t.transaction_code}</div>
                  <div class="text-xs text-slate-800 font-semibold">${t.customer_name} <span class="text-[10px] text-slate-400 font-normal">(${t.customer_phone})</span></div>
                  <div class="text-[10px] text-slate-500">${t.service_name}</div>
                </div>
                <div class="text-right">
                  ${getStatusBadge(t.status)}
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
      openModal(modalHtml);
    }
  } catch (e) {
    alert('Gagal mencari pesanan: ' + e.message);
  }
}

function openQRScannerModal() {
  const modalHtml = `
    <div class="space-y-4">
      <div class="flex items-center justify-between pb-2 border-b border-slate-100">
        <div class="flex items-center space-x-2">
          <div class="w-8 h-8 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center">
            <i class="fa-solid fa-qrcode text-sm"></i>
          </div>
          <h3 class="text-sm font-bold text-slate-900">Pindai / Cari Kilat Pesanan</h3>
        </div>
        <button onclick="stopCameraScanner(); closeModal()" class="text-slate-400 hover:text-slate-600 text-sm">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>

      <!-- Camera Scanner Viewfinder -->
      <div id="qr-camera-container" class="relative bg-slate-900 rounded-2xl overflow-hidden aspect-square flex flex-col items-center justify-center text-white border-2 border-slate-800">
        <video id="qr-video-preview" class="w-full h-full object-cover hidden" playsinline></video>
        <div id="qr-scanner-placeholder" class="text-center p-4">
          <div class="w-16 h-16 rounded-2xl border-2 border-dashed border-brand-400 flex items-center justify-center mx-auto mb-2 text-brand-400 animate-pulse">
            <i class="fa-solid fa-camera text-2xl"></i>
          </div>
          <p class="text-xs font-bold">Kamera Pemindai QR</p>
          <p class="text-[10px] text-slate-400 mt-1 max-w-xs">Arahkan kamera ke Kode QR di layar ponsel pelanggan atau nota cetak</p>
          <button onclick="startCameraScanner()" class="mt-3 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-xl text-xs shadow-md transition inline-flex items-center space-x-1.5">
            <i class="fa-solid fa-video text-[10px]"></i>
            <span>Nyalakan Kamera</span>
          </button>
        </div>
        <div id="qr-scan-line" class="hidden absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-brand-400 to-transparent shadow-lg shadow-brand-400"></div>
      </div>

      <!-- Fast Manual Search Input (For barcode scanner guns or fast typing) -->
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Atau Ketik Nomor Pesanan / HP:</label>
        <div class="flex space-x-2">
          <input type="text" id="modal-qr-search-input" placeholder="Contoh: PL-260915-001 atau 0812..." 
            onkeyup="if(event.key==='Enter') { executeStaffFastSearch(this.value); }"
            class="flex-1 p-2.5 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-500 outline-none uppercase font-mono">
          <button onclick="executeStaffFastSearch(document.getElementById('modal-qr-search-input').value)" 
            class="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-xl text-xs transition">
            Buka
          </button>
        </div>
      </div>

      <p class="text-[10px] text-slate-400 text-center">
        Tip: Barcode scanner eksternal (USB/Bluetooth) langsung dapat memindai ke kolom di atas.
      </p>
    </div>
  `;
  openModal(modalHtml);

  // Auto focus input
  setTimeout(() => {
    const inp = document.getElementById('modal-qr-search-input');
    if (inp) inp.focus();
  }, 200);
}

let activeCameraStream = null;

async function startCameraScanner() {
  const video = document.getElementById('qr-video-preview');
  const placeholder = document.getElementById('qr-scanner-placeholder');
  const scanLine = document.getElementById('qr-scan-line');

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    alert('Kamera tidak didukung pada peramban ini. Silakan gunakan kolom ketik nomor di bawah.');
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment' }
    });
    activeCameraStream = stream;
    if (video) {
      video.srcObject = stream;
      video.classList.remove('hidden');
      await video.play();
    }
    if (placeholder) placeholder.classList.add('hidden');
    if (scanLine) scanLine.classList.remove('hidden');

    // If BarcodeDetector is available natively in Chromium/Android
    if ('BarcodeDetector' in window) {
      const barcodeDetector = new BarcodeDetector({ formats: ['qr_code', 'code_128', 'code_39'] });
      const scanInterval = setInterval(async () => {
        if (!activeCameraStream) {
          clearInterval(scanInterval);
          return;
        }
        try {
          const barcodes = await barcodeDetector.detect(video);
          if (barcodes.length > 0) {
            clearInterval(scanInterval);
            stopCameraScanner();
            closeModal();
            const scannedText = barcodes[0].rawValue;
            executeStaffFastSearch(scannedText);
          }
        } catch (err) {}
      }, 500);
    }
  } catch (err) {
    alert('Izin kamera ditolak atau kamera sedang digunakan aplikasi lain. Silakan ketik nomor pesanan secara langsung.');
  }
}

function stopCameraScanner() {
  if (activeCameraStream) {
    activeCameraStream.getTracks().forEach(track => track.stop());
    activeCameraStream = null;
  }
}

// ============================================================================
// MANUAL STATUS MODAL (FOR STAFF / OWNER IN-TRACKING SCREEN)
// ============================================================================

async function openManualStatusModal(transactionId, currentStatus, currentMachineId) {
  try {
    const [machines, tx] = await Promise.all([
      apiRequest('/api/machines'),
      apiRequest(`/api/transactions/${transactionId}`)
    ]);

    const txSteps = getStepsForTransaction(tx);
    const statuses = txSteps.map((s, idx) => ({
      key: s.key,
      label: `${idx + 1}. ${s.label} (${s.desc})`
    }));

    // If current status is somehow not in the steps list, append it safely
    if (!statuses.some(s => s.key === tx.status)) {
      statuses.unshift({ key: tx.status, label: `Status Saat Ini: ${tx.status}` });
    }

    const modalHtml = `
      <div class="space-y-4">
        <div class="flex items-center justify-between pb-2 border-b border-slate-100">
          <div>
            <h3 class="text-sm font-bold text-slate-900">Perbarui Status Cucian</h3>
            <span class="text-xs font-mono text-brand-600 font-bold">${tx.transaction_code}</span>
          </div>
          <button onclick="closeModal()" class="text-slate-400 hover:text-slate-600 text-sm">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>

        <form id="manual-status-form" onsubmit="handleManualStatusSubmit(event, ${tx.id})" class="space-y-3 text-xs">
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Pilih Status Baru <span class="text-rose-500">*</span></label>
            <select id="modal-new-status" required class="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500 font-medium">
              ${statuses.map(s => `
                <option value="${s.key}" ${s.key === tx.status ? 'selected' : ''}>${s.label}</option>
              `).join('')}
            </select>
          </div>

          <div>
            <label class="block font-semibold text-slate-700 mb-1">Alokasi Mesin</label>
            <select id="modal-machine-id" class="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500">
              <option value="">-- Tanpa Mesin / Tetap --</option>
              ${machines.map(m => {
                const isCurrent = m.id === tx.machine_id;
                const isAvail = m.status === 'available';
                const isDisabled = !isAvail && !isCurrent;
                const statusStr = isCurrent ? 'Mesin Saat Ini' : isAvail ? 'Tersedia' : m.status === 'in_use' ? 'Dipakai' : 'Perbaikan';
                return `
                  <option value="${m.id}" ${isCurrent ? 'selected' : ''} ${isDisabled ? 'disabled' : ''} class="${isDisabled ? 'text-slate-400 bg-slate-100' : ''}">
                    ${m.machine_code} - ${m.name} (${m.capacity_kg}kg) [${statusStr}]
                  </option>
                `;
              }).join('')}
            </select>
          </div>

          <div>
            <label class="block font-semibold text-slate-700 mb-1">Catatan Pengerjaan (Opsional)</label>
            <input type="text" id="modal-status-notes" placeholder="Contoh: Suhu hangat selesai, wangi lavender"
              class="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500">
          </div>

          <div class="pt-2 flex space-x-2">
            <button type="button" onclick="closeModal()" class="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition">
              Batal
            </button>
            <button type="submit" class="flex-1 py-2.5 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-xl shadow-md transition">
              Simpan Perubahan
            </button>
          </div>
        </form>
      </div>
    `;
    openModal(modalHtml);
  } catch (e) {
    alert('Gagal membuka form status: ' + e.message);
  }
}

async function handleManualStatusSubmit(event, transactionId) {
  event.preventDefault();
  const statusEl = document.getElementById('modal-new-status');
  const machineEl = document.getElementById('modal-machine-id');
  const notesEl = document.getElementById('modal-status-notes');

  const newStatus = statusEl.value;
  const machineId = machineEl.value ? parseInt(machineEl.value) : null;
  const notes = notesEl ? notesEl.value.trim() : '';

  try {
    await apiRequest(`/api/transactions/${transactionId}/status`, 'PUT', {
      status: newStatus,
      machine_id: machineId,
      notes: notes || undefined
    });

    if (newStatus === 'Ready for Pickup') {
      playChime(true);
    }

    closeModal();
    viewTrackingDetail(transactionId);
  } catch (e) {
    alert('Gagal memperbarui status: ' + e.message);
  }
}

// Clipboard helper
function copyToClipboard(text, successMsg = 'Tersalin ke clipboard!') {
  if (navigator.clipboard) {
    navigator.clipboard.writeText(text).then(() => {
      alert(successMsg);
    }).catch(() => {
      prompt('Salin teks berikut:', text);
    });
  } else {
    prompt('Salin teks berikut:', text);
  }
}

// Fallback if external QR server is unreachable
function renderFallbackQR(imgEl, code) {
  if (!imgEl) return;
  const parent = imgEl.parentElement;
  if (!parent) return;

  // Attempt client-side QRCode library if available
  if (typeof QRCode !== 'undefined') {
    parent.innerHTML = '';
    new QRCode(parent, {
      text: code,
      width: 144,
      height: 144,
      colorDark: '#0f172a',
      colorLight: '#ffffff',
      correctLevel: QRCode.CorrectLevel.H
    });
  } else {
    // Elegant SVG barcode fallback
    parent.innerHTML = `
      <div class="w-36 h-36 bg-slate-900 text-white rounded-xl flex flex-col items-center justify-center p-3 text-center">
        <i class="fa-solid fa-barcode text-3xl text-brand-400 mb-2"></i>
        <div class="text-[10px] font-mono font-bold tracking-widest">${code}</div>
      </div>
    `;
  }
}

// 1-Click Export Helpers
function downloadExportExcel() {
  window.open('/api/export/transactions.xlsx', '_blank');
}

function downloadExportCsv() {
  window.open('/api/export/transactions.csv', '_blank');
}

// ============================================================================
// STORAGE SHELF MODAL (READY FOR PICKUP STEP) & SHELF CRUD
// ============================================================================

async function openShelfModal(txId) {
  try {
    const [tx, shelves] = await Promise.all([
      apiRequest(`/api/transactions/${txId}`),
      apiRequest('/api/shelves').catch(() => [])
    ]);

    const shelfList = (shelves && shelves.length > 0) ? shelves : [
      { shelf_code: 'A-01', name: 'Rak A-01', is_occupied: false },
      { shelf_code: 'A-02', name: 'Rak A-02', is_occupied: false },
      { shelf_code: 'A-03', name: 'Rak A-03', is_occupied: false },
      { shelf_code: 'B-01', name: 'Rak B-01', is_occupied: false },
      { shelf_code: 'B-02', name: 'Rak B-02', is_occupied: false },
      { shelf_code: 'H-01', name: 'Gantungan H-01', is_occupied: false },
      { shelf_code: 'H-02', name: 'Gantungan H-02', is_occupied: false }
    ];

    const html = `
      <div class="space-y-4">
        <div class="flex items-center justify-between pb-2 border-b border-slate-100">
          <div class="flex items-center space-x-2">
            <div class="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
              <i class="fa-solid fa-boxes-stacked"></i>
            </div>
            <div>
              <h3 class="text-sm font-bold text-slate-900">Penyimpanan & Siap Diambil</h3>
              <span class="text-xs font-mono text-brand-600 font-bold">${tx.transaction_code} (${tx.customer_name})</span>
            </div>
          </div>
          <button onclick="closeModal()" class="text-slate-400 hover:text-slate-600 text-sm">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>

        <form onsubmit="handleShelfSubmit(event, ${tx.id})" class="space-y-3 text-xs">
          <div>
            <div class="flex justify-between items-center mb-1">
              <label class="block font-bold text-slate-700">Pilih Rak / Gantungan Tersedia</label>
              <button type="button" onclick="closeModal(); navigateTo('manage-hub', 'shelves');" class="text-[10px] text-brand-600 font-bold hover:underline">
                + Kelola Rak
              </button>
            </div>
            <div class="grid grid-cols-3 gap-1.5 mb-2 max-h-36 overflow-y-auto pr-0.5">
              ${shelfList.map(s => {
                const label = s.name || s.shelf_code;
                const isOcc = s.is_occupied;
                return `
                  <button type="button" onclick="document.getElementById('modal-shelf-input').value='${s.shelf_code}'" 
                    class="py-1.5 px-2 rounded-lg text-[10px] font-bold transition text-center border ${isOcc ? 'bg-amber-50/80 text-amber-800 border-amber-200' : 'bg-slate-50 hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-300 border-slate-200'}">
                    <div>${s.shelf_code}</div>
                    <div class="text-[8px] font-normal ${isOcc ? 'text-amber-600' : 'text-slate-400'} truncate">${isOcc ? '⚠️ Terisi' : '✓ Kosong'}</div>
                  </button>
                `;
              }).join('')}
            </div>
            <label class="block font-semibold text-slate-600 mb-1">Nomor Rak Terpilih</label>
            <input type="text" id="modal-shelf-input" required value="${tx.shelf_number || ''}" placeholder="Ketik atau klik tombol rak di atas (misal: A-01)"
              class="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500 font-bold text-emerald-900 bg-emerald-50/40 uppercase">
          </div>

          <div class="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-[11px] text-emerald-900">
            <i class="fa-solid fa-bell text-emerald-600 mr-1"></i>
            Menyimpan nomor rak akan secara otomatis memindahkan status menjadi <b>Siap Diambil</b> dan mengirimkan notifikasi siap ambil ke pelanggan.
          </div>

          <div class="pt-2 flex space-x-2">
            <button type="button" onclick="closeModal()" class="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition">
              Batal
            </button>
            <button type="submit" class="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-md transition">
              Simpan & Siap Diambil
            </button>
          </div>
        </form>
      </div>
    `;
    openModal(html);
  } catch (e) {
    alert('Gagal membuka dialog rak: ' + e.message);
  }
}

async function handleShelfSubmit(event, txId) {
  event.preventDefault();
  const shelfVal = document.getElementById('modal-shelf-input').value.trim();
  if (!shelfVal) {
    alert('Silakan masukkan nomor rak penyimpanan.');
    return;
  }
  try {
    await apiRequest(`/api/transactions/${txId}/shelf`, 'PUT', {
      shelf_number: shelfVal
    });
    playChime(true);
    closeModal();
    if (state.currentScreen === 'tracking') {
      viewTrackingDetail(txId);
    } else if (state.currentScreen === 'dashboard' || state.currentScreen === 'history') {
      navigateTo(state.currentScreen, state.currentSubTab || null, false);
    }
  } catch (e) {
    alert('Gagal menyimpan nomor rak: ' + e.message);
  }
}

// Shelf Management Handlers (Accessible to all roles)
function openAddShelfModal() {
  const html = `
    <div class="space-y-3 text-xs text-slate-800">
      <div class="flex items-center justify-between border-b border-slate-100 pb-2">
        <div class="flex items-center space-x-2">
          <div class="w-8 h-8 rounded-xl bg-brand-100 text-brand-700 flex items-center justify-center font-bold">
            <i class="fa-solid fa-boxes-stacked"></i>
          </div>
          <div>
            <h3 class="text-sm font-bold text-slate-900">Tambah Rak Penyimpanan</h3>
            <p class="text-[10px] text-slate-500">Daftarkan nomor rak, lemari, atau gantungan baru</p>
          </div>
        </div>
        <button onclick="closeModal()" class="text-slate-400 hover:text-slate-600 text-sm">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>

      <form onsubmit="handleAddShelfSubmit(event)" class="space-y-3">
        <div>
          <label class="block font-semibold text-slate-700 mb-1">Kode Rak <span class="text-rose-500">*</span></label>
          <input type="text" id="modal-shelf-code" required placeholder="Contoh: A-04, B-03, H-03"
            class="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500 font-mono uppercase font-bold">
        </div>
        <div>
          <label class="block font-semibold text-slate-700 mb-1">Nama Rak / Lokasi <span class="text-rose-500">*</span></label>
          <input type="text" id="modal-shelf-name" required placeholder="Contoh: Rak Susun A Tingkat 4"
            class="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500 font-medium">
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Tipe Rak</label>
            <select id="modal-shelf-type" class="w-full p-2.5 border border-slate-200 rounded-xl outline-none bg-white font-medium">
              <option value="shelf">Rak Susun (Box/Shelf)</option>
              <option value="hanger">Gantungan (Hanger)</option>
              <option value="box">Container / Kotak</option>
            </select>
          </div>
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Kapasitas (Keranjang)</label>
            <input type="number" id="modal-shelf-cap" value="1" min="1" max="10"
              class="w-full p-2.5 border border-slate-200 rounded-xl outline-none bg-white font-medium">
          </div>
        </div>
        <div class="pt-2 flex items-center space-x-2">
          <button type="submit" class="flex-1 py-2.5 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-xl shadow-md transition">
            Simpan Rak
          </button>
          <button type="button" onclick="closeModal()" class="px-4 py-2.5 border border-slate-200 rounded-xl font-bold text-slate-600 hover:bg-slate-50">
            Batal
          </button>
        </div>
      </form>
    </div>
  `;
  openModal(html);
}

async function handleAddShelfSubmit(event) {
  event.preventDefault();
  const code = document.getElementById('modal-shelf-code').value.trim().toUpperCase();
  const name = document.getElementById('modal-shelf-name').value.trim();
  const type = document.getElementById('modal-shelf-type').value;
  const cap = parseInt(document.getElementById('modal-shelf-cap').value || '1');

  try {
    await apiRequest('/api/shelves', 'POST', {
      shelf_code: code,
      name: name,
      shelf_type: type,
      capacity: cap
    });
    closeModal();
    alert(`Rak ${code} berhasil ditambahkan!`);
    navigateTo('manage-hub', 'shelves', false);
  } catch (e) {
    alert('Gagal menambah rak: ' + e.message);
  }
}

async function openEditShelfModal(shelfId) {
  try {
    const shelves = await apiRequest('/api/shelves');
    const s = shelves.find(item => item.id === shelfId);
    if (!s) {
      alert('Data rak tidak ditemukan.');
      return;
    }

    const html = `
      <div class="space-y-3 text-xs text-slate-800">
        <div class="flex items-center justify-between border-b border-slate-100 pb-2">
          <div class="flex items-center space-x-2">
            <div class="w-8 h-8 rounded-xl bg-brand-100 text-brand-700 flex items-center justify-center font-bold">
              <i class="fa-solid fa-boxes-stacked"></i>
            </div>
            <div>
              <h3 class="text-sm font-bold text-slate-900">Ubah Data Rak</h3>
              <p class="text-[10px] text-slate-500 font-mono">${s.shelf_code}</p>
            </div>
          </div>
          <button onclick="closeModal()" class="text-slate-400 hover:text-slate-600 text-sm">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>

        <form onsubmit="handleEditShelfSubmit(event, ${s.id})" class="space-y-3">
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Kode Rak</label>
            <input type="text" id="modal-edit-shelf-code" value="${s.shelf_code}" required
              class="w-full p-2.5 border border-slate-200 rounded-xl outline-none font-mono uppercase font-bold">
          </div>
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Nama Rak / Lokasi</label>
            <input type="text" id="modal-edit-shelf-name" value="${s.name}" required
              class="w-full p-2.5 border border-slate-200 rounded-xl outline-none font-medium">
          </div>
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Tipe Rak</label>
              <select id="modal-edit-shelf-type" class="w-full p-2.5 border border-slate-200 rounded-xl outline-none bg-white font-medium">
                <option value="shelf" ${s.shelf_type === 'shelf' ? 'selected' : ''}>Rak Susun</option>
                <option value="hanger" ${s.shelf_type === 'hanger' ? 'selected' : ''}>Gantungan</option>
                <option value="box" ${s.shelf_type === 'box' ? 'selected' : ''}>Container / Kotak</option>
              </select>
            </div>
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Kapasitas</label>
              <input type="number" id="modal-edit-shelf-cap" value="${s.capacity || 1}" min="1" max="10"
                class="w-full p-2.5 border border-slate-200 rounded-xl outline-none bg-white font-medium">
            </div>
          </div>
          <div class="pt-2 flex items-center space-x-2">
            <button type="submit" class="flex-1 py-2.5 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-xl shadow-md transition">
              Simpan Perubahan
            </button>
            <button type="button" onclick="closeModal()" class="px-4 py-2.5 border border-slate-200 rounded-xl font-bold text-slate-600 hover:bg-slate-50">
              Batal
            </button>
          </div>
        </form>
      </div>
    `;
    openModal(html);
  } catch (e) {
    alert('Gagal membuka form edit rak: ' + e.message);
  }
}

async function handleEditShelfSubmit(event, shelfId) {
  event.preventDefault();
  const code = document.getElementById('modal-edit-shelf-code').value.trim().toUpperCase();
  const name = document.getElementById('modal-edit-shelf-name').value.trim();
  const type = document.getElementById('modal-edit-shelf-type').value;
  const cap = parseInt(document.getElementById('modal-edit-shelf-cap').value || '1');

  try {
    await apiRequest(`/api/shelves/${shelfId}`, 'PUT', {
      shelf_code: code,
      name: name,
      shelf_type: type,
      capacity: cap
    });
    closeModal();
    alert('Data rak berhasil diperbarui!');
    navigateTo('manage-hub', 'shelves', false);
  } catch (e) {
    alert('Gagal memperbarui rak: ' + e.message);
  }
}

async function deleteShelf(shelfId, shelfCode) {
  if (!confirm(`Apakah Anda yakin ingin menghapus rak "${shelfCode || ''}"?`)) {
    return;
  }
  try {
    await apiRequest(`/api/shelves/${shelfId}`, 'DELETE');
    alert('Rak berhasil dihapus.');
    navigateTo('manage-hub', 'shelves', false);
  } catch (e) {
    alert('Gagal menghapus rak: ' + e.message);
  }
}

// ============================================================================
// INVENTORY & STOCK MANAGEMENT MODALS
// ============================================================================

// 1. Modal Tambah Stok (Restock)
async function openRestockModal(itemId) {
  try {
    const items = await apiRequest('/api/inventory');
    const item = items.find(i => i.id === itemId);
    if (!item) {
      alert('Data stok barang tidak ditemukan.');
      return;
    }

    const html = `
      <div class="space-y-3 text-xs text-slate-800">
        <div class="flex items-center justify-between border-b border-slate-100 pb-2">
          <div class="flex items-center space-x-2">
            <div class="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
              <i class="fa-solid fa-plus"></i>
            </div>
            <div>
              <h3 class="text-sm font-bold text-slate-900">Tambah Stok Masuk</h3>
              <p class="text-[10px] text-slate-500">${item.name} (${item.item_code})</p>
            </div>
          </div>
          <button onclick="closeModal()" class="text-slate-400 hover:text-slate-600 text-sm">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>

        <div class="bg-slate-50 p-2.5 rounded-xl border border-slate-200 flex justify-between items-center text-[11px]">
          <span class="text-slate-500 font-medium">Stok Saat Ini:</span>
          <span class="font-extrabold text-brand-700">${item.current_stock.toLocaleString('id-ID')} ${item.unit}</span>
        </div>

        <form onsubmit="handleRestockSubmit(event, ${item.id})" class="space-y-3">
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Jumlah Masuk (${item.unit}) <span class="text-rose-500">*</span></label>
            <input type="number" step="any" min="0.01" id="modal-restock-qty" required placeholder="Contoh: 5000"
              class="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500 font-extrabold text-emerald-900 bg-emerald-50/30 text-sm">
          </div>

          <div>
            <label class="block font-semibold text-slate-700 mb-1">Catatan Pengadaan / Pemasok (Opsional)</label>
            <input type="text" id="modal-restock-notes" placeholder="Contoh: Beli di Agen Jaya 5 Jerigen"
              class="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500 font-medium">
          </div>

          <div class="pt-2 flex items-center space-x-2">
            <button type="submit" class="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-md transition">
              Simpan Stok Masuk
            </button>
            <button type="button" onclick="closeModal()" class="px-4 py-2.5 border border-slate-200 rounded-xl font-bold text-slate-600 hover:bg-slate-50">
              Batal
            </button>
          </div>
        </form>
      </div>
    `;
    openModal(html);
  } catch (e) {
    alert('Gagal membuka form restock: ' + e.message);
  }
}

async function handleRestockSubmit(event, itemId) {
  event.preventDefault();
  const qty = parseFloat(document.getElementById('modal-restock-qty').value);
  const notes = document.getElementById('modal-restock-notes').value.trim() || undefined;

  try {
    const res = await apiRequest(`/api/inventory/${itemId}/restock`, 'POST', {
      amount: qty,
      quantity: qty,
      notes: notes
    });
    closeModal();
    alert(`Stok berhasil ditambahkan! Stok sekarang: ${res.current_stock} ${res.unit}`);
    navigateTo('manage-hub', 'inventory', false);
  } catch (e) {
    alert('Gagal menambah stok: ' + e.message);
  }
}

// 2. Modal Atur Pengurangan Stok per Proses / Pesanan (Consumption Policy)
async function openDeductPolicyModal(itemId) {
  try {
    const items = await apiRequest('/api/inventory');
    const item = items.find(i => i.id === itemId);
    if (!item) {
      alert('Data persediaan tidak ditemukan.');
      return;
    }

    const availableUnits = ['ml', 'liter', 'gram', 'kg', 'lembar', 'pcs', 'roll', 'tabung'];

    const html = `
      <div class="space-y-3 text-xs text-slate-800">
        <div class="flex items-center justify-between border-b border-slate-100 pb-2">
          <div class="flex items-center space-x-2">
            <div class="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold">
              <i class="fa-solid fa-sliders"></i>
            </div>
            <div>
              <h3 class="text-sm font-bold text-slate-900">Atur Pengurangan Stok Otomatis</h3>
              <p class="text-[10px] text-slate-500">${item.name} (${item.item_code})</p>
            </div>
          </div>
          <button onclick="closeModal()" class="text-slate-400 hover:text-slate-600 text-sm">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>

        <p class="text-[11px] text-slate-600 bg-amber-50/70 p-2.5 rounded-xl border border-amber-200">
          Atur seberapa banyak stok yang dipotong otomatis oleh sistem setiap kali proses cucian berjalan.
        </p>

        <form onsubmit="handleDeductPolicySubmit(event, ${item.id})" class="space-y-3">
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Jumlah Pengurangan <span class="text-rose-500">*</span></label>
              <input type="number" step="any" min="0" id="modal-policy-amount" value="${item.deduct_amount}" required
                class="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500 font-extrabold text-slate-900 text-sm">
            </div>
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Satuan / Unit <span class="text-rose-500">*</span></label>
              <select id="modal-policy-unit" class="w-full p-2.5 border border-slate-200 rounded-xl outline-none bg-white font-bold text-slate-800">
                ${availableUnits.map(u => `
                  <option value="${u}" ${item.unit === u ? 'selected' : ''}>${u}</option>
                `).join('')}
              </select>
            </div>
          </div>

          <div>
            <label class="block font-semibold text-slate-700 mb-1">Metode Perhitungan Pengurangan</label>
            <select id="modal-policy-mode" class="w-full p-2.5 border border-slate-200 rounded-xl outline-none bg-white font-medium">
              <option value="per_load" ${item.deduct_mode === 'per_load' ? 'selected' : ''}>Per Siklus Mesin (Load) - Flat per mesin jalan</option>
              <option value="per_kg" ${item.deduct_mode === 'per_kg' ? 'selected' : ''}>Per Kg Berat Cucian - Dikalikan kg timbangan</option>
              <option value="per_order" ${item.deduct_mode === 'per_order' ? 'selected' : ''}>Per Nota Pesanan - Flat per order masuk</option>
            </select>
          </div>

          <div>
            <label class="block font-semibold text-slate-700 mb-1">Waktu / Pemicu Pengurangan Otomatis</label>
            <select id="modal-policy-trigger" class="w-full p-2.5 border border-slate-200 rounded-xl outline-none bg-white font-medium">
              <option value="wash" ${item.deduct_trigger === 'wash' ? 'selected' : ''}>Saat Mesin Masuk Proses Cuci (Washing)</option>
              <option value="dry" ${item.deduct_trigger === 'dry' ? 'selected' : ''}>Saat Mesin Masuk Proses Pengeringan (Drying)</option>
              <option value="complete" ${item.deduct_trigger === 'complete' ? 'selected' : ''}>Saat Pakaian Selesai / Lipat (Packing)</option>
              <option value="order_create" ${item.deduct_trigger === 'order_create' ? 'selected' : ''}>Saat Nota Transaksi Dibuat (POS)</option>
            </select>
          </div>

          <div>
            <label class="block font-semibold text-slate-700 mb-1">Batas Minimum Peringatan (Alert Limit)</label>
            <input type="number" step="any" min="0" id="modal-policy-alert" value="${item.min_stock_alert}" required
              class="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500 font-medium">
            <span class="text-[9px] text-slate-400">Jika stok di bawah angka ini, status akan berubah menjadi 'Menipis'.</span>
          </div>

          <div class="pt-2 flex items-center space-x-2">
            <button type="submit" class="flex-1 py-2.5 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-xl shadow-md transition">
              Simpan Kebijakan Pemakaian
            </button>
            <button type="button" onclick="closeModal()" class="px-4 py-2.5 border border-slate-200 rounded-xl font-bold text-slate-600 hover:bg-slate-50">
              Batal
            </button>
          </div>
        </form>
      </div>
    `;
    openModal(html);
  } catch (e) {
    alert('Gagal membuka pengaturan pemakaian: ' + e.message);
  }
}

async function handleDeductPolicySubmit(event, itemId) {
  event.preventDefault();
  const amount = parseFloat(document.getElementById('modal-policy-amount').value);
  const unit = document.getElementById('modal-policy-unit').value;
  const mode = document.getElementById('modal-policy-mode').value;
  const trigger = document.getElementById('modal-policy-trigger').value;
  const alertLimit = parseFloat(document.getElementById('modal-policy-alert').value);

  try {
    await apiRequest(`/api/inventory/${itemId}/consumption`, 'PUT', {
      deduct_amount: amount,
      deduct_mode: mode,
      deduct_trigger: trigger,
      unit: unit,
      min_stock_alert: alertLimit
    });
    closeModal();
    alert('Kebijakan pemakaian stok berhasil disimpan!');
    navigateTo('manage-hub', 'inventory', false);
  } catch (e) {
    alert('Gagal menyimpan kebijakan stok: ' + e.message);
  }
}

// 3. Modal Riwayat / Logs Stok
async function openInventoryLogsModal(itemId = null) {
  try {
    const url = itemId ? `/api/inventory/${itemId}/logs` : '/api/inventory/logs';
    const [logs, items] = await Promise.all([
      apiRequest(url),
      apiRequest('/api/inventory').catch(() => [])
    ]);

    const targetItem = itemId ? items.find(i => i.id === itemId) : null;
    const titleText = targetItem ? `Riwayat: ${targetItem.name}` : 'Log Mutasi Seluruh Stok Persediaan';

    const html = `
      <div class="space-y-3 text-xs text-slate-800">
        <div class="flex items-center justify-between border-b border-slate-100 pb-2">
          <div class="flex items-center space-x-2">
            <div class="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center font-bold">
              <i class="fa-solid fa-clock-rotate-left"></i>
            </div>
            <div>
              <h3 class="text-sm font-bold text-slate-900">${titleText}</h3>
              <p class="text-[10px] text-slate-500">Catatan otomatis restock, pemakaian cuci & penyesuaian</p>
            </div>
          </div>
          <button onclick="closeModal()" class="text-slate-400 hover:text-slate-600 text-sm">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>

        <div class="space-y-2 max-h-[60vh] overflow-y-auto pr-1">
          ${logs && logs.length > 0 ? logs.map(l => {
            const isAdd = l.change_type === 'restock' || l.change_amount > 0;
            const isAuto = l.change_type === 'auto_deduct';
            const sign = l.change_amount > 0 ? `+${l.change_amount}` : `${l.change_amount}`;
            const badgeColor = isAdd ? 'text-emerald-700 bg-emerald-50 border-emerald-200' : isAuto ? 'text-amber-700 bg-amber-50 border-amber-200' : 'text-slate-700 bg-slate-50 border-slate-200';
            const typeLabel = l.change_type === 'restock' ? 'Restock Masuk' : l.change_type === 'auto_deduct' ? 'Pakai Otomatis' : 'Penyesuaian';

            return `
              <div class="p-2.5 bg-white rounded-xl border border-slate-100 shadow-2xs flex items-center justify-between">
                <div>
                  <div class="flex items-center space-x-1.5">
                    <span class="px-1.5 py-0.5 rounded text-[9px] font-bold border ${badgeColor}">${typeLabel}</span>
                    <span class="font-bold text-slate-800">${l.item_name || 'Bahan'}</span>
                  </div>
                  <div class="text-[10px] text-slate-400 mt-1">
                    <span>${formatWIB(l.created_at)}</span>
                    ${l.notes ? ` • <i>${l.notes}</i>` : ''}
                  </div>
                </div>
                <div class="text-right">
                  <div class="font-extrabold font-mono text-xs ${isAdd ? 'text-emerald-600' : 'text-rose-600'}">${sign}</div>
                  <div class="text-[9px] text-slate-400">Sisa: ${l.stock_after}</div>
                </div>
              </div>
            `;
          }).join('') : `
            <div class="p-6 text-center text-slate-400 text-xs">Belum ada catatan mutasi stok.</div>
          `}
        </div>

        <button type="button" onclick="closeModal()" class="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl">
          Tutup
        </button>
      </div>
    `;
    openModal(html);
  } catch (e) {
    alert('Gagal memuat log persediaan: ' + e.message);
  }
}

// 4. Modal Tambah Item Persediaan Baru
function openAddInventoryItemModal() {
  const availableUnits = ['ml', 'liter', 'gram', 'kg', 'lembar', 'pcs', 'roll', 'tabung'];
  const html = `
    <div class="space-y-3 text-xs text-slate-800">
      <div class="flex items-center justify-between border-b border-slate-100 pb-2">
        <div class="flex items-center space-x-2">
          <div class="w-8 h-8 rounded-xl bg-brand-100 text-brand-700 flex items-center justify-center font-bold">
            <i class="fa-solid fa-box-open"></i>
          </div>
          <div>
            <h3 class="text-sm font-bold text-slate-900">Tambah Bahan / Item Persediaan</h3>
            <p class="text-[10px] text-slate-500">Sabun cuci, pewangi, plastik, roll nota, gas, dll</p>
          </div>
        </div>
        <button onclick="closeModal()" class="text-slate-400 hover:text-slate-600 text-sm">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>

      <form onsubmit="handleAddInventoryItemSubmit(event)" class="space-y-3">
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Kode Item <span class="text-rose-500">*</span></label>
            <input type="text" id="modal-inv-code" required placeholder="INV-SBN"
              class="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500 font-mono uppercase font-bold">
          </div>
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Kategori</label>
            <select id="modal-inv-cat" class="w-full p-2.5 border border-slate-200 rounded-xl outline-none bg-white font-medium">
              <option value="chemical">Bahan Kimia / Deterjen</option>
              <option value="packaging">Kemasan / Plastik</option>
              <option value="stationery">Kertas & Struk POS</option>
              <option value="energy">Gas / Energi Dryer</option>
            </select>
          </div>
        </div>

        <div>
          <label class="block font-semibold text-slate-700 mb-1">Nama Barang / Persediaan <span class="text-rose-500">*</span></label>
          <input type="text" id="modal-inv-name" required placeholder="Contoh: Sabun Cuci Liquid Premium"
            class="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500 font-medium">
        </div>

        <div class="grid grid-cols-3 gap-2">
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Stok Awal</label>
            <input type="number" step="any" id="modal-inv-stock" value="1000" min="0" required
              class="w-full p-2.5 border border-slate-200 rounded-xl outline-none font-bold">
          </div>
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Satuan</label>
            <select id="modal-inv-unit" class="w-full p-2.5 border border-slate-200 rounded-xl outline-none bg-white font-bold">
              ${availableUnits.map(u => `<option value="${u}">${u}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Batas Alert</label>
            <input type="number" step="any" id="modal-inv-alert" value="200" min="0" required
              class="w-full p-2.5 border border-slate-200 rounded-xl outline-none font-medium">
          </div>
        </div>

        <div class="grid grid-cols-3 gap-2 pt-1 border-t border-slate-100">
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Deduct Qty</label>
            <input type="number" step="any" id="modal-inv-deduct-amt" value="50" min="0" required
              class="w-full p-2.5 border border-slate-200 rounded-xl outline-none font-bold">
          </div>
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Metode</label>
            <select id="modal-inv-deduct-mode" class="w-full p-2.5 border border-slate-200 rounded-xl outline-none bg-white font-medium">
              <option value="per_load">Per Load</option>
              <option value="per_kg">Per Kg</option>
              <option value="per_order">Per Order</option>
            </select>
          </div>
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Pemicu</label>
            <select id="modal-inv-deduct-trig" class="w-full p-2.5 border border-slate-200 rounded-xl outline-none bg-white font-medium">
              <option value="wash">Cuci</option>
              <option value="dry">Kering</option>
              <option value="complete">Lipat</option>
              <option value="order_create">POS</option>
            </select>
          </div>
        </div>

        <div class="pt-2 flex items-center space-x-2">
          <button type="submit" class="flex-1 py-2.5 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-xl shadow-md transition">
            Simpan Barang Baru
          </button>
          <button type="button" onclick="closeModal()" class="px-4 py-2.5 border border-slate-200 rounded-xl font-bold text-slate-600 hover:bg-slate-50">
            Batal
          </button>
        </div>
      </form>
    </div>
  `;
  openModal(html);
}

async function handleAddInventoryItemSubmit(event) {
  event.preventDefault();
  const code = document.getElementById('modal-inv-code').value.trim().toUpperCase();
  const name = document.getElementById('modal-inv-name').value.trim();
  const cat = document.getElementById('modal-inv-cat').value;
  const stock = parseFloat(document.getElementById('modal-inv-stock').value || '0');
  const unit = document.getElementById('modal-inv-unit').value;
  const alertLimit = parseFloat(document.getElementById('modal-inv-alert').value || '0');
  const deductAmt = parseFloat(document.getElementById('modal-inv-deduct-amt').value || '0');
  const deductMode = document.getElementById('modal-inv-deduct-mode').value;
  const deductTrig = document.getElementById('modal-inv-deduct-trig').value;

  try {
    await apiRequest('/api/inventory', 'POST', {
      item_code: code,
      name: name,
      category: cat,
      current_stock: stock,
      unit: unit,
      min_stock_alert: alertLimit,
      deduct_amount: deductAmt,
      deduct_mode: deductMode,
      deduct_trigger: deductTrig
    });
    closeModal();
    alert(`Item "${name}" berhasil ditambahkan!`);
    navigateTo('manage-hub', 'inventory', false);
  } catch (e) {
    alert('Gagal menambah item persediaan: ' + e.message);
  }
}

// ============================================================================
// CASHIER PAYMENT MODAL
// ============================================================================

async function openPaymentModal(txId) {
  try {
    const tx = await apiRequest(`/api/transactions/${txId}`);
    const html = `
      <div class="space-y-4">
        <div class="flex items-center justify-between pb-2 border-b border-slate-100">
          <div class="flex items-center space-x-2">
            <div class="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center font-bold">
              <i class="fa-solid fa-cash-register"></i>
            </div>
            <div>
              <h3 class="text-sm font-bold text-slate-900">Kasir: Pembayaran Transaksi</h3>
              <span class="text-xs font-mono text-brand-600 font-bold">${tx.transaction_code}</span>
            </div>
          </div>
          <button onclick="closeModal()" class="text-slate-400 hover:text-slate-600 text-sm">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>

        <div class="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs space-y-1">
          <div class="flex justify-between text-slate-600">
            <span>Pelanggan:</span>
            <span class="font-bold text-slate-900">${tx.customer_name}</span>
          </div>
          <div class="flex justify-between text-slate-600">
            <span>Layanan:</span>
            <span class="font-medium text-slate-800">${tx.service_name} (${tx.weight_kg} kg)</span>
          </div>
          <div class="pt-1.5 border-t border-slate-200 flex justify-between items-center">
            <span class="font-bold text-slate-800">Total Tagihan:</span>
            <span class="text-sm font-extrabold text-brand-700">${formatRupiah(tx.total_cost)}</span>
          </div>
        </div>

        <form onsubmit="handlePaymentSubmit(event, ${tx.id})" class="space-y-3 text-xs">
          <div>
            <label class="block font-bold text-slate-700 mb-1">Metode Pembayaran</label>
            <select id="modal-pay-method" class="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500 font-medium">
              <option value="cash" ${tx.payment_method === 'cash' ? 'selected' : ''}>💵 Tunai (Cash)</option>
              <option value="qris" ${tx.payment_method === 'qris' ? 'selected' : ''}>📱 QRIS (GoPay/OVO/ShopeePay/BCA)</option>
              <option value="transfer" ${tx.payment_method === 'transfer' ? 'selected' : ''}>🏦 Transfer Bank</option>
            </select>
          </div>

          <div>
            <label class="block font-bold text-slate-700 mb-1">Status Pembayaran</label>
            <select id="modal-pay-status" class="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500 font-bold">
              <option value="paid" class="text-emerald-700">✓ LUNAS</option>
              <option value="pay_on_pickup" class="text-amber-700">⏳ Bayar Saat Ambil</option>
            </select>
          </div>

          <div class="pt-2 flex space-x-2">
            <button type="button" onclick="closeModal()" class="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition">
              Batal
            </button>
            <button type="submit" class="flex-1 py-2.5 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-xl shadow-md transition">
              Simpan Pembayaran
            </button>
          </div>
        </form>
      </div>
    `;
    openModal(html);
  } catch (e) {
    alert('Gagal membuka form pembayaran: ' + e.message);
  }
}

async function handlePaymentSubmit(event, txId) {
  event.preventDefault();
  const method = document.getElementById('modal-pay-method').value;
  const status = document.getElementById('modal-pay-status').value;
  try {
    await apiRequest(`/api/transactions/${txId}/pay`, 'PUT', {
      payment_method: method,
      payment_status: status
    });
    closeModal();
    if (state.currentScreen === 'tracking') {
      viewTrackingDetail(txId);
    } else if (state.currentScreen === 'dashboard' || state.currentScreen === 'history') {
      navigateTo(state.currentScreen, state.currentSubTab || null, false);
    }
  } catch (e) {
    alert('Gagal memperbarui pembayaran: ' + e.message);
  }
}

// ============================================================================
// PICKUP CONFIRMATION & PAYMENT SETTLEMENT MODAL (SERAHKAN CUCIAN)
// ============================================================================

async function openPickupPaymentModal(txId) {
  try {
    const tx = await apiRequest(`/api/transactions/${txId}`);
    
    const isPaid = tx.payment_status === 'paid';
    const payMethod = tx.payment_method || 'cash';
    
    const modalHtml = `
      <div class="space-y-4 text-xs text-slate-800">
        <div class="flex items-center justify-between border-b border-slate-100 pb-2">
          <div class="flex items-center space-x-2">
            <div class="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
              <i class="fa-solid fa-handshake"></i>
            </div>
            <div>
              <h3 class="text-sm font-bold text-slate-900">Penyerahan Cucian & Pembayaran</h3>
              <span class="text-[10px] font-mono font-bold text-brand-600">${tx.transaction_code}</span>
            </div>
          </div>
          <button onclick="closeModal()" class="text-slate-400 hover:text-slate-600 text-sm">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>

        <!-- Detail Order Box -->
        <div class="bg-slate-50 p-3 rounded-2xl border border-slate-200/90 space-y-1.5">
          <div class="flex justify-between items-center text-slate-600">
            <span>Pelanggan:</span>
            <span class="font-bold text-slate-900">${tx.customer_name}</span>
          </div>
          <div class="flex justify-between items-center text-slate-600">
            <span>Layanan:</span>
            <span class="font-medium text-slate-800">${tx.service_name} (${tx.weight_kg} kg)</span>
          </div>
          ${tx.shelf_number ? `
            <div class="flex justify-between items-center text-slate-600">
              <span>Lokasi Rak:</span>
              <span class="font-bold text-brand-700 bg-brand-50 px-2 py-0.5 rounded border border-brand-200">${tx.shelf_number}</span>
            </div>
          ` : ''}
          <div class="pt-2 border-t border-slate-200 flex justify-between items-center">
            <span class="font-bold text-slate-800">Total Biaya:</span>
            <span class="text-sm font-extrabold text-brand-700">${formatRupiah(tx.total_cost)}</span>
          </div>
        </div>

        <form onsubmit="handlePickupPaymentSubmit(event, ${tx.id})" class="space-y-3">
          <div>
            <label class="block font-bold text-slate-700 mb-1">Status Pembayaran <span class="text-rose-500">*</span></label>
            <div class="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 flex items-center space-x-2">
              <i class="fa-solid fa-circle-check text-emerald-600"></i>
              <span class="text-xs font-bold text-emerald-800">Lunas — Pembayaran diterima saat penyerahan</span>
            </div>
            <input type="hidden" id="modal-pickup-pay-status" value="paid">
          </div>

          <div>
            <label class="block font-bold text-slate-700 mb-1">Metode Pembayaran</label>
            <select id="modal-pickup-pay-method" class="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500 font-medium">
              <option value="cash" ${payMethod === 'cash' ? 'selected' : ''}>💵 Tunai (Cash)</option>
              <option value="qris" ${payMethod === 'qris' ? 'selected' : ''}>📱 QRIS (GoPay/OVO/ShopeePay/BCA)</option>
              <option value="transfer" ${payMethod === 'transfer' ? 'selected' : ''}>🏦 Transfer Bank</option>
            </select>
          </div>

          <div>
            <label class="block font-bold text-slate-700 mb-1">Catatan Penyerahan (Opsional)</label>
            <input type="text" id="modal-pickup-notes" placeholder="Contoh: Diambil sendiri oleh pelanggan / titip keluarga"
              class="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-brand-500">
          </div>

          <div class="pt-2 flex space-x-2">
            <button type="button" onclick="closeModal()" class="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition">
              Batal
            </button>
            <button type="submit" class="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-md transition flex items-center justify-center space-x-1.5">
              <i class="fa-solid fa-circle-check"></i>
              <span>Konfirmasi Selesai</span>
            </button>
          </div>
        </form>
      </div>
    `;
    openModal(modalHtml);
  } catch (e) {
    alert('Gagal membuka konfirmasi penyerahan: ' + e.message);
  }
}

async function handlePickupPaymentSubmit(event, txId) {
  event.preventDefault();
  const payStatus = document.getElementById('modal-pickup-pay-status').value;
  const payMethod = document.getElementById('modal-pickup-pay-method').value;
  const notes = document.getElementById('modal-pickup-notes').value.trim();

  try {
    // 1. Update Payment Status & Method
    await apiRequest(`/api/transactions/${txId}/pay`, 'PUT', {
      payment_status: payStatus,
      payment_method: payMethod
    });

    // 2. Advance Status to Picked Up
    await apiRequest(`/api/transactions/${txId}/status`, 'PUT', {
      status: 'Picked Up',
      notes: notes || undefined
    });

    playChime(true);
    closeModal();

    if (state.currentScreen === 'tracking') {
      viewTrackingDetail(txId);
    } else if (state.currentScreen === 'dashboard' || state.currentScreen === 'history') {
      navigateTo(state.currentScreen, state.currentSubTab || null, false);
    }
  } catch (e) {
    alert('Gagal menyelesaikan penyerahan pesanan: ' + e.message);
  }
}

// ============================================================================
// DELAY NOTICE MODAL (NOTIFIKASI KETERLAMBATAN)
// ============================================================================

async function openDelayModal(txId) {
  try {
    const tx = await apiRequest(`/api/transactions/${txId}`);
    const now = new Date();
    const plus1Hour = new Date(now.getTime() + 1 * 3600000 - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

    const html = `
      <div class="space-y-4">
        <div class="flex items-center justify-between pb-2 border-b border-slate-100">
          <div class="flex items-center space-x-2">
            <div class="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center font-bold">
              <i class="fa-solid fa-triangle-exclamation"></i>
            </div>
            <div>
              <h3 class="text-sm font-bold text-slate-900">Beri Tahu Keterlambatan</h3>
              <span class="text-xs font-mono text-brand-600 font-bold">${tx.transaction_code} (${tx.customer_name})</span>
            </div>
          </div>
          <button onclick="closeModal()" class="text-slate-400 hover:text-slate-600 text-sm">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>

        <form onsubmit="handleDelaySubmit(event, ${tx.id})" class="space-y-3 text-xs">
          <div>
            <label class="block font-bold text-slate-700 mb-1">Alasan Keterlambatan <span class="text-rose-500">*</span></label>
            <div class="grid grid-cols-2 gap-1.5 mb-2">
              <button type="button" onclick="document.getElementById('modal-delay-reason').value='Antrean mesin sedang padat'" class="py-1 px-2 bg-slate-50 hover:bg-amber-50 border border-slate-200 rounded-lg text-[10px] font-medium text-slate-700 text-left truncate">
                ⏳ Antrean mesin padat
              </button>
              <button type="button" onclick="document.getElementById('modal-delay-reason').value='Proses pengeringan ekstra tebal'" class="py-1 px-2 bg-slate-50 hover:bg-amber-50 border border-slate-200 rounded-lg text-[10px] font-medium text-slate-700 text-left truncate">
                🧺 Pengeringan ekstra
              </button>
              <button type="button" onclick="document.getElementById('modal-delay-reason').value='Kendala pasokan listrik/air sementara'" class="py-1 px-2 bg-slate-50 hover:bg-amber-50 border border-slate-200 rounded-lg text-[10px] font-medium text-slate-700 text-left truncate">
                ⚡ Gangguan listrik/air
              </button>
              <button type="button" onclick="document.getElementById('modal-delay-reason').value='Pembersihan noda mendalam'" class="py-1 px-2 bg-slate-50 hover:bg-amber-50 border border-slate-200 rounded-lg text-[10px] font-medium text-slate-700 text-left truncate">
                ✨ Treatment noda
              </button>
            </div>
            <input type="text" id="modal-delay-reason" required placeholder="Contoh: Antrean pengering padat karena cuaca hujan"
              class="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-amber-500">
          </div>

          <div>
            <label class="block font-bold text-slate-700 mb-1">Perkiraan Waktu Selesai Baru <span class="text-rose-500">*</span></label>
            <input type="datetime-local" id="modal-delay-eta" required value="${plus1Hour}"
              class="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-amber-500 font-medium">
          </div>

          <div class="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-900">
            <i class="fa-solid fa-circle-info text-amber-600 mr-1"></i>
            Pelanggan akan menerima notifikasi keterlambatan beserta alasan dan jadwal perkiraan selesai yang baru secara real-time.
          </div>

          <div class="pt-2 flex space-x-2">
            <button type="button" onclick="closeModal()" class="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition">
              Batal
            </button>
            <button type="submit" class="flex-1 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl shadow-md transition">
              Kirim Pemberitahuan
            </button>
          </div>
        </form>
      </div>
    `;
    openModal(html);
  } catch (e) {
    alert('Gagal membuka dialog keterlambatan: ' + e.message);
  }
}

async function handleDelaySubmit(event, txId) {
  event.preventDefault();
  const reason = document.getElementById('modal-delay-reason').value.trim();
  const newEta = document.getElementById('modal-delay-eta').value;
  if (!reason || !newEta) {
    alert('Harap isi alasan dan estimasi baru.');
    return;
  }
  try {
    await apiRequest(`/api/transactions/${txId}/delay`, 'POST', {
      delay_reason: reason,
      reason: reason,
      new_estimated_completion_time: new Date(newEta).toISOString()
    });
    alert('Notifikasi keterlambatan berhasil dikirim ke pelanggan.');
    closeModal();
    if (state.currentScreen === 'tracking') {
      viewTrackingDetail(txId);
    } else if (state.currentScreen === 'dashboard' || state.currentScreen === 'history') {
      navigateTo(state.currentScreen, state.currentSubTab || null, false);
    }
  } catch (e) {
    alert('Gagal mengirim pemberitahuan: ' + e.message);
  }
}


// ============================================================================
// SCHEDULE MAINTENANCE MODAL (OWNER / STAFF)
// ============================================================================

async function openScheduleMaintenanceModal(machineId) {
  try {
    const machines = await apiRequest('/api/machines');
    const m = machines.find(item => item.id === machineId);
    if (!m) {
      alert('Data mesin tidak ditemukan.');
      return;
    }
    const now = new Date();
    const defaultMaintTime = new Date(now.getTime() + 2 * 3600000 - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

    const html = `
      <div class="space-y-4">
        <div class="flex items-center justify-between pb-2 border-b border-slate-100">
          <div class="flex items-center space-x-2">
            <div class="w-8 h-8 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center font-bold">
              <i class="fa-solid fa-wrench"></i>
            </div>
            <div>
              <h3 class="text-sm font-bold text-slate-900">Jadwalkan Perbaikan Mesin</h3>
              <span class="text-xs font-mono text-brand-600 font-bold">${m.machine_code} - ${m.name}</span>
            </div>
          </div>
          <button onclick="closeModal()" class="text-slate-400 hover:text-slate-600 text-sm">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>

        <form onsubmit="handleScheduleMaintenanceSubmit(event, ${m.id})" class="space-y-3 text-xs">
          <div>
            <label class="block font-bold text-slate-700 mb-1">Waktu Penjadwalan Perbaikan <span class="text-rose-500">*</span></label>
            <input type="datetime-local" id="modal-maint-time" required value="${m.maintenance_scheduled_at ? m.maintenance_scheduled_at.slice(0, 16) : defaultMaintTime}"
              class="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-rose-500 font-medium">
          </div>

          <div>
            <label class="block font-bold text-slate-700 mb-1">Catatan / Detail Masalah Teknis <span class="text-rose-500">*</span></label>
            <textarea id="modal-maint-notes" required rows="3" placeholder="Contoh: Penggantian sabuk penggerak & pembersihan filter koin berkala"
              class="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-rose-500">${m.maintenance_notes || ''}</textarea>
          </div>

          <div class="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-[11px] text-rose-900">
            <i class="fa-solid fa-triangle-exclamation text-rose-600 mr-1"></i>
            Mesin yang dijadwalkan perbaikan otomatis berstatus rusak dan dinonaktifkan dari pemilihan antrean transaksi.
          </div>

          <div class="pt-2 flex space-x-2">
            <button type="button" onclick="closeModal()" class="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition">
              Batal
            </button>
            <button type="submit" class="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl shadow-md transition">
              Simpan Jadwal Perbaikan
            </button>
          </div>
        </form>
      </div>
    `;
    openModal(html);
  } catch (e) {
    alert('Gagal membuka dialog perbaikan: ' + e.message);
  }
}

async function handleScheduleMaintenanceSubmit(event, machineId) {
  event.preventDefault();
  const timeVal = document.getElementById('modal-maint-time').value;
  const notesVal = document.getElementById('modal-maint-notes').value.trim();
  if (!timeVal || !notesVal) {
    alert('Harap isi tanggal jadwal dan catatan pemeliharaan.');
    return;
  }
  try {
    const isoTime = new Date(timeVal).toISOString();
    await apiRequest(`/api/machines/${machineId}/schedule_maintenance`, 'POST', {
      maintenance_scheduled_at: isoTime,
      scheduled_at: isoTime,
      maintenance_notes: notesVal,
      notes: notesVal
    });
    alert('Jadwal pemeliharaan mesin berhasil dicatat.');
    closeModal();
    if (state.currentScreen === 'machines' || state.currentScreen === 'dashboard') {
      navigateTo(state.currentScreen, null, false);
    }
  } catch (e) {
    alert('Gagal menjadwalkan perbaikan: ' + e.message);
  }
}


// ============================================================================
// TOGGLE HIDE / SHOW STATUS MESIN DI DASHBOARD STAF
// ============================================================================
function toggleMachineStatusPanel() {
  const grid = document.getElementById('machine-status-grid');
  const btn = document.getElementById('btn-toggle-machines');
  const icon = document.getElementById('icon-toggle-machines');
  const label = document.getElementById('label-toggle-machines');
  if (!grid) return;

  const isHidden = grid.classList.contains('hidden') || grid.style.display === 'none';
  if (isHidden) {
    // Tampilkan
    grid.classList.remove('hidden');
    grid.style.display = '';
    localStorage.setItem('hide_machine_status', 'false');
    if (label) label.textContent = 'Sembunyikan';
    if (icon) icon.className = 'fa-solid fa-eye-slash text-[10px]';
    if (btn) {
      btn.className = 'flex items-center space-x-1.5 text-[11px] font-bold px-2.5 py-1 rounded-xl border transition bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200';
    }
  } else {
    // Sembunyikan
    grid.classList.add('hidden');
    grid.style.display = 'none';
    localStorage.setItem('hide_machine_status', 'true');
    if (label) label.textContent = 'Tampilkan';
    if (icon) icon.className = 'fa-solid fa-eye text-[10px]';
    if (btn) {
      btn.className = 'flex items-center space-x-1.5 text-[11px] font-bold px-2.5 py-1 rounded-xl border transition bg-brand-50 hover:bg-brand-100 text-brand-700 border-brand-200';
    }
  }
}

function initMachineStatusPanel() {
  const isHidden = localStorage.getItem('hide_machine_status') === 'true';
  const grid = document.getElementById('machine-status-grid');
  const btn = document.getElementById('btn-toggle-machines');
  const icon = document.getElementById('icon-toggle-machines');
  const label = document.getElementById('label-toggle-machines');

  if (grid) {
    if (isHidden) {
      grid.classList.add('hidden');
      grid.style.display = 'none';
      if (label) label.textContent = 'Tampilkan';
      if (icon) icon.className = 'fa-solid fa-eye text-[10px]';
      if (btn) {
        btn.className = 'flex items-center space-x-1.5 text-[11px] font-bold px-2.5 py-1 rounded-xl border transition bg-brand-50 hover:bg-brand-100 text-brand-700 border-brand-200';
      }
    } else {
      grid.classList.remove('hidden');
      grid.style.display = '';
      if (label) label.textContent = 'Sembunyikan';
      if (icon) icon.className = 'fa-solid fa-eye-slash text-[10px]';
      if (btn) {
        btn.className = 'flex items-center space-x-1.5 text-[11px] font-bold px-2.5 py-1 rounded-xl border transition bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200';
      }
    }
  }
}

// ============================================================================
// QUICK MACHINE STATUS CONTROL MODAL (FOR STAFF / OWNER)
// ============================================================================
async function openQuickMachineControlModal(machineId) {
  try {
    const machines = await apiRequest('/api/machines');
    const m = machines.find(item => item.id === machineId);
    if (!m) {
      alert('Data mesin tidak ditemukan.');
      return;
    }

    const isAvail = m.status === 'available';
    const isInUse = m.status === 'in_use';
    const isMaint = m.status === 'maintenance';

    const html = `
      <div class="space-y-4">
        <div class="flex items-center justify-between pb-2 border-b border-slate-100">
          <div class="flex items-center space-x-2">
            <div class="w-8 h-8 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center font-bold">
              <i class="fa-solid fa-gears"></i>
            </div>
            <div>
              <h3 class="text-sm font-bold text-slate-900">Kelola Status Mesin</h3>
              <span class="text-xs font-mono text-brand-600 font-bold">${m.machine_code} - ${m.name}</span>
            </div>
          </div>
          <button onclick="closeModal()" class="text-slate-400 hover:text-slate-600 text-sm">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>

        <div class="p-3 bg-slate-50 rounded-2xl border border-slate-200 text-xs space-y-1">
          <div class="flex justify-between">
            <span class="text-slate-500">Tipe & Kapasitas:</span>
            <span class="font-bold text-slate-800">${m.machine_type === 'washer' ? 'Mesin Cuci' : m.machine_type === 'dryer' ? 'Pengering' : 'All-in-1'} ${m.capacity_kg} kg</span>
          </div>
          <div class="flex justify-between">
            <span class="text-slate-500">Status Saat Ini:</span>
            <span class="font-extrabold ${isAvail ? 'text-emerald-700' : isInUse ? 'text-amber-700' : 'text-rose-700'}">
              ${isAvail ? '✓ Tersedia' : isInUse ? '⏳ Sedang Digunakan' : '⚠️ Rusak / Perbaikan'}
            </span>
          </div>
          ${m.maintenance_notes ? `
            <div class="pt-1 text-[10px] text-rose-600 border-t border-slate-200/80">
              Catatan: <i>${m.maintenance_notes}</i>
            </div>
          ` : ''}
        </div>

        <!-- 1-Click Status Selection Buttons -->
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-2">Ubah Status Mesin Menjadi:</label>
          <div class="space-y-2">
            <button type="button" onclick="quickSetMachineStatus(${m.id}, 'available')" 
              class="w-full p-2.5 bg-emerald-50 hover:bg-emerald-100 border-2 ${isAvail ? 'border-emerald-500 ring-1 ring-emerald-400' : 'border-emerald-200'} rounded-xl text-left flex items-center justify-between transition">
              <div class="flex items-center space-x-2.5">
                <span class="w-3 h-3 rounded-full bg-emerald-500"></span>
                <div>
                  <div class="text-xs font-bold text-emerald-950">Tersedia</div>
                  <div class="text-[10px] text-emerald-700">Mesin kosong dan siap dialokasikan ke cucian baru</div>
                </div>
              </div>
              ${isAvail ? '<i class="fa-solid fa-circle-check text-emerald-600 text-sm"></i>' : ''}
            </button>

            <button type="button" onclick="quickSetMachineStatus(${m.id}, 'in_use')" 
              class="w-full p-2.5 bg-amber-50 hover:bg-amber-100 border-2 ${isInUse ? 'border-amber-500 ring-1 ring-amber-400' : 'border-amber-200'} rounded-xl text-left flex items-center justify-between transition">
              <div class="flex items-center space-x-2.5">
                <span class="w-3 h-3 rounded-full bg-amber-500 animate-pulse"></span>
                <div>
                  <div class="text-xs font-bold text-amber-950">Sedang Digunakan</div>
                  <div class="text-[10px] text-amber-700">Mesin sedang berputar menjalankan siklus cucian</div>
                </div>
              </div>
              ${isInUse ? '<i class="fa-solid fa-circle-check text-amber-600 text-sm"></i>' : ''}
            </button>

            <button type="button" onclick="closeModal(); openScheduleMaintenanceModal(${m.id})" 
              class="w-full p-2.5 bg-rose-50 hover:bg-rose-100 border-2 ${isMaint ? 'border-rose-500 ring-1 ring-rose-400' : 'border-rose-200'} rounded-xl text-left flex items-center justify-between transition">
              <div class="flex items-center space-x-2.5">
                <span class="w-3 h-3 rounded-full bg-rose-500"></span>
                <div>
                  <div class="text-xs font-bold text-rose-950">Rusak / Perbaikan</div>
                  <div class="text-[10px] text-rose-700">Nonaktifkan mesin dan catat jadwal perbaikan</div>
                </div>
              </div>
              <i class="fa-solid fa-wrench text-rose-500 text-sm"></i>
            </button>
          </div>
        </div>

        <button type="button" onclick="closeModal()" class="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl">
          Tutup
        </button>
      </div>
    `;
    openModal(html);
  } catch (e) {
    alert('Gagal membuka kontrol mesin: ' + e.message);
  }
}

async function quickSetMachineStatus(machineId, status) {
  try {
    await apiRequest(`/api/machines/${machineId}/status?status=${status}`, 'PUT');
    closeModal();
    if (['dashboard', 'machines'].includes(state.currentScreen)) {
      navigateTo(state.currentScreen, null, false);
    }
  } catch (e) {
    alert('Gagal memperbarui status mesin: ' + e.message);
  }
}

window.openQuickMachineControlModal = openQuickMachineControlModal;
window.quickSetMachineStatus = quickSetMachineStatus;
window.deleteService = deleteService;
window.completeMachineMaintenance = completeMachineMaintenance;
window.confirmLogoutModal = confirmLogoutModal;
window.logout = logout;
window.openAddServiceModal = openAddServiceModal;
window.openEditServiceModal = openEditServiceModal;
window.handleAddServiceSubmit = handleAddServiceSubmit;
window.handleEditServiceSubmit = handleEditServiceSubmit;
window.applyTrackingPreset = applyTrackingPreset;
window.renderTrackingModalPreview = renderTrackingModalPreview;
window.openManualStatusModal = openManualStatusModal;
window.handleManualStatusSubmit = handleManualStatusSubmit;
window.openShelfModal = openShelfModal;
window.handleShelfSubmit = handleShelfSubmit;
window.openDryerSelectModal = openDryerSelectModal;
window.handleDryerSelectSubmit = handleDryerSelectSubmit;
window.openAddShelfModal = openAddShelfModal;
window.handleAddShelfSubmit = handleAddShelfSubmit;
window.openEditShelfModal = openEditShelfModal;
window.handleEditShelfSubmit = handleEditShelfSubmit;
window.deleteShelf = deleteShelf;
window.openRestockModal = openRestockModal;
window.handleRestockSubmit = handleRestockSubmit;
window.openDeductPolicyModal = openDeductPolicyModal;
window.handleDeductPolicySubmit = handleDeductPolicySubmit;
window.openInventoryLogsModal = openInventoryLogsModal;
window.openAddInventoryItemModal = openAddInventoryItemModal;
window.handleAddInventoryItemSubmit = handleAddInventoryItemSubmit;
window.openPaymentModal = openPaymentModal;
window.openPickupPaymentModal = openPickupPaymentModal;
window.handlePickupPaymentSubmit = handlePickupPaymentSubmit;
window.advanceStatus = advanceStatus;
window.viewTrackingDetail = viewTrackingDetail;
window.openThermalReceiptModal = openThermalReceiptModal;
window.openDelayModal = openDelayModal;
window.openAddCustomerModal = openAddCustomerModal;
window.handleAddCustomerSubmit = handleAddCustomerSubmit;
window.openAddMachineModal = openAddMachineModal;
window.openEditMachineModal = openEditMachineModal;
window.deleteMachine = deleteMachine;
window.openScheduleMaintenanceModal = openScheduleMaintenanceModal;
window.navigateTo = navigateTo;
window.historyBack = historyBack;
window.closeModal = closeModal;

// Missing exports found by scan
window.markAllNotificationsRead = markAllNotificationsRead;
window.handleNotificationClick = handleNotificationClick;
window.togglePasswordVisibility = togglePasswordVisibility;
window.setEstimationPreset = setEstimationPreset;
window.filterHistory = filterHistory;
window.startOrderForCustomer = startOrderForCustomer;
window.openAddStaffModal = openAddStaffModal;
window.openEditProfileModal = openEditProfileModal;
window.testGoogleWebhookConnection = testGoogleWebhookConnection;
window.copyAppsScriptCode = copyAppsScriptCode;
window.copyImportDataFormula = copyImportDataFormula;
window.showNewPeriodModal = showNewPeriodModal;
window.hideNewPeriodModal = hideNewPeriodModal;
window.syncActivePeriod = syncActivePeriod;
window.reactivatePeriod = reactivatePeriod;
window.executeStaffFastSearch = executeStaffFastSearch;
window.openQRScannerModal = openQRScannerModal;
window.copyToClipboard = copyToClipboard;
window.downloadExportExcel = downloadExportExcel;
window.downloadExportCsv = downloadExportCsv;
window.recalculateTransactionForm = recalculateTransactionForm;
window.handleNewTransactionSubmit = handleNewTransactionSubmit;
window.handleCustomETAChange = handleCustomETAChange;
window.printOrderReceipt = printOrderReceipt;
window.printOrderQRLabel = printOrderQRLabel;
window.executeCustomerTrackingSearch = executeCustomerTrackingSearch;
window.setStaffOrderFilter = setStaffOrderFilter;
window.toggleMachineStatusPanel = toggleMachineStatusPanel;
window.handlePaymentSubmit = handlePaymentSubmit;
window.deleteCustomerAccount = deleteCustomerAccount;
window.deleteStaffAccount = deleteStaffAccount;
window.toggleStaffActive = toggleStaffActive;
window.confirmAdvanceStatus = confirmAdvanceStatus;
window.handleAddStaffSubmit = handleAddStaffSubmit;
window.handleEditProfileSubmit = handleEditProfileSubmit;


// Modal Pop Up Unduh Format Berkas (PDF, Excel, CSV)
function openExportChoiceModal() {
  const html = `
    <div class="space-y-4">
      <div class="flex items-center justify-between border-b border-slate-100 pb-2.5">
        <div class="flex items-center space-x-2">
          <div class="w-8 h-8 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center font-bold text-sm">
            <i class="fa-solid fa-download"></i>
          </div>
          <div>
            <h3 class="text-sm font-bold text-slate-900">Unduh Data Laporan</h3>
            <p class="text-[10px] text-slate-400">Pilih format berkas yang ingin diunduh</p>
          </div>
        </div>
        <button onclick="closeModal()" class="text-slate-400 hover:text-slate-600 text-sm">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>

      <div class="space-y-2.5">
        <!-- 1. PDF -->
        <button onclick="window.open('/api/export/report.pdf', '_blank'); closeModal();" 
          class="w-full p-3 bg-rose-50 hover:bg-rose-100/80 border border-rose-200/80 rounded-2xl text-left transition flex items-center justify-between group">
          <div class="flex items-center space-x-3">
            <div class="w-10 h-10 rounded-xl bg-rose-600 text-white flex items-center justify-center text-lg shadow-xs group-hover:scale-105 transition">
              <i class="fa-solid fa-file-pdf"></i>
            </div>
            <div>
              <div class="text-xs font-extrabold text-rose-950">Dokumen PDF (.pdf)</div>
              <div class="text-[10px] text-rose-700 mt-0.5">Format cetak landscape rapi & siap print</div>
            </div>
          </div>
          <i class="fa-solid fa-chevron-right text-xs text-rose-600 group-hover:translate-x-1 transition"></i>
        </button>

        <!-- 2. Excel -->
        <button onclick="window.open('/api/export/transactions.xlsx', '_blank'); closeModal();" 
          class="w-full p-3 bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-200/80 rounded-2xl text-left transition flex items-center justify-between group">
          <div class="flex items-center space-x-3">
            <div class="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center text-lg shadow-xs group-hover:scale-105 transition">
              <i class="fa-solid fa-file-excel"></i>
            </div>
            <div>
              <div class="text-xs font-extrabold text-emerald-950">Microsoft Excel (.xlsx)</div>
              <div class="text-[10px] text-emerald-700 mt-0.5">Spreadsheet berwarna lengkap dengan formula tabel</div>
            </div>
          </div>
          <i class="fa-solid fa-chevron-right text-xs text-emerald-600 group-hover:translate-x-1 transition"></i>
        </button>

        <!-- 3. CSV -->
        <button onclick="window.open('/api/export/transactions.csv', '_blank'); closeModal();" 
          class="w-full p-3 bg-sky-50 hover:bg-sky-100/80 border border-sky-200/80 rounded-2xl text-left transition flex items-center justify-between group">
          <div class="flex items-center space-x-3">
            <div class="w-10 h-10 rounded-xl bg-sky-600 text-white flex items-center justify-center text-lg shadow-xs group-hover:scale-105 transition">
              <i class="fa-solid fa-file-csv"></i>
            </div>
            <div>
              <div class="text-xs font-extrabold text-sky-950">Data CSV (.csv)</div>
              <div class="text-[10px] text-sky-700 mt-0.5">Format universal untuk Google Sheets & Excel</div>
            </div>
          </div>
          <i class="fa-solid fa-chevron-right text-xs text-sky-600 group-hover:translate-x-1 transition"></i>
        </button>
      </div>

      <div class="pt-1 text-center">
        <button onclick="closeModal()" class="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition">
          Batal
        </button>
      </div>
    </div>
  `;
  openModal(html);
}
window.openExportChoiceModal = openExportChoiceModal;
