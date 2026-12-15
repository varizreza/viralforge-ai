# ViralForge AI — Creator Workspace

PWA workspace untuk riset tren, mengelola beberapa AI agent, menyusun naskah orisinal, editing video dasar di browser, mencatat aset/lisensi, membuat antrean publikasi, dan memantau performa/pendapatan.

> Build ini adalah **starter MVP**. Mode demo dapat dipakai tanpa API key. AI sungguhan memakai Supabase Edge Functions agar kunci API provider tidak disimpan di browser. Social auto-publishing, live trend ingestion, dan sinkronisasi analytics belum aktif sampai kredensial/developer approval API masing-masing ditambahkan.

## Modul yang tersedia

- Overview dashboard.
- Trend Radar: simpan topik, niche, sumber, views, growth, engagement, dan estimasi score.
- Niche & Tema: CRUD kategori.
- AI Content Studio: jalankan beberapa agent secara berurutan; output agent sebelumnya diteruskan sebagai konteks agent berikutnya.
- Agent Hub: tambah/edit/hapus agent; tiap agent dapat memakai provider dan model berbeda.
- AI Connections: Google Gemini, Groq, OpenRouter, dan endpoint OpenAI-compatible.
- Video Lab: trim dasar dan crop/resize 9:16, 1:1, 16:9 atau rasio asli memakai FFmpeg WebAssembly di browser.
- Content Library: catat ide, naskah, video, footage, sumber, serta lisensi/hak penggunaan.
- Content Calendar dan Publisher Queue.
- Social Accounts: pencatatan kanal dan checklist integrasi; OAuth live belum aktif.
- Analytics dan Monetization: pencatatan manual untuk data aktual dari dashboard platform.
- Settings: Supabase, login, backup JSON, reset data lokal.

## Jalankan mode demo

Jangan membuka `index.html` dengan `file://`. Jalankan server statis lokal:

```bash
python -m http.server 8080
```

Buka `http://localhost:8080`.

Mode demo menyimpan data workspace di `localStorage` browser. Data lokal bukan backup cloud; gunakan tombol **Ekspor data JSON** secara berkala. Mode demo tidak memanggil AI sungguhan dan tidak menyimpan API key.

## Aktifkan AI sungguhan (Supabase Free + provider AI Free Tier)

### 1. Buat project Supabase

1. Buat project di https://supabase.com.
2. Buka **SQL Editor**.
3. Jalankan isi `supabase/schema.sql`.
4. Di Project Settings → API, salin Project URL dan publishable/anon key. Jangan pernah menaruh `service_role` key di frontend.

Supabase Free cocok untuk eksperimen dan MVP kecil, tetapi memiliki kuota, batas ukuran database/storage, serta project dapat dijeda setelah tidak aktif. Cek dashboard Supabase untuk angka yang berlaku pada akunmu.

### 2. Deploy Edge Functions

Pasang Supabase CLI, login, lalu link project:

```bash
supabase login
supabase link --project-ref YOUR_PROJECT_REF
```

Buat encryption secret acak, lalu simpan sebagai secret Supabase (jangan commit secret ke Git):

```bash
openssl rand -hex 32
supabase secrets set AI_KEYS_ENCRYPTION_SECRET="PASTE_RANDOM_SECRET_HERE"
```

Deploy functions:

```bash
supabase functions deploy ai-connections
supabase functions deploy run-agent
supabase functions deploy google-trends
```

Atur origin yang boleh memanggil Edge Functions (opsional, default sudah mengizinkan origin GitHub Pages dan localhost):

```bash
supabase secrets set VIRALFORGE_ALLOWED_ORIGINS="https://varizreza.github.io,http://localhost:8080"
```

Untuk custom domain, ganti daftar origin dengan domain frontend milikmu. Origin hanya berisi skema + host (tanpa path `/viralforge-ai/`).

Functions menggunakan `SUPABASE_URL` dan `SUPABASE_SERVICE_ROLE_KEY` dari environment Supabase. Jangan menambahkan service-role key ke `index.html`, `app.js`, GitHub Pages, atau variabel frontend.

### 3. Atur Auth

1. Buka Authentication → Providers → Email dan pastikan Email provider aktif.
2. Untuk produksi, aktifkan verifikasi email dan atur Site URL serta Redirect URLs sesuai URL GitHub Pages.
3. Di aplikasi, buka **Settings & Integrations**.
4. Masukkan Project URL dan anon/publishable key, simpan.
5. Buat akun atau login.

### 4. Hubungkan AI provider

Buka **Agent Hub → Hubungkan AI**. Pilih penyedia, label, model ID, dan API key. Kunci dikirim melalui HTTPS ke Edge Function dan dienkripsi AES-GCM di backend. Frontend hanya menerima metadata koneksi.

Pilihan awal:

