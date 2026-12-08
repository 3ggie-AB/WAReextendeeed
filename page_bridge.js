/**
 * WhatsappReextended - WhatsApp Web Sticker Manager
 * Page Bridge Script (Runs in MAIN world to interact with window.WPP)
 */

(function () {
  'use strict';

  if (window.__reextended_bridge_injected) return;
  window.__reextended_bridge_injected = true;

  console.log('[WhatsappReextended Bridge] Initializing in WhatsApp Web context...');

  let isReady = false;

  function checkWppReady() {
    if (window.WPP) {
      if (window.WPP.isReady || (window.WPP.webpack && window.WPP.webpack.isReady)) {
        isReady = true;
        console.log('[WhatsappReextended Bridge] WhatsApp Web & WPP are ready for native stickers!');
        window.postMessage({ type: 'DRUPPY_WPP_READY' }, '*');
        return;
      }
      if (window.WPP.webpack && typeof window.WPP.webpack.onReady === 'function') {
        window.WPP.webpack.onReady(() => {
          isReady = true;
          console.log('[WhatsappReextended Bridge] WhatsApp Web & WPP are ready for native stickers!');
          window.postMessage({ type: 'DRUPPY_WPP_READY' }, '*');
        });
      }
    }
    if (!isReady) {
      setTimeout(checkWppReady, 400);
    }
  }

  checkWppReady();

  // Helper to convert dataURL string to File object to avoid regex issues in wppconnect
  function dataURLtoFile(dataurl, filename) {
    try {
      const arr = dataurl.split(',');
      const mimeMatch = arr[0].match(/:(.*?);/);
      const mime = (mimeMatch && mimeMatch[1]) || 'image/webp';
      const bstr = atob(arr[1]);
      let n = bstr.length;
      const u8arr = new Uint8Array(n);
      while (n--) {
        u8arr[n] = bstr.charCodeAt(n);
      }
      return new File([u8arr], filename, { type: mime });
    } catch (e) {
      console.warn('[WhatsappReextended Bridge] dataURLtoFile conversion fallback:', e);
      return dataurl;
    }
  }

  // WebP animasi = chunk VP8X dengan flag animasi (bit 0x02)
  async function isAnimatedWebpFile(file) {
    try {
      if (!(file instanceof Blob)) return false;
      const b = new Uint8Array(await file.slice(0, 21).arrayBuffer());
      if (b.length < 21) return false;
      const tag = (o) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
      return tag(0) === 'RIFF' && tag(8) === 'WEBP' && tag(12) === 'VP8X' && (b[20] & 0x02) !== 0;
    } catch (e) {
      return false;
    }
  }

  // WhatsApp mengubah stiker jadi gambar diam saat diproses, lalu hook WPP mengembalikan
  // file animasinya. Tanpa isAnimated=true, HP penerima menampilkan stiker sebagai gambar diam.
  // Flag di-set pada pesan begitu masuk ke chat (sebelum upload/enkripsi selesai).
  function markNextStickerAnimated(chat) {
    const msgs = chat && chat.msgs;
    if (!msgs || typeof msgs.on !== 'function') return () => {};
    const onAdd = (msg) => {
      try {
        if (!msg || msg.type !== 'sticker' || !(msg.id && msg.id.fromMe)) return;
        msg.isAnimated = true;
        if (msg.mediaData) msg.mediaData.isAnimated = true;
        console.log('[WhatsappReextended Bridge] Stiker ditandai animasi:', msg.id && msg.id._serialized);
        stop();
      } catch (e) {
        console.warn('[WhatsappReextended Bridge] Gagal menandai stiker animasi:', e);
      }
    };
    const stop = () => { try { msgs.off('add', onAdd); } catch (e) {} };
    msgs.on('add', onAdd);
    setTimeout(stop, 30000);
    return stop;
  }

  // --- STIKER BERSUARA ---
  // WhatsApp Web sudah punya jalur kirim stiker bersuara: StickerMessage.audioMessage dibangun
  // dari msg.stickerAudio. Audionya (Ogg Opus) di-upload terpisah lewat upload manager WhatsApp,
  // lalu hasilnya ditempel ke stiker sebagai stickerAudio.
  const STICKER_AUDIO_MIME = 'audio/ogg; codecs=opus';

  function waRequire(name) {
    try {
      return typeof window.require === 'function' ? window.require(name) : null;
    } catch (e) {
      return null;
    }
  }

  async function uploadStickerAudio(audioDataUrl, duration, chatWid) {
    const uploader = waRequire('WAWebUploadManager');
    const qplMod = waRequire('WAWebStartMediaUploadQpl');
    const utils = waRequire('WAWebSoundStickerUtils');
    if (!uploader || !uploader.encryptAndUpload || !qplMod || !utils) {
      throw new Error('WhatsApp Web versi ini belum mendukung stiker bersuara');
    }

    const bytes = new Uint8Array(await (await fetch(audioDataUrl)).arrayBuffer());
    const blob = new Blob([bytes], { type: STICKER_AUDIO_MIME });
    const uploaded = await uploader.encryptAndUpload({
      blob,
      type: 'audio',
      signal: new AbortController().signal,
      userUploadAttemptCount: 0,
      forwardedFromWeb: false,
      onProgress: () => {},
      onFinalize: () => {},
      isViewOnce: false,
      isHdPhoto: false,
      uploadQpl: qplMod.startMediaUploadQpl({ entryPoint: 'upload', mediaType: 'audio' })
    });

    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    let bin = '';
    for (let i = 0; i < digest.length; i++) bin += String.fromCharCode(digest[i]);

    const stickerAudio = {
      deprecatedMms3Url: uploaded.url,
      directPath: uploaded.directPath,
      mediaKey: uploaded.mediaKey,
      mediaKeyTimestamp: uploaded.mediaKeyTimestamp,
      filehash: btoa(bin),
      encFilehash: uploaded.encFilehash,
      size: bytes.length,
      mimetype: STICKER_AUDIO_MIME,
      duration: Math.max(1, Math.round(duration || 1))
    };

    const sendable = utils.getSendableStickerAudio(stickerAudio, chatWid);
    if (!sendable) {
      throw new Error('Stiker bersuara tidak bisa dikirim ke chat ini (atau belum aktif di akun ini)');
    }
    return sendable;
  }

  // Cari stickerAudio milik stiker yang ditampilkan elemen ini (gambar di chat atau di modal
  // penampil stiker) lewat React fiber. Pesan stiker (msg) dan StickerModel sama-sama punya
  // properti stickerAudio. Mengembalikan undefined bila tidak ketemu, null bila stiker tanpa suara.
  // Cari data stiker (pesan stiker atau StickerModel) milik elemen ini lewat React fiber.
  // Mengembalikan { audio, lottie } atau null bila tidak ketemu.
  function findStickerInfoForElement(startEl) {
    let el = startEl;
    for (let up = 0; el && up < 12; up++, el = el.parentElement) {
      const key = Object.keys(el).find(k => k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$'));
      let fiber = key && el[key];
      for (let depth = 0; fiber && depth < 80; depth++, fiber = fiber.return) {
        const props = fiber.memoizedProps;
        if (!props || typeof props !== 'object') continue;
        for (const name of Object.keys(props)) {
          const v = props[name];
          if (!v || typeof v !== 'object') continue;
          try {
            if (v.type !== 'sticker') continue;
            const isMsg = !!(v.id && v.id.remote);
            const isStickerModel = typeof v.id === 'string' && !!v.directPath && !!v.mediaKey;
            if (!isMsg && !isStickerModel) continue;
            return { audio: v.stickerAudio || null, lottie: getLottieRef(v), msgKey: isMsg ? v.id.id : null };
          } catch (e) { /* lanjut cari */ }
        }
      }
    }
    return null;
  }

  // Stiker resmi WhatsApp yang terlihat 3D memakai format Lottie (file .was, mimetype application/was).
  // File-nya ditandatangani Meta, jadi tidak bisa dibuat ulang: yang disimpan adalah referensi
  // media aslinya, lalu dikirim ulang lewat jalur kirim stiker bawaan WhatsApp.
  function getLottieRef(v) {
    const md = v.mediaData || {};
    const mimetype = v.mimetype || md.mimetype || '';
    const isLottie = mimetype === 'application/was' || v.isLottie === true || md.isLottie === true;
    if (!isLottie || !v.directPath || !v.mediaKey || !v.filehash) return null;
    const ts = v.mediaKeyTimestamp;
    const premium = v.stickerPremiumStatus != null ? v.stickerPremiumStatus : md.stickerPremiumStatus;
    return {
      premium: premium != null ? Number(premium) : undefined,
      id: v.filehash,
      deprecatedMms3Url: v.deprecatedMms3Url || undefined,
      directPath: v.directPath,
      filehash: v.filehash,
      encFilehash: v.encFilehash,
      mediaKey: v.mediaKey,
      mediaKeyTimestamp: typeof ts === 'number' ? ts : (ts ? Number(ts) : 0),
      mimetype: 'application/was',
      width: v.width || md.fullWidth || 512,
      height: v.height || md.fullHeight || 512,
      size: v.size || md.size || undefined
    };
  }

  // Stiker Lottie bisa punya animasi kedua (animation_secondary.json) yang tampil layar penuh
  // saat stiker diketuk. File .was dikirim apa adanya, jadi efek ini ikut terkirim; di sini hanya
  // dicek untuk ditampilkan sebagai tag.
  async function lottieHasSecondaryAnimation(ref) {
    const url = ref.deprecatedMms3Url || ('https://mmg.whatsapp.net' + ref.directPath);
    const enc = new Uint8Array(await (await fetch(url)).arrayBuffer());
    const ikm = await crypto.subtle.importKey('raw', b64ToBytes(ref.mediaKey), 'HKDF', false, ['deriveBits']);
    const keys = new Uint8Array(await crypto.subtle.deriveBits({
      name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: new TextEncoder().encode('WhatsApp Image Keys')
    }, ikm, 112 * 8));
    const aesKey = await crypto.subtle.importKey('raw', keys.slice(16, 48), { name: 'AES-CBC' }, false, ['decrypt']);
    const zip = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-CBC', iv: keys.slice(0, 16) }, aesKey, enc.slice(0, -10)));
    // Nama file di ZIP tersimpan polos (central directory), cukup dicari sebagai teks
    return new TextDecoder('latin1').decode(zip).includes('animation_secondary');
  }

  // Pratinjau stiker Lottie: WhatsApp merender Lottie sebagai SVG, jadi frame yang sedang tampil
  // diserialisasi lalu digambar ke canvas 512x512.
  function findRenderedLottieSvg(elements) {
    for (const start of elements) {
      if (!start || !start.isConnected) continue;
      for (let c = start, lv = 0; c && lv < 10; c = c.parentElement, lv++) {
        const svg = Array.from(c.querySelectorAll('svg')).find(s => {
          const r = s.getBoundingClientRect();
          return r.width >= 60 && r.height >= 60 && s.getAttribute('role') !== 'status';
        });
        if (svg) return svg;
      }
    }
    return null;
  }

  async function renderLottiePreview(elements) {
    // Lottie baru dirender setelah file-nya selesai diunduh; tunggu sebentar bila masih loading
    let svg = findRenderedLottieSvg(elements);
    for (let i = 0; !svg && i < 14; i++) {
      await new Promise(r => setTimeout(r, 300));
      svg = findRenderedLottieSvg(elements);
    }
    if (!svg) return null;
    const clone = svg.cloneNode(true);
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const r = svg.getBoundingClientRect();
    if (!clone.getAttribute('viewBox')) clone.setAttribute('viewBox', `0 0 ${r.width} ${r.height}`);
    clone.setAttribute('width', '512');
    clone.setAttribute('height', '512');
    const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(clone));
    const img = new Image();
    await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; img.src = url; });
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    canvas.getContext('2d').drawImage(img, 0, 0, 512, 512);
    return canvas.toDataURL('image/webp', 0.9);
  }

  const b64ToBytes = (s) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function sha256B64(bytes) {
    const d = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    let bin = '';
    for (let i = 0; i < d.length; i++) bin += String.fromCharCode(d[i]);
    return btoa(bin);
  }

  // Unduh langsung dari CDN WhatsApp lalu dekripsi (HKDF "WhatsApp Audio Keys" + AES-CBC),
  // dicek dengan HMAC dan filehash. Tidak bergantung pada cache internal WhatsApp.
  async function fetchAndDecryptAudio(sa) {
    const url = sa.deprecatedMms3Url || ('https://mmg.whatsapp.net' + sa.directPath);
    const res = await fetch(url);
    if (!res.ok) throw new Error('Unduh audio gagal: HTTP ' + res.status);
    const enc = new Uint8Array(await res.arrayBuffer());
    const ikm = await crypto.subtle.importKey('raw', b64ToBytes(sa.mediaKey), 'HKDF', false, ['deriveBits']);
    const keys = new Uint8Array(await crypto.subtle.deriveBits({
      name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: new TextEncoder().encode('WhatsApp Audio Keys')
    }, ikm, 112 * 8));
    const iv = keys.slice(0, 16);
    const file = enc.slice(0, -10);
    const mac = enc.slice(-10);
    const hmacKey = await crypto.subtle.importKey('raw', keys.slice(48, 80), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const signed = new Uint8Array(iv.length + file.length);
    signed.set(iv);
    signed.set(file, iv.length);
    const sig = new Uint8Array(await crypto.subtle.sign('HMAC', hmacKey, signed));
    if (!mac.every((v, i) => v === sig[i])) throw new Error('MAC audio tidak cocok');
    const aesKey = await crypto.subtle.importKey('raw', keys.slice(16, 48), { name: 'AES-CBC' }, false, ['decrypt']);
    const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-CBC', iv }, aesKey, file));
    if (sa.filehash && (await sha256B64(plain)) !== sa.filehash) throw new Error('Hash audio tidak cocok');
    return plain;
  }

  // Cadangan: downloader bawaan WhatsApp (bisa mengembalikan data kosong dari cache-nya)
  async function downloadAudioViaWhatsApp(sa) {
    const dm = waRequire('WAWebDownloadManager');
    const qplMod = waRequire('WAWebStartMediaDownloadQpl');
    const originMod = waRequire('WAWebWamEnumDownloadOriginType');
    if (!dm || !dm.downloadManager || !qplMod) throw new Error('Modul unduh WhatsApp tidak ditemukan');
    const origins = (originMod && originMod.DOWNLOAD_ORIGIN_TYPE) || {};
    const buf = await dm.downloadManager.downloadAndMaybeDecrypt({
      directPath: sa.directPath,
      encFilehash: sa.encFilehash,
      filehash: sa.filehash,
      mediaKey: sa.mediaKey,
      mediaKeyTimestamp: sa.mediaKeyTimestamp,
      mimetype: sa.mimetype,
      type: 'audio',
      signal: new AbortController().signal,
      userDownloadAttemptCount: 0,
      downloadQpl: qplMod.startMediaDownloadQpl({ entryPoint: 'StickerAudio' }),
      downloadOrigin: origins.CHAT_PERSONAL !== undefined ? origins.CHAT_PERSONAL : Object.values(origins)[0]
    });
    const bytes = new Uint8Array(buf || new ArrayBuffer(0));
    if (!bytes.length) throw new Error('Downloader WhatsApp mengembalikan data kosong');
    return bytes;
  }

  async function downloadStickerAudio(sa) {
    let bytes;
    try {
      bytes = await fetchAndDecryptAudio(sa);
    } catch (e) {
      console.warn('[WhatsappReextended Bridge] Unduh langsung gagal, coba downloader WhatsApp:', e);
      bytes = await downloadAudioViaWhatsApp(sa);
    }
    const blob = new Blob([bytes], { type: (sa.mimetype || 'audio/ogg').split(';')[0] });
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    return { dataUrl, mimetype: sa.mimetype || '', duration: sa.duration || 0 };
  }

  // Helper to extract actively quoted/reply message in WhatsApp Web
  function getActiveQuotedMsg(activeChat) {
    try {
      // 1. Direct model properties on activeChat
      if (activeChat) {
        if (activeChat.composeQuotedMsg) return activeChat.composeQuotedMsg;
        if (activeChat.quotedMsg) return activeChat.quotedMsg;
        if (typeof activeChat.getComposeContents === 'function') {
          const contents = activeChat.getComposeContents();
          if (contents && contents.quotedMsg) return contents.quotedMsg;
        }
        if (activeChat.composeContents && activeChat.composeContents.quotedMsg) {
          return activeChat.composeContents.quotedMsg;
        }
      }

      // 2. DOM inspection for active reply/quote bar in footer
      const footer = document.querySelector('#main footer');
      if (!footer) return null;

      // When replying, WhatsApp Web renders a close/cancel button for quoted message (x or close icon)
      const closeBtn = footer.querySelector('span[data-icon="x"], span[data-icon="close"], span[data-icon="cancel"]')
        ?.closest('button, [role="button"]');

      if (!closeBtn) return null;

      // Find the reply container (the bar holding the quote preview)
      let el = closeBtn;
      while (el && el !== footer) {
        // Inspect React Fiber
        const reactKey = Object.keys(el).find(k => k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$'));
        if (reactKey) {
          let fiber = el[reactKey];
          let depth = 0;
          while (fiber && depth < 25) {
            const props = fiber.memoizedProps;
            if (props) {
              if (props.quotedMsg) return props.quotedMsg;
              if (props.msg) return props.msg;
              if (props.message) return props.message;
              if (props.quotedMessage) return props.quotedMessage;
              if (props.quotedMsgId) return props.quotedMsgId;
            }
            fiber = fiber.return;
            depth++;
          }
        }
        el = el.parentElement;
      }
    } catch (e) {
      console.warn('[WhatsappReextended Bridge] getActiveQuotedMsg error:', e);
    }
    return null;
  }

  // Listen for sticker send requests from content.js
  window.addEventListener('message', async (event) => {
    if (!event.data || typeof event.data !== 'object') return;

    if (event.data.type === 'DRUPPY_CHECK_READY') {
      window.postMessage({
        type: 'DRUPPY_READY_STATUS',
        isReady: !!(window.WPP && (window.WPP.isReady || (window.WPP.webpack && window.WPP.webpack.isReady)))
      }, '*');
      return;
    }

    if (event.data.type === 'DRUPPY_GET_STICKER_INFO') {
      const { token } = event.data;
      const reply = (payload) => window.postMessage(Object.assign({ type: 'DRUPPY_STICKER_INFO_RESULT', token }, payload), '*');
      const probes = Array.from(document.querySelectorAll(`[data-druppy-probe="${token}"]`));
      let info = null;
      for (const el of probes) {
        info = findStickerInfoForElement(el);
        if (info) break;
      }
      if (!info) return reply({ found: false, audio: null, lottie: null });

      let lottie = null;
      if (info.lottie) {
        let preview = null;
        // Tambahkan bubble chat pesan ini sebagai sumber pratinjau (modal penampil tidak selalu memakai SVG)
        const bubble = info.msgKey ? document.querySelector(`#main [data-id*="${info.msgKey}"]`) : null;
        let bubbleSticker = null;
        if (bubble) {
          // Stiker berurutan digabung dalam satu baris "grouped-sticker--ID1-ID2": pilih sesuai urutan ID
          const ids = (bubble.getAttribute('data-id') || '').replace(/^grouped-sticker--/, '').split('-');
          const containers = Array.from(bubble.querySelectorAll('[data-testid="sticker-container"]'));
          const idx = ids.indexOf(info.msgKey);
          bubbleSticker = (idx >= 0 && containers.length === ids.length) ? containers[idx] : (containers.length === 1 ? containers[0] : null);
        }
        try { preview = await renderLottiePreview(probes.concat(bubbleSticker ? [bubbleSticker] : [])); } catch (e) {
          console.warn('[WhatsappReextended Bridge] Pratinjau Lottie gagal:', e);
        }
        try { info.lottie.hasEffect = await lottieHasSecondaryAnimation(info.lottie); } catch (e) {
          console.warn('[WhatsappReextended Bridge] Cek animasi kedua Lottie gagal:', e);
        }
        lottie = { ref: info.lottie, preview };
        console.log('[WhatsappReextended Bridge] Stiker Lottie (3D) terdeteksi:', info.lottie.filehash);
      }

      let audio = null, error = null;
      if (info.audio) {
        try {
          audio = await downloadStickerAudio(info.audio);
          console.log('[WhatsappReextended Bridge] Suara stiker diunduh:', audio.mimetype, audio.dataUrl.length);
        } catch (err) {
          console.warn('[WhatsappReextended Bridge] Gagal mengambil suara stiker:', err);
          error = (err && err.message) || String(err);
        }
      }
      reply({ found: true, audio, lottie, error });
      return;
    }

    if (event.data.type === 'DRUPPY_SEND_LOTTIE_STICKER') {
      const reply = (success, message, error) => window.postMessage({ type: 'DRUPPY_NATIVE_SEND_RESULT', success, message, error }, '*');
      try {
        const sendAction = waRequire('WAWebSendStickerAction');
        const modelMod = waRequire('WAWebStickerModel');
        if (!sendAction || !sendAction.sendStickerToChat || !modelMod || !modelMod.StickerModel) {
          throw new Error('WhatsApp Web versi ini tidak mendukung kirim stiker Lottie');
        }
        const activeChat = window.WPP && window.WPP.chat && window.WPP.chat.getActiveChat();
        if (!activeChat) throw new Error('Chat WhatsApp tujuan belum terbuka. Silakan klik salah satu obrolan terlebih dahulu!');
        const quotedMsg = getActiveQuotedMsg(activeChat);
        const ref = Object.assign({}, event.data.lottieRef);
        const premium = ref.premium;
        delete ref.premium;
        delete ref.hasEffect;
        const model = new modelMod.StickerModel(Object.assign(ref, { type: 'sticker', isLottie: true }));
        // Pertahankan status premium (paket WhatsApp Plus) seperti stiker aslinya
        if (premium != null) {
          try { model.stickerPremiumStatus = premium; } catch (e) {}
          try { if (model.mediaData) model.mediaData.stickerPremiumStatus = premium; } catch (e) {}
        }
        const options = {};
        if (quotedMsg && typeof quotedMsg === 'object') options.quotedMsg = quotedMsg;
        const result = await sendAction.sendStickerToChat(activeChat, model, options);
        if (quotedMsg) {
          try {
            const cancelBtn = document.querySelector('#main footer span[data-icon="x"], #main footer span[data-icon="close"], #main footer span[data-icon="cancel"]')
              ?.closest('button, [role="button"]');
            if (cancelBtn) cancelBtn.click();
          } catch (e) {}
        }
        const status = result && (result.messageSendResult || result);
        console.log('[WhatsappReextended Bridge] Stiker Lottie terkirim:', status);
        if (status && typeof status === 'string' && status !== 'OK') throw new Error('Status kirim: ' + status);
        reply(true, 'Stiker 3D (Lottie) berhasil dikirim!');
      } catch (err) {
        console.error('[WhatsappReextended Bridge] Gagal mengirim stiker Lottie:', err);
        reply(false, null, (err && err.message) || 'Gagal mengirim stiker 3D');
      }
      return;
    }

    if (event.data.type === 'DRUPPY_SEND_STICKER_NATIVE') {
      const { dataUrl, fileName, audioDataUrl, audioDuration } = event.data;

      try {
        if (!window.WPP) {
          throw new Error('Modul WhatsApp belum terinisialisasi. Mohon refresh halaman WhatsApp.');
        }

        // Wait up to 3s if WPP is still loading webpack
        if (!window.WPP.isReady && window.WPP.webpack && !window.WPP.webpack.isReady) {
          console.log('[WhatsappReextended Bridge] Menunggu kesiapan modul WPP...');
          let retries = 10;
          while (retries > 0 && !window.WPP.isReady && !(window.WPP.webpack && window.WPP.webpack.isReady)) {
            await new Promise((res) => setTimeout(res, 300));
            retries--;
          }
        }

        if (!window.WPP.chat) {
          throw new Error('Modul Chat WhatsApp belum siap. Mohon tunggu beberapa saat.');
        }

        // Get current active chat with multi-tier fallback
        let activeChat = null;
        if (typeof window.WPP.chat.getActiveChat === 'function') {
          try {
            activeChat = window.WPP.chat.getActiveChat();
          } catch (e) {
            console.warn('[WhatsappReextended Bridge] getActiveChat error:', e);
          }
        }

        if (!activeChat && window.WPP.whatsapp && window.WPP.whatsapp.ChatStore) {
          try {
            activeChat = window.WPP.whatsapp.ChatStore.findFirst((c) => c.active || c.__x_active);
          } catch (e) {}
        }

        if (!activeChat) {
          throw new Error('Chat WhatsApp tujuan belum terbuka. Silakan klik salah satu obrolan terlebih dahulu!');
        }

        const targetChatId = activeChat.id ? (activeChat.id._serialized || activeChat.id) : activeChat;
        console.log('[WhatsappReextended Bridge] Mengirim stiker asli ke chat:', targetChatId.toString());

        // Convert base64 dataUrl into native File object
        const finalFileName = (fileName || 'sticker') + '.webp';
        const fileObj = dataURLtoFile(dataUrl, finalFileName);

        // Check if user is currently replying/quoting a message in this chat
        const quotedMsg = getActiveQuotedMsg(activeChat);

        const sendOptions = {
          type: 'sticker',
          mimetype: 'image/webp',
          filename: finalFileName
        };

        if (quotedMsg) {
          sendOptions.quotedMsg = quotedMsg;
          console.log('[WhatsappReextended Bridge] Mengirim stiker sambil me-reply pesan:', quotedMsg);
        }

        // Stiker bersuara: upload audio dulu. Kalau gagal, stiker tetap dikirim tanpa suara.
        let audioWarning = null;
        if (audioDataUrl) {
          try {
            sendOptions.stickerAudio = await uploadStickerAudio(audioDataUrl, audioDuration, activeChat.id);
            console.log('[WhatsappReextended Bridge] Audio stiker ter-upload:', sendOptions.stickerAudio.directPath);
          } catch (e) {
            audioWarning = (e && e.message) || 'Gagal upload suara';
            console.warn('[WhatsappReextended Bridge] Stiker dikirim tanpa suara:', e);
          }
        }

        const animated = await isAnimatedWebpFile(fileObj);
        const stopMarking = animated ? markNextStickerAnimated(activeChat) : () => {};

        // Send as native WhatsApp Sticker
        let result;
        try {
          result = await window.WPP.chat.sendFileMessage(targetChatId, fileObj, sendOptions);
        } finally {
          stopMarking();
        }
        if (animated) {
          const sent = result && result.id && window.WPP.chat.getMessageById
            ? await window.WPP.chat.getMessageById(result.id).catch(() => null)
            : null;
          console.log('[WhatsappReextended Bridge] Stiker animasi terkirim, isAnimated =', sent ? sent.isAnimated : '(tidak diketahui)');
        }

        // If this was a reply, dismiss the active reply bar in the UI
        if (quotedMsg) {
          try {
            const cancelBtn = document.querySelector('#main footer span[data-icon="x"], #main footer span[data-icon="close"], #main footer span[data-icon="cancel"]')
              ?.closest('button, [role="button"]');
            if (cancelBtn) {
              cancelBtn.click();
            }
            if (activeChat && activeChat.composeQuotedMsg) {
              activeChat.composeQuotedMsg = null;
            }
          } catch (e) {}
        }

        console.log('[WhatsappReextended Bridge] Stiker sukses terkirim!', result);

        window.postMessage({
          type: 'DRUPPY_NATIVE_SEND_RESULT',
          success: true,
          message: audioWarning
            ? `Stiker terkirim tanpa suara: ${audioWarning}`
            : (sendOptions.stickerAudio ? 'Stiker bersuara berhasil dikirim!' : (quotedMsg ? 'Stiker balasan berhasil dikirim!' : 'Stiker berhasil dikirim!'))
        }, '*');

      } catch (err) {
        console.error('[WhatsappReextended Bridge] Gagal mengirim stiker:', err);
        const errMsg = (err && (err.message || err.name)) || (typeof err === 'string' ? err : 'Gagal mengirim stiker ke obrolan.');
        window.postMessage({
          type: 'DRUPPY_NATIVE_SEND_RESULT',
          success: false,
          error: errMsg
        }, '*');
      }
    }
  });

})();
