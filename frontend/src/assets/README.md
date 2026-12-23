# ASET GAMBAR (frontend/src/assets)

Semua gambar yang dipakai kode ada di sini. Untuk mengganti gambar, timpa filenya dengan nama yang sama.

| Folder | Isi | Dipanggil dengan |
|---|---|---|
| `brand/` | Logo MyVault (navbar dan ikon tab browser) | `<Logo />` |
| `icons/` | Ikon garis 24x24. File baru langsung bisa dipakai | `<Icon sName="nama-file" />` |
| `illustrations/` | Ilustrasi brankas | `<SafeArt />` |

Agar warna ikut pilihan pengguna, SVG memakai `currentColor` atau variabel tema, misalnya
`style="fill: var(--accent, #FF4F00)"`. Warna setelah koma dipakai saat file dibuka langsung.

Yang TIDAK di sini: `frontend/public/` (favicon.svg, apple-touch-icon.png, pwa-*.png).
Browser dan HP mencarinya di alamat tetap, jadi wajib di folder public.
