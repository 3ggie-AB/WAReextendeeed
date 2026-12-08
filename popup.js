// Popup ikon toolbar: status ekstensi, tombol buka WhatsApp Web, info privasi & ketentuan.
document.getElementById('version').textContent = 'v' + chrome.runtime.getManifest().version;

const statusBox = document.getElementById('status');
const statusTitle = document.getElementById('status-title');
const statusText = document.getElementById('status-text');
const btnOpen = document.getElementById('btn-open');

chrome.tabs.query({ url: 'https://web.whatsapp.com/*' }).then((tabs) => {
  if (tabs.length) {
    statusTitle.textContent = 'Ekstensi aktif';
    statusText.textContent = 'Berjalan di WhatsApp Web';
    btnOpen.textContent = 'Buka Dashboard Stiker';
  } else {
    statusBox.classList.add('idle');
    statusTitle.textContent = 'Ekstensi aktif';
    statusText.textContent = 'WhatsApp Web belum dibuka';
  }
}).catch(() => {
  statusText.textContent = 'Siap dipakai di WhatsApp Web';
});

btnOpen.addEventListener('click', () => {
  // Dikerjakan service worker supaya tetap jalan walau popup tertutup saat tab berpindah
  chrome.runtime.sendMessage({ type: 'DRUPPY_OPEN_WHATSAPP' });
  window.close();
});
