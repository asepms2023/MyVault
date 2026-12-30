# simpanaa

Brankas dokumen & garansi (PWA). React + Vite + Tailwind, FastAPI, MongoDB Atlas, Backblaze B2. Dikelola oleh AntiasTech.

Dulu bernama MyVault. Nama lama sengaja tetap dipakai di repo, database (`DBMYVLT`, `MYVVAVLT_*`), bucket, kunci B2, dan alamat lama,
supaya data, link, dan QR yang sudah ada tetap jalan. Jangan diganti.

## Menjalankan di laptop

Terminal 1, dari folder `backend`:

    .venv\Scripts\activate
    uvicorn app:app --reload --port 8030

Terminal 2, dari folder `frontend`:

    npm run dev

Buka http://localhost:5190

## Perintah lain (dari folder `backend`)

| Perintah | Fungsi |
|---|---|
| `python -m scripts.check_env` | Cek isi `.env`, MongoDB, dan Gmail |
| `python -m scripts.setup_cors` | Mengizinkan browser mengunggah ke B2, dan membuat B2 benar-benar menghapus file yang dihapus permanen. Ulangi bila alamat aplikasi berubah |
| `python -m scripts.contoh_link USERNAME` | Membuat link contoh untuk mencoba Bagikan. Tambahkan `--hapus` untuk menghapusnya |
| `python -m scripts.cadangan` | Mencadangkan database sekarang. `--daftar` untuk melihat semuanya, `--unduh "D:\folder"` untuk menyalin yang terbaru |
| `python -m scripts.pulihkan` | Memulihkan seluruh database. Hanya bila database hilang atau tidak bisa masuk (lihat di bawah) |
| `python -m scripts.siap_vercel` | Persiapan Vercel: `cek`, `env`, dan `api` (lihat di bawah) |
| `python -m scripts.kosongkan --online` | Mengosongkan data percobaan sebelum dipakai sungguhan. Hanya bisa sekali |
| `python -m scripts.init_db` | Membuat tabel dan index (aman diulang) |
| `python -m pytest -q` | Tes otomatis. Mengosongkan database `DVMYVLT`, dan hanya jalan bila `TEST_MONGODB_URI` diisi dan server S3 tes berjalan (`TEST_S3`) |

## Kunci utama

`MASTER_KEY` di `backend/.env` membuka semua file. Kalau hilang, file tidak bisa dipulihkan. Simpan salinannya di dua tempat di luar simpanaa,
dan pakai nilai yang sama di Vercel.

## Cadangan database

Dibuat otomatis sekali sehari saat simpanaa dibuka, dikunci dengan `MASTER_KEY`, dan disimpan di B2 selama 3 hari (tiga yang terbaru tidak pernah dihapus).

- **simpanaa masih bisa dibuka:** Pengaturan > Penyimpanan > Cadangan database > Pulihkan.
- **Database hilang atau tidak bisa masuk:**
  1. Matikan backend.
  2. Bila cluster MongoDB ikut hilang, buat yang baru lalu ganti `MONGODB_URI` di `backend/.env`. Kunci lain jangan diubah.
  3. Dari folder `backend`: `python -m scripts.pulihkan --online`, pilih nomornya, lalu ketik `YA`.
  4. Nyalakan backend dan masuk dengan password.

Yang wajib tersimpan di luar laptop: `MASTER_KEY`, `JWT_SECRET_KEY`, dan akses ke akun B2. Tanpa `MASTER_KEY`, cadangan tidak bisa dibuka.

## Dua database

| Database | Dipakai oleh | Isi |
|---|---|---|
| `DBMYVLT` | Vercel (online) | Data asli |
| `DVMYVLT` | Laptop | Data percobaan |

Diatur di `MONGODB_DB` pada `backend/.env`. Skrip di laptop memakai database laptop; tambahkan `--online` untuk data asli
(`cadangan`, `pulihkan`, `kosongkan`). Cadangan keduanya disimpan terpisah.

## Vercel

Dua project dari repo yang sama: `backend` (API) dan `frontend` (layar). Bila repo privat, akun Vercel harus milik pembuat commit.

