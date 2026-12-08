# 🚀 WhatsappReextended - WhatsApp Web Sticker Manager & Studio (v1.3.2)

Ekstensi browser Chrome / Chromium (Brave, Edge, Chrome) untuk mengelola banyak paket stiker WhatsApp, melakukan **Crop & Edit**, dan mengirim stiker **asli (bukan foto)** dengan 1 klik langsung di **WhatsApp Web** (`https://web.whatsapp.com/`).

---

## 🌟 Fitur Utama & Pembaruan v1.3.1

1. **Dukungan Balas Pesan dengan Stiker (Reply / Quote Message):**
   - Saat Anda sedang dalam mode membalas pesan (*reply / quote*), stiker yang dikirim kini **otomatis me-reply pesan tersebut** (menempelkan kutipan pesan yang dibalas), bukan lagi terkirim sebagai pesan baru yang terpisah.
   - Setelah stiker balasan terkirim, preview balasan di WhatsApp otomatis ditutup dengan rapi.

2. **Perbaikan Menu Konteks Pesan Teks (Tidak Ada Lagi "Tambah ke WhatsappReextended" pada Teks):**
   - Menu klik kanan / titik 3 pada pesan teks biasa kini bersih dari opsi stiker.
   - Tombol **"Tambah ke WhatsappReextended"** hanya akan muncul secara spesifik pada pesan yang benar-benar merupakan **Stiker** (yang memiliki opsi bawaan seperti "Salin gambar stiker" atau "Tambah ke favorit").

3. **Perbaikan Posisi Tombol Bar Chat (Sejajar Horizontal & Tidak Numpuk):**
   - Tombol WhatsappReextended di-anchor tepat setelah tombol emoji, memastikan posisinya selalu berada di dalam bar input teks secara horizontal berdampingan dengan emoji dan kolom ketik pesan tanpa pernah menumpuk ke bawah atau terpotong.

4. **Logo Baru & Rebranding WhatsappReextended:**
   - Desain logo resmi modern bergaya kosmik dengan ikon chat "R".
   - Integrasi logo pada tombol chat input bar, tombol bilah navigasi kiri (*left rail*), header panel stiker, dan dashboard studio.

5. **Fitur Interaktif Crop Stiker:**
   - Workspace crop visual dengan 8 titik handle dan bounding box yang dapat digeser dan diubah ukurannya secara bebas.
   - Pilihan rasio aspek: **1:1 Kotak (Standar Stiker WhatsApp)** dan **Bebas**.
   - Tombol **Putar 90°** dan **Reset**.
   - Otomatis mengubah gambar apa pun menjadi resolusi standar **512×512 WebP transparan**.
   - **GIF / WebP bergerak tetap bergerak** (juga setelah di-crop): diubah jadi stiker animasi 512×512 di bawah 500KB.

6. **Modal Detail Stiker pada Dashboard:**
   - Mengklik stiker di Dashboard membuka tampilan Detail (tidak langsung terkirim secara tidak sengaja).
   - Menampilkan pratinjau besar dengan latar belakang transparan *checkerboard*.
   - Ubah nama stiker langsung.
   - Tombol dinamis: **"Kirim ke [Nama Kontak/Grup WhatsApp]"** yang otomatis mendeteksi ruang obrolan yang sedang aktif.
   - Tombol **Crop & Edit** dan **Hapus**.

7. **Koleksi Custom SVG Icons:**
   - Semua kontrol UI menggunakan SVG kustom tajam tanpa emoji generik.

8. **Stiker Bersuara (v1.3.5):**
   - Di Detail Stiker (paket kustom) ada bagian **Suara Stiker**: **Upload Audio** (mp3, m4a, ogg, wav, atau video mp4/webm) atau **Rekam** dari mikrofon.
   - Audio otomatis diubah ke **Ogg Opus mono 48kHz** (maks 10 detik) langsung di browser, lalu dikirim memakai jalur stiker bersuara bawaan WhatsApp Web. Penerima mengetuk stiker untuk memutar suaranya.
   - **Tambah ke Reextended** dari chat (menu titik 3 atau modal penampil stiker) ikut menyimpan suara stiker bersuara: audio diunduh dari CDN WhatsApp lalu didekripsi dan dicek hash-nya.
   - Stiker bersuara ditandai badge 🔊 di grid. Kalau upload suara gagal, stiker tetap terkirim tanpa suara.
   - Catatan: fitur ini baru di WhatsApp (rollout akhir Nov 2026); HP penerima yang belum kebagian fitur akan melihatnya sebagai stiker biasa.
   - Stiker animasi kini dikirim dengan tanda `isAnimated`, sehingga benar-benar bergerak di HP penerima.
   - `wppconnect-wa.js` berisi 2 tambalan kecil (set `isAnimated` di hook `processRawSticker`, dan meneruskan opsi `stickerAudio`). Pasang ulang tambalan ini kalau WPP di-update.

