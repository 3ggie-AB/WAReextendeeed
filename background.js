/**
 * WhatsappReextended - Background Service Worker
 * Popup ikon ekstensi -> buka WhatsApp Web (atau pindah ke tab yang sudah ada) lalu buka Dashboard.
 */

const WA_URL = 'https://web.whatsapp.com/';
const OPEN_FLAG = 'druppy_open_dashboard_at';

// Tandai agar content script membuka Dashboard begitu WhatsApp Web selesai dimuat
function flagOpenDashboard() {
  return chrome.storage.local.set({ [OPEN_FLAG]: Date.now() });
}

async function openWhatsAppWithDashboard() {
  const [tab] = await chrome.tabs.query({ url: 'https://web.whatsapp.com/*' });

  if (!tab) {
    await flagOpenDashboard();
    await chrome.tabs.create({ url: WA_URL, active: true });
    return;
  }

  await chrome.tabs.update(tab.id, { active: true });
  await chrome.windows.update(tab.windowId, { focused: true });

  try {
    await chrome.tabs.sendMessage(tab.id, { type: 'DRUPPY_OPEN_DASHBOARD' });
  } catch (e) {
    // Tab dibuka sebelum ekstensi terpasang/di-reload: content script belum ada, muat ulang tab
    await flagOpenDashboard();
    await chrome.tabs.reload(tab.id);
  }
}

// Tombol "Buka WhatsApp Web" di popup ikon toolbar
chrome.runtime.onMessage.addListener((msg) => {
  if (msg && msg.type === 'DRUPPY_OPEN_WHATSAPP') {
    openWhatsAppWithDashboard().catch((e) => console.error('[WhatsappReextended] Gagal membuka WhatsApp:', e));
  }
});

// Baru dipasang: langsung buka WhatsApp Web supaya pengguna tahu ekstensi ini jalan di sana
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    // Beri jeda supaya tab WhatsApp yang sedang dimuat sempat terdeteksi (hindari tab dobel)
    setTimeout(() => openWhatsAppWithDashboard().catch(() => {}), 1500);
  }
});
