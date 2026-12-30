# =========================
# TEKS DUA BAHASA (ID default, EN)
# Bahasa diambil dari header X-MYV-Lang; email selalu dua bahasa (core/mailtext.py).
# =========================
from contextvars import ContextVar

vLangCtx: ContextVar[str] = ContextVar("vLangCtx", default="ID")
aLANGS = ("ID", "EN")

vTEXT = {
    # Umum
    "OK": ("Berhasil", "Success"),
    "INVALID_REQUEST": ("Isian tidak valid", "Invalid request"),
    "FORBIDDEN": ("Akses ditolak", "Forbidden"),
    "NOT_FOUND": ("Tidak ditemukan", "Not found"),
    "SERVER_ERROR": ("Terjadi kesalahan di server. Coba lagi.", "Something went wrong on the server. Try again."),
    "MAIL_FAILED": ("Email gagal dikirim. Coba lagi beberapa saat.", "The email could not be sent. Try again shortly."),
    "NOT_SIGNED_IN": ("Sesi berakhir. Silakan masuk lagi.", "Your session has ended. Please sign in again."),
    # Password & PIN
    "PW_LENGTH": ("Password harus 8 sampai 64 karakter", "Password must be 8 to 64 characters"),
    "PW_LETTER_NUMBER": ("Password harus berisi huruf dan angka", "Password must contain letters and numbers"),
    "PW_SYMBOL": ("Password harus berisi simbol: @ _ - ! . $ # &", "Password must contain a symbol: @ _ - ! . $ # &"),
    "PW_CHARS": ("Password hanya boleh huruf, angka, dan simbol @ _ - ! . $ # &",
                 "Password may only use letters, numbers and @ _ - ! . $ # &"),
    "PW_WEAK": ("Password terlalu mudah ditebak. Hindari karakter berulang, kata umum, dan username.",
                "Password is too easy to guess. Avoid repeated characters, common words and your username."),
    "PW_SAME": ("Password baru harus berbeda dari yang lama", "The new password must be different"),
    "PW_WRONG": ("Password salah", "Incorrect password"),
    "PIN_WEAK": ("PIN harus 6 digit, tidak kembar semua, dan tidak berurutan",
                 "PIN must be 6 digits, not all the same and not in sequence"),
    "PIN_WRONG": ("PIN salah. Sisa {n} percobaan.", "Wrong PIN. {n} attempt(s) left."),
    "PIN_LOCKED": ("PIN salah 5 kali. Masuk dengan password.", "Wrong PIN 5 times. Sign in with your password."),
    "BIO_FAILED": ("Sidik jari tidak bisa dipastikan. Pakai PIN.", "Your fingerprint could not be verified. Use your PIN."),
    "BIO_EXPIRED": ("Permintaan sidik jari sudah lewat waktunya. Coba lagi.", "The fingerprint request has expired. Try again."),
    "BIO_OFF": ("Sidik jari tidak aktif di perangkat ini. Pakai PIN.", "Fingerprint is off on this device. Use your PIN."),
    "DEVICE_UNKNOWN": ("Perangkat ini belum dipercaya. Masuk dengan password.",
                       "This device is not trusted. Sign in with your password."),
    # Login
    "LOGIN_FAILED": ("Username/email atau password salah", "Incorrect username/email or password"),
    "LOGIN_LOCKED": ("Terlalu banyak percobaan. Coba lagi dalam {n} menit.",
                     "Too many attempts. Try again in {n} minute(s)."),
    # Registrasi & profil
    "REG_NOT_ALLOWED": ("Email ini tidak terdaftar sebagai pengguna simpanaa",
                        "This email is not on the simpanaa user list"),
    "EMAIL_INVALID": ("Alamat email tidak valid", "Invalid email address"),
    "EMAIL_TAKEN": ("Email sudah dipakai", "This email is already in use"),
    "USERNAME_INVALID": ("Username 3-30 karakter: huruf kecil, angka, titik, garis bawah",
                         "Username must be 3-30 characters: lowercase letters, numbers, dot, underscore"),
    "USERNAME_TAKEN": ("Username sudah dipakai", "This username is already taken"),
    "NAME_INVALID": ("Nama harus 1 sampai 50 karakter", "Name must be 1 to 50 characters"),
    # OTP
    # Cadangan
    "BACKUP_BROKEN": ("Cadangan ini tidak bisa dibuka. MASTER_KEY berbeda atau filenya rusak.",
                      "This backup cannot be opened. The MASTER_KEY is different or the file is damaged."),
    "BACKUP_OTHER": ("Cadangan ini berasal dari database lain, jadi hanya bisa dipulihkan lewat script di laptop.",
                     "This backup is from another database and can only be restored with the script on your laptop."),
    "BACKUP_WAIT": ("Baru saja dicadangkan. Coba lagi {n} detik lagi.", "Just backed up. Try again in {n} seconds."),
    "RESTORE_DENIED": ("Akun ini tidak diizinkan memulihkan cadangan.", "This account is not allowed to restore backups."),
    "RESTORE_BUSY": ("Pemulihan lain sedang berjalan. Tunggu sebentar.", "Another restore is running. Please wait."),
    "PIN_NOT_HERE": ("PIN hanya bisa dipakai di perangkat tepercaya. Pakai kode email.",
                     "Your PIN only works on a trusted device. Use an email code."),
    "OTP_SENT": ("Jika email terdaftar, kode sudah dikirim", "If the email is registered, a code has been sent"),
    "OTP_WAIT": ("Tunggu {n} detik sebelum meminta kode baru", "Wait {n} seconds before requesting a new code"),
    "OTP_LIMIT": ("Terlalu banyak permintaan kode. Coba lagi besok.", "Too many code requests. Try again tomorrow."),
    "OTP_INVALID": ("Kode salah atau sudah kedaluwarsa", "The code is wrong or has expired"),
    "RESET_EXPIRED": ("Waktu habis. Minta kode baru.", "Time is up. Request a new code."),
    # Berkas
    "FOLDER_NAME": ("Nama folder harus 1 sampai 120 karakter", "Folder name must be 1 to 120 characters"),
    "FILE_NAME": ("Nama file harus 1 sampai 200 karakter", "File name must be 1 to 200 characters"),
    "FILE_TYPE": ("Jenis file ini tidak didukung. Pakai PDF, JPG, PNG, WebP, HEIC, Word, Excel, PowerPoint, TXT, LOG, atau CSV.",
                  "This file type is not supported. Use PDF, JPG, PNG, WebP, HEIC, Word, Excel, PowerPoint, TXT, LOG or CSV."),
    "FILE_SIZE": ("Ukuran file harus 1 byte sampai 25 MB", "File size must be 1 byte to 25 MB"),
    "STORAGE_FULL": ("Penyimpanan hampir penuh. Hapus file di Sampah dulu.",
                     "Storage is almost full. Empty the Trash first."),
    "STORAGE_DOWN": ("Penyimpanan file tidak bisa dihubungi. Coba lagi.", "File storage cannot be reached. Try again."),
    "STORAGE_UNSET": ("Penyimpanan file belum diatur di server (.env)", "File storage is not configured on the server"),
    "MASTER_CHANGED": ("MASTER_KEY di server berbeda dari yang dipakai sebelumnya. Kembalikan kunci yang lama.",
                       "MASTER_KEY on the server differs from the one used before. Restore the previous key."),
    "BULK_FAILED": ("{why}", "{why}"),
    "NAME_TAKEN": ("Nama ini sudah dipakai di folder ini", "This name is already used in this folder"),
    "COPY_TOO_MANY": ("Terlalu banyak isi untuk disalin sekaligus (maksimal 2.000)",
                      "Too many items to copy at once (maximum 2,000)"),
    "UPLOAD_MISSING": ("File belum diterima utuh. Unggah ulang.", "The file did not arrive intact. Upload it again."),
    "MOVE_INSIDE": ("Folder tidak bisa dipindahkan ke dalam dirinya sendiri", "A folder cannot be moved into itself"),
    "MOVE_OTHERS": ("Berisi file milik pengguna lain, jadi harus tetap di Berkas Bersama",
                    "It contains files from another user, so it must stay in Shared files"),
    "MAIL_STORE_SUBJECT": ("Penyimpanan simpanaa sudah {n}%", "simpanaa storage is {n}% full"),
    "MAIL_STORE_BODY": ("Pemakaian penyimpanan simpanaa sudah {n}%. Hapus file yang tidak diperlukan, lalu kosongkan Sampah.",
                        "simpanaa storage is {n}% full. Delete files you no longer need, then empty the Trash."),
    # Bagikan
    "MONTHS": ("Januari,Februari,Maret,April,Mei,Juni,Juli,Agustus,September,Oktober,November,Desember",
               "January,February,March,April,May,June,July,August,September,October,November,December"),
    "SHARE_NOLIMIT": ("tanpa batas waktu", "no time limit"),
    "SHARE_DAYS": ("Lama link harus 1 sampai 365 hari", "The link must last 1 to 365 days"),
    "SHARE_NAME": ("Isi nama dan perusahaan tujuan", "Enter the name and the company"),
    "SHARE_EMPTY": ("Tidak ada file di dalam yang dipilih", "There are no files in your selection"),
    "SHARE_MANY": ("Maksimal {n} file dalam satu link", "Up to {n} files per link"),
    "MARK_TYPE": ("Watermark hanya bisa untuk foto dan PDF", "Watermarks only work on photos and PDFs"),
    "MARK_SIZE": ("Hasil watermark terlalu besar (maksimal 25 MB)", "The watermarked copy is too large (25 MB at most)"),
    "MARK_CHANGED": ("File atau tulisannya baru saja diubah. Coba lagi.", "The file or text has just changed. Try again."),
    "WARRANTY_FIRST": ("Barangnya ada di Sampah. Pulihkan barangnya dulu.", "The item is in Trash. Restore the item first."),
    "SHARE_NONE": ("Centang minimal satu file yang boleh dilihat", "Tick at least one file that can be seen"),
    "SHARE_DELETED": ("Link ini sudah dihapus. Pulihkan dulu dari Sampah.", "This link was deleted. Restore it from Trash first."),
    "SHARE_ENDED": ("Link yang sudah berakhir dibuka lagi dari menu Dibagikan, dengan memilih waktu baru",
                    "Reopen an ended link from Share links by choosing a new end date"),
    "SHARE_MISSING": ("Link tidak ditemukan", "Link not found"),
    "SHARE_OVER": ("Link ini sudah berakhir", "This link has ended"),
    "SHARE_ASKED": ("Permintaan sudah pernah dikirim", "A request has already been sent"),
    "MAIL_ASK_SUBJECT": ("Permintaan perpanjangan: {title}", "Extension request: {title}"),
    "MAIL_ASK_BODY": ("Penerima link \"{title}\" meminta waktu tambahan. Buka simpanaa untuk menyetujui atau menolak.",
                      "The recipient of \"{title}\" is asking for more time. Open simpanaa to approve or decline."),
    "MAIL_REOPEN_SUBJECT": ("Berkas dibuka kembali: {title}", "Files available again: {title}"),
    "MAIL_REOPEN_BODY": ("Berkas \"{title}\" sudah bisa dibuka lagi. Berlaku sampai: {date}.",
                         "The files in \"{title}\" are available again. Valid until: {date}."),
    "MAIL_END_SUBJECT": ("Link segera berakhir: {title}", "Link ending soon: {title}"),
    "MAIL_END_BODY": ("Link \"{title}\" berakhir {date}. Sejauh ini dibuka {n} kali. Perpanjang di simpanaa bila masih diperlukan.",
                      "The link \"{title}\" ends on {date}. It has been opened {n} time(s). Extend it in simpanaa if you still need it."),
    "WARRANTY_NAME": ("Nama barang harus 1 sampai 120 huruf", "The item name must be 1 to 120 characters"),
    "WARRANTY_END": ("Tanggal garansi berakhir wajib diisi dengan benar", "Enter a valid warranty end date"),
    "WARRANTY_BOUGHT": ("Tanggal beli tidak benar", "The purchase date is not valid"),
    "WARRANTY_FILES": ("Paling banyak {n} file untuk satu barang", "Up to {n} files per item"),
    "WARRANTY_OWNER": ("Hanya pemiliknya yang bisa menjadikan barang ini pribadi", "Only the owner can make this item private"),
    "MAIL_WAR_ONE_SUBJECT": ("Garansi {name} habis {date}", "{name} warranty ends {date}"),
    "MAIL_WAR_ONE_BODY": ("Garansi {name} habis {date}. Cek kondisinya sekarang, supaya masih sempat diklaim kalau ada kerusakan.",
                          "The warranty for {name} ends {date}. Check it now, so there is still time to make a claim if something is wrong."),
    "MAIL_WAR_MANY_SUBJECT": ("{n} garansi segera habis", "{n} warranties ending soon"),
    "MAIL_WAR_MANY_BODY": ("{n} garansi segera habis. Cek kondisi barangnya sekarang, supaya masih sempat diklaim.",
                           "{n} warranties are ending soon. Check these items now, so there is still time to make a claim."),
    "MAIL_LONG_SUBJECT": ("{n} link tanpa batas masih terbuka", "{n} link(s) without an end date are still open"),
    "MAIL_LONG_BODY": ("Link berikut masih bisa dibuka siapa pun yang memilikinya. Hapus yang tidak diperlukan lagi.",
                       "Anyone who has these links can still open them. Delete the ones you no longer need."),
    # Email
    "MAIL_OTP_SUBJECT": ("simpanaa · Kode / Code: {otp}", "simpanaa · Kode / Code: {otp}"),
    "MAIL_OTP_REGISTER": ("Gunakan kode ini untuk menyelesaikan pendaftaran simpanaa.",
                          "Use this code to finish registering for simpanaa."),
    "MAIL_OTP_RESET": ("Gunakan kode ini untuk membuat password baru.", "Use this code to set a new password."),
    "MAIL_OTP_EMAIL2": ("Gunakan kode ini untuk menambahkan email ini ke akun simpanaa.",
                        "Use this code to add this email to a simpanaa account."),
    "MAIL_OTP_RESTORE": ("Gunakan kode ini untuk memulihkan data simpanaa dari cadangan.",
                         "Use this code to restore your simpanaa data from a backup."),
    "MAIL_BACKUP_SUBJECT": ("Cadangan simpanaa gagal dibuat", "simpanaa backup is failing"),
    "MAIL_BACKUP_BODY": ("Sudah lebih dari {n} hari tidak ada cadangan database yang berhasil dibuat. "
                         "Buka Pengaturan > Penyimpanan, lalu tekan Cadangkan sekarang untuk melihat penyebabnya.",
                         "No database backup has succeeded for more than {n} days. "
                         "Open Settings > Storage and press Back up now to see why."),
    "MAIL_OTP_FOOT": ("Kode berlaku {n} menit. Jangan berikan kepada siapa pun. Kalau bukan kamu yang meminta, abaikan email ini.",
                      "The code is valid for {n} minutes. Do not share it. Ignore this email if it was not you."),
    "MAIL_PW_SUBJECT": ("Password simpanaa diganti", "Your simpanaa password was changed"),
    "MAIL_PW_BODY": ("Password akun simpanaa kamu baru saja diganti lewat kode email, dan semua perangkat dikeluarkan. "
                     "Kalau bukan kamu, segera amankan emailmu lalu ganti password simpanaa.",
                     "Your simpanaa password was just reset with an email code and all devices were signed out. "
                     "If this was not you, secure your email account now, then change your simpanaa password."),
    "MAIL_DEV_SUBJECT": ("Perangkat baru dipercaya di simpanaa", "New trusted device on simpanaa"),
    "MAIL_DEV_BODY": ("{dev} sekarang bisa membuka simpanaa dengan PIN. "
                      "Kalau bukan kamu, cabut perangkat itu di Pengaturan dan ganti password.",
                      "{dev} can now open simpanaa with your PIN. "
                      "If this was not you, revoke it in Settings and change your password."),
}


def norm_lang(pLang: str | None) -> str:
    sLang = (pLang or "").upper()[:2]
    return sLang if sLang in aLANGS else "ID"


def tr(pCode: str, pLang: str | None = None, **pArgs) -> str:
    aText = vTEXT.get(pCode)
    if not aText:
        return pCode
    sLang = norm_lang(pLang) if pLang else vLangCtx.get()
    sText = aText[aLANGS.index(sLang)]
    return sText.format(**pArgs) if pArgs else sText