1. `python -m scripts.siap_vercel cek`, lalu push ke GitHub.
2. Project API: Root Directory `backend`, isi Environment Variables dari `python -m scripts.siap_vercel env https://ALAMAT-FRONTEND`.
3. `python -m scripts.siap_vercel api https://ALAMAT-BACKEND`, commit, push.
4. Project layar: Root Directory `frontend`.
5. Bila alamat layar berbeda dari langkah 2, perbaiki `FRONTEND_ORIGIN` di project API, lalu Redeploy.
6. `python -m scripts.setup_cors https://ALAMAT-FRONTEND`.

### Alamat baru untuk link

Link dan QR baru memakai `PUBLIC_BASE_URL` (project API). Bila kosong, memakai `FRONTEND_ORIGIN`. Alamat lama tidak perlu dihapus: link lama tetap terbuka.
Setiap alamat baru wajib didaftarkan dulu dengan `setup_cors`, kalau tidak file tidak bisa diunggah atau dibuka dari sana.

Jadwal ada di `backend/vercel.json`: cadangan dan bersih-bersih jam 19.00 UTC (sekitar 02.00-03.00 WIB), pengingat garansi jam 00.00 UTC (sekitar 07.00-08.00 WIB).
Aturan keamanan halaman (CSP) ada di `frontend/vercel.json`. Layanan luar yang baru harus ditambahkan di sana.

## Garansi dan notifikasi

- Tanggal berakhir disimpan sebagai `2027-01-05` atau `2027-01` (bulan & tahun saja, pengingat dihitung dari tanggal 1). Aturannya di `services/warranty/rules.py`;
  salinannya untuk layar di `features/warranty/warrantyDates.js`. Keduanya harus sama.
- File garansi disimpan di tabel file dengan status `WARRANTY`, sehingga tidak muncul di Berkas, pencarian, atau Bagikan.
- Pengingat (`services/warranty/remind.py`) mencatat yang sudah dikirim, jadi aman dijalankan berkali-kali. Bila jadwal paginya terlewat, dijalankan saat aplikasi dibuka.
- Jenis notifikasi baru: tambahkan di `vKINDS` (`services/auth/mail_prefs.py`), lalu teks `kind...` di i18n. Barisnya muncul sendiri di matrix.

## Aturan kode

Halaman yang berada di dalam halaman lain memakai `shared/BackTitle.jsx` sebagai judulnya, supaya selalu ada tombol kembali.

Gambar: `frontend/src/assets` (lihat README di dalamnya). Gaya: hanya Tailwind. Bagian yang dipakai berulang ada di `frontend/src/styles` (satu file per bagian) dengan `@apply`,
bukan properti CSS biasa. Warna dan animasi ada di `theme.css`.
Kode aplikasi `MYVVAVLT`. Prefix: `V` teks/objek, `I` ID, `N` angka, `D` tanggal, `B` ya/tidak, `A` daftar, `s` teks di kode, `p` parameter.
Daftar memakai `shared/table` (judul kolom, filter, halaman). Pemberitahuan memakai `useToast`, pertanyaan sebelum tindakan berisiko memakai `useConfirm`.
Ingatan tampilan (folder, filter, gulir) ada di `shared/sticky.js` dan dihapus saat keluar. Satu file kode paling banyak 350 baris.

Pembaca Excel, CSV, dan PowerPoint ada di `features/vault/readers`. Semua dibaca di browser; file lama (.xls, .doc, .ppt) hanya bisa diunduh.

Teks layar ada di `frontend/src/i18n/id.js` dan `en.js` (kuncinya harus sama). Teks server ada di `backend/core/i18n.py`.

## Watermark di link bagikan
- Untuk file bertanda sensitif (foto dan PDF). Dibuat di browser pemilik (`frontend/src/features/share/stamp.js`), disimpan sebagai file terenkripsi tersendiri (`VSTATUS "MARK"`, `IMARKOF`).
- Tiap link punya salinannya sendiri. Selama salinan bertanda belum jadi atau sudah usang, penerima tidak melihat file itu; server tidak pernah menggantinya dengan file asli (`services/share/common.py`, `ready_marks`).

## Sidik jari / Face ID / Windows Hello
- Diaktifkan per perangkat di Pengaturan > Password dan PIN, wajib PIN. Kuncinya ada di baris perangkat, jadi ikut mati saat perangkat dicabut atau password diganti.
- Terikat ke alamat website: yang diaktifkan di alamat lama tidak berlaku di alamat baru. Pakai pustaka `webauthn` (`pip install -r requirements-dev.txt`).
