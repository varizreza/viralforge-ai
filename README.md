# ViralForge AI — Creator Workspace

ViralForge AI adalah starter PWA untuk riset tren, produksi konten berbantuan AI, multi-agent workflows, pengelolaan aset, kalender, distribusi, analytics, dan pencatatan monetisasi.

## Repository structure

- `index.html`, `assets/styles.css`, `assets/icon.svg`: antarmuka PWA.
- `assets/app.js.gz.b64`: bundel aplikasi terkompresi. Workflow GitHub Actions memulihkannya menjadi `assets/app.js` saat proses build.
- `manifest.webmanifest`, `sw.js`: dukungan instalasi PWA dan cache shell.
- `supabase/schema.sql`: skema penyimpanan kredensial AI terenkripsi.
- `supabase/functions/ai-connections`: menyimpan/mengelola koneksi AI per pengguna.
- `supabase/functions/run-agent`: menjalankan prompt ke provider yang tersambung.

## Deploy ke GitHub Pages

1. Buka repository **Settings → Pages**.
2. Pada **Build and deployment → Source**, pilih **GitHub Actions**.
3. Kembali ke tab **Actions** dan pastikan workflow **Deploy ViralForge AI to GitHub Pages** berjalan sampai selesai.
4. Setelah deploy sukses, aplikasi tersedia di:

   https://varizreza.github.io/viralforge-ai/

Workflow akan otomatis berjalan setiap ada push baru ke branch `main`.

## Modul aplikasi

- Overview Dashboard
- Trend Radar
- Niche & Tema
- AI Content Studio
- Agent Hub
- Video Lab
- Content Library
- Content Calendar
- Auto Publisher
- Social Accounts
- Analytics
- Monetization
- Settings & Integrations

## Provider AI

Aplikasi disiapkan untuk Google Gemini API, GroqCloud, OpenRouter, dan endpoint OpenAI-compatible. Gunakan model yang provider tandai gratis dan perhatikan rate limit masing-masing akun. Tidak semua model atau provider selalu menyediakan akses API gratis.

## Supabase setup

Jalankan SQL dari `supabase/schema.sql` di Supabase SQL Editor, lalu deploy dua Edge Functions:

- `ai-connections`
- `run-agent`

Set secrets berikut pada project Supabase:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (disediakan otomatis di runtime Supabase Edge Functions)
- `AI_KEYS_ENCRYPTION_SECRET` (buat random secret minimal 32 karakter)

Jangan commit API keys, Supabase service role key, atau encryption secret ke repository. Kunci provider AI hanya dikirim ke Edge Function dan disimpan terenkripsi di database. Aktifkan autentikasi Supabase sebelum mengelola koneksi AI.

## Status MVP dan batasan

Mode demo memakai penyimpanan browser. Koneksi AI live memerlukan Supabase Auth, schema, secrets, dan Edge Functions. Video Lab menyediakan proses dasar di browser; pemrosesan video berat sebaiknya dipindahkan ke worker/server.

Trend Radar belum mengambil tren lintas platform secara real-time. Auto Publisher dan Social Accounts masih kerangka integrasi; publikasi sesungguhnya memerlukan OAuth, akses API resmi, izin, serta audit/approval sesuai kebijakan setiap platform. Analytics dan monetization belum otomatis mengambil data platform.

Gunakan konten yang dibuat sendiri atau yang memiliki izin/lisensi. Perubahan kosmetik pada video pihak lain tidak otomatis menjadikannya orisinal atau layak monetisasi.