9. **Stiker 3D Resmi WhatsApp (Lottie):**
   - Stiker resmi WhatsApp yang terlihat 3D (paket Grumpy, Duo Kucing, dll.) memakai format Lottie (`.was`), bukan WebP.
   - **Tambah ke Reextended** dari chat sekarang mengenali stiker Lottie: yang disimpan adalah referensi file aslinya + pratinjau gambar, ditandai badge **3D**.
   - Saat dikirim, file asli dikirim ulang lewat jalur stiker bawaan WhatsApp, sehingga tetap bergerak halus seperti aslinya.
   - Stiker yang punya **efek layar penuh saat diketuk** (animasi kedua `animation_secondary.json`, umumnya paket premium/WhatsApp Plus) diberi tag **"Efek layar penuh"**. Efeknya ikut terkirim karena file aslinya tidak diubah; status premium stiker juga dipertahankan. Paket Lottie gratis di katalog tidak punya efek ini.
   - File Lottie ditandatangani Meta, jadi tidak bisa dibuat sendiri atau ditambah suara. **Crop & Edit** mengubahnya menjadi stiker gambar biasa.

10. **Popup Ikon Ekstensi:**
   - Klik ikon WhatsappReextended di toolbar Chrome untuk melihat status ekstensi (aktif / WhatsApp Web belum dibuka), info privasi, dan ketentuan penggunaan.
   - Tombol **Buka WhatsApp Web / Buka Dashboard Stiker** pindah ke tab WhatsApp Web yang sudah terbuka (atau membuka tab baru) lalu langsung membuka Dashboard.
   - Saat pertama kali dipasang, WhatsApp Web otomatis dibuka.

11. **Tema Warna** (Dashboard, kartu pengaturan kiri bawah):
   - **Biru (Default)**: biru gelap sesuai logo.
   - **WA Sistem**: membaca langsung warna yang sedang dipakai WhatsApp Web (latar, panel, teks, aksen), jadi otomatis ikut mode gelap/terang WhatsApp.
   - **WA Gelap** / **WA Terang**: palet asli WhatsApp Web (desain 2026) yang dikunci gelap atau terang.
   - **Glass Putih**: glassmorphism putih (kaca buram dengan blur) dan aksen biru.
   - Semua warna UI memakai variabel CSS (`--druppy-accent`, `--druppy-bg`, dst.) di awal `content.css`. Pilihan lama "Oranye" otomatis menjadi Biru.

12. **Gestur Back Menutup Popup:**
   - Swipe back di trackpad/HP atau tombol back browser menutup popup Reextended paling atas (crop, detail, dashboard, panel stiker) tanpa meninggalkan WhatsApp Web.

13. **Dual Mode Panel:**
   - **Mode Popup:** Melayang di atas chat bar.
   - **Mode Sidebar Kanan:** Menempel di sisi kanan layar untuk akses cepat tanpa menutup chat.

---

## 🚀 Cara Update / Reload Ekstensi di Browser

1. Buka `chrome://extensions/` di address bar browser.
2. Cari ekstensi **WhatsappReextended**.
3. Klik tombol **🔄 Reload (Perbarui)**.
4. Buka kembali tab [web.whatsapp.com](https://web.whatsapp.com/) lalu **Refresh (F5)**.

---

## 📁 Struktur Berkas

- [background.js](background.js) — Service worker: membuka WhatsApp Web + Dashboard (dipanggil dari popup).
- [popup.html](popup.html), [popup.css](popup.css), [popup.js](popup.js) — Popup ikon toolbar: status, privasi, ketentuan.
- [manifest.json](file:///home/egi/MyKodingGweh/SCIGROUP/wa-sticker-extension/manifest.json) — Konfigurasi Manifest V3 WhatsappReextended.
- [content.js](file:///home/egi/MyKodingGweh/SCIGROUP/wa-sticker-extension/content.js) — Logika UI input bar, modal detail, interactive crop, dan pengiriman stiker.
- [content.css](file:///home/egi/MyKodingGweh/SCIGROUP/wa-sticker-extension/content.css) — Styling Dark Mode, crop workspace, anti-stacking fix, dan styling logo.
- [icons/](file:///home/egi/MyKodingGweh/SCIGROUP/wa-sticker-extension/icons) — Asset logo resmi WhatsappReextended dalam berbagai resolusi (16, 32, 48, 128, dan logo utama).
- [page_bridge.js](file:///home/egi/MyKodingGweh/SCIGROUP/wa-sticker-extension/page_bridge.js) — Jembatan konteks WhatsApp Web untuk memanggil pengiriman stiker asli.
- [wppconnect-wa.js](file:///home/egi/MyKodingGweh/SCIGROUP/wa-sticker-extension/wppconnect-wa.js) — Engine pengiriman stiker WhatsApp Web.
