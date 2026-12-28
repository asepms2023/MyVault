# ASET GAMBAR (frontend/src/assets)

Semua gambar yang dipakai kode ada di sini. Untuk mengganti gambar, timpa filenya dengan nama yang sama.

| Folder | Isi | Dipanggil dengan |
|---|---|---|
| `brand/` | Logo simpanaa (mendatar, lengkap dengan tagline ID/EN, ikon; masing-masing untuk latar terang dan gelap) dan logo AntiasTech | `<Logo sKind="row" />`, `<StudioBadge />` |
| `icons/` | Ikon garis 24x24. File baru langsung bisa dipakai | `<Icon sName="nama-file" />` |
| `illustrations/` | Gambar folder | `<FolderArt />` |

Warna logo tidak ikut warna aksen. Ikon garis memakai `currentColor`, jadi ikut warna teks di sekitarnya.

Yang TIDAK di sini: `frontend/public/` (favicon.svg, apple-touch-icon.png, pwa-*.png).
Browser dan HP mencarinya di alamat tetap, jadi wajib di folder public.