- **Google Gemini API** — AI Studio menyediakan free tier untuk model tertentu; model, kuota, wilayah, dan kebijakan data bisa berbeda. Periksa halaman Usage dan Pricing sebelum penggunaan rutin.
- **GroqCloud** — ada Free tier/rate limits untuk model tertentu; batas tepatnya mengikuti model dan organisasi pada dashboard akun.
- **OpenRouter** — pilih model yang memiliki label `:free` atau gunakan `openrouter/free`. Model gratis dibatasi; batas free model dapat berubah dan permintaan gagal juga dapat mengonsumsi kuota.
- **Custom OpenAI-compatible** — untuk gateway HTTPS kompatibel. Endpoint lokal `localhost` tidak dapat diakses oleh Supabase Edge Function yang berjalan di cloud.

Setelah provider tersimpan, buka Agent Hub. Pada kartu koneksi Secure, klik **Gunakan Gemini untuk semua agent** (atau nama provider lain) untuk menautkan satu koneksi ke seluruh agent sekaligus. Koneksi tersebut juga menjadi pilihan default saat membuat agent baru. Pengaturan provider per agent tetap dapat diubah melalui tombol Edit. Jalankan urutan agent dari AI Content Studio.

**Penting:** jangan pilih model berbayar pada provider yang memiliki billing aktif bila targetmu tetap Rp0. Label “free only” pada aplikasi hanya label pengelolaan, bukan pengunci billing provider. Selalu periksa usage/billing, dan jangan memasukkan metode pembayaran bila tidak ingin beralih ke layanan berbayar.

## Deploy frontend ke GitHub Pages

1. Buat repository GitHub baru, misalnya `viralforge-ai`.
2. Upload seluruh isi folder project ini ke root repository.
3. Pastikan branch default bernama `main`.
4. Buka Settings → Pages, pilih **GitHub Actions** sebagai build/deployment source.
5. Push ke `main`; workflow `.github/workflows/pages.yml` akan menerbitkan PWA.
6. Buka URL GitHub Pages repository.

Frontend statis tidak membutuhkan secret GitHub untuk AI. Supabase URL dan anon key memang konfigurasi publik; service role dan encryption secret tetap hanya berada di Supabase.

## Keamanan penting

- `ai_connections` mengaktifkan RLS dan tidak memberi akses tabel kepada `anon` atau `authenticated`; hanya Edge Functions menggunakan service role yang mengaksesnya.
- Kunci AI dienkripsi AES-GCM dengan `AI_KEYS_ENCRYPTION_SECRET` sebelum disimpan.
- Jika encryption secret hilang/berubah, kunci yang tersimpan tidak dapat didekripsi. Simpan secret tersebut dengan aman di password manager.
- Untuk produksi, batasi CORS pada domain aplikasi, pasang rate limiting per user, pantau log, dan tambahkan prosedur rotasi key. Fungsi koneksi juga memvalidasi endpoint provider dan menolak alamat localhost/private untuk mengurangi risiko SSRF.
- Jangan menyimpan password Facebook/YouTube/TikTok/Instagram/Threads. Gunakan OAuth resmi.
- Jangan mengunggah ulang konten orang lain hanya karena sudah diedit. Catat sumber, izin, dan lisensi; tambahkan nilai kreatif/orisinal yang substantif.

## Batas MVP saat ini

- Trend Radar menerima input manual; skor adalah heuristik, bukan hasil crawling real-time. Konektor data tren resmi dapat ditambahkan kemudian.
- Setelah tabel `user_workspaces` dibuat dari `supabase/schema.sql` dan pengguna login, niche, tren, daftar agent, draft, antrean, kanal sosial, analytics, serta catatan monetisasi akan disinkronkan ke Supabase. Konfigurasi Supabase dan session tetap berada di browser; kunci AI provider disimpan terenkripsi di tabel terpisah.
- Video Lab mengerjakan trim/crop dasar di browser. Rendering file besar dapat lambat atau gagal karena keterbatasan RAM.
- Publikasi langsung belum aktif. Setiap platform perlu app registration, OAuth, token, permission, serta audit/approval jika diwajibkan. Queue di aplikasi belum mengirim video ke platform.
- AI output harus ditinjau manusia; agent fact-check tidak menggantikan pemeriksaan sumber.

## Referensi resmi

- Gemini API: https://ai.google.dev/gemini-api/docs/billing dan https://ai.google.dev/gemini-api/docs/pricing
- Groq rate limits: https://console.groq.com/docs/rate-limits
- OpenRouter free models: https://openrouter.ai/collections/free-models
- Supabase pricing: https://supabase.com/pricing
- TikTok Content Posting API: https://developers.tiktok.com/docs/en/content-posting-api-overview
- YouTube Data API upload: https://developers.google.com/youtube/v3/docs/videos/insert
- FFmpeg.wasm: https://github.com/ffmpegwasm/ffmpeg.wasm