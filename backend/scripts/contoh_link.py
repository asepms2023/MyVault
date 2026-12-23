# =========================
# DATA CONTOH UNTUK MENCOBA BAGIKAN (semua keadaan link sekaligus). Jalankan dari folder backend:
#   python -m scripts.contoh_link anti            membuat contoh untuk username "anti"
#   python -m scripts.contoh_link anti --hapus    menghapus semua contohnya
# File contohnya dibuat di sini (bukan dokumen asli), dienkripsi dan disimpan seperti file biasa.
# =========================
import secrets
import struct
import sys
import urllib.request
import zlib
from datetime import timedelta

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from core import cipher, objectstore
from core.database import get_db, sCOL_FILES, sCOL_FOLDERS, sCOL_NOTICES, sCOL_SHARES, sCOL_USERS
from core.sequence import next_seq
from core.timeutil import now_utc
from services.notice.notice_service import notify
from services.share import share_service
from services.share.common import share_files, share_url
from services.vault.common import new_link, vTYPES
from services.vault.file_service import remove_objects

sFOLDER = "Contoh Lamaran"


def _pdf(pTitle: str, pLines: list[str], pUrl: str = "") -> bytes:
    """PDF satu halaman sederhana, dengan satu link yang bisa diklik."""
    def clean(s):
        return s.replace("\\", "").replace("(", "").replace(")", "")
    sBody = f"BT /F1 24 Tf 60 760 Td ({clean(pTitle)}) Tj ET\n"
    for i, sLine in enumerate(pLines):
        sBody += f"BT /F1 12 Tf 60 {720 - i * 22} Td ({clean(sLine)}) Tj ET\n"
    aObj = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
            "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R"
            + (" /Annots [6 0 R]" if pUrl else "") + " >>",
            "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>", f"<< /Length {len(sBody)} >>\nstream\n{sBody}endstream"]
    if pUrl:
        aObj.append(f"<< /Type /Annot /Subtype /Link /Rect [58 714 400 734] /Border [0 0 0] /A << /S /URI /URI ({pUrl}) >> >>")
    bOut, aPos = b"%PDF-1.4\n", []
    for i, s in enumerate(aObj, 1):
        aPos.append(len(bOut))
        bOut += f"{i} 0 obj\n{s}\nendobj\n".encode()
    nStart = len(bOut)
    bOut += f"xref\n0 {len(aObj) + 1}\n0000000000 65535 f \n".encode() + b"".join(f"{n:010d} 00000 n \n".encode() for n in aPos)
    return bOut + f"trailer << /Size {len(aObj) + 1} /Root 1 0 R >>\nstartxref\n{nStart}\n%%EOF".encode()


def _png() -> bytes:
    """Kartu biru polos, pengganti foto KTP."""
    def chunk(pName, pData):
        return struct.pack(">I", len(pData)) + pName + pData + struct.pack(">I", zlib.crc32(pName + pData))
    nW, nH = 480, 300
    bRow = b"\0" + b"\x9c\xc3\xe6" * nW
    bPhoto = b"\0" + b"\x9c\xc3\xe6" * 330 + b"\x5b\x86\xb0" * 110 + b"\x9c\xc3\xe6" * 40
    bRaw = b"".join(bPhoto if 60 < y < 200 else bRow for y in range(nH))
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", nW, nH, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(bRaw)) + chunk(b"IEND", b""))


def _store(pDb, pUserId: int, pFolderId: int, pName: str, pData: bytes, pSensitive: bool = False) -> None:
    bKey, bIv = cipher.new_file_key(), secrets.token_bytes(12)
    sObjKey = f"f/{secrets.token_urlsafe(24)}"
    vReq = urllib.request.Request(objectstore.put_url(sObjKey), method="PUT", data=bIv + AESGCM(bKey).encrypt(bIv, pData, None))
    urllib.request.urlopen(vReq, timeout=30)
    sExt, dNow = pName.rsplit(".", 1)[1], now_utc()
    pDb[sCOL_FILES].insert_one({
        "IFILEID": next_seq(pDb, "SE_MSTFILES"), "IUSERID": pUserId, "BSHARED": "N", "IFOLDERID": pFolderId, "VFILENM": pName,
        "VEXT": sExt, "VKIND": vTYPES[sExt][0], "NSIZE": len(pData), "VSTORCD": "B2", "VOBJKEY": sObjKey, "VTHUMBKEY": None,
        "VKEYENC": cipher.wrap_key(bKey, sObjKey), "VNOTE": "", "BSENSITIVE": "Y" if pSensitive else "N", "VLINKCD": new_link(),
        "VSTATUS": "ACTIVE", "VTRASHKEY": None, "DTRASHED": None, "DCREATED": dNow, "DUPDATED": dNow, "BDEMO": "Y",
    })


def remove(pDb, pUserId: int) -> None:
    aShares = list(pDb[sCOL_SHARES].find({"IUSERID": pUserId, "BDEMO": "Y"}))
    for v in aShares:
        remove_objects(pDb, share_files(pDb, v["ISHAREID"]))
        pDb[sCOL_NOTICES].delete_many({"IUSERID": pUserId, "IREFID": v["ISHAREID"]})
        pDb[sCOL_SHARES].delete_one({"ISHAREID": v["ISHAREID"]})
    remove_objects(pDb, list(pDb[sCOL_FILES].find({"IUSERID": pUserId, "BDEMO": "Y"})))
    pDb[sCOL_FOLDERS].delete_many({"IUSERID": pUserId, "BDEMO": "Y"})


def build(pDb, pUser: dict) -> list[tuple[str, str, str]]:
    iUser, dNow = pUser["IUSERID"], now_utc()
    cipher.guard_master(pDb)
    iFolder = next_seq(pDb, "SE_MSTFOLDERS")
    pDb[sCOL_FOLDERS].insert_one({
        "IFOLDERID": iFolder, "IUSERID": iUser, "BSHARED": "N", "IPARENTID": None, "VFOLDNM": sFOLDER, "VNOTE": "", "BSENSITIVE": "N",
        "VLINKCD": new_link(), "VSTATUS": "ACTIVE", "VTRASHKEY": None, "DTRASHED": None, "DCREATED": dNow, "DUPDATED": dNow, "BDEMO": "Y"})
    sName = pUser["VDISPNAME"]
    _store(pDb, iUser, iFolder, "1. CV Contoh.pdf", _pdf(f"CV {sName}", ["Klik di sini untuk membuka LinkedIn", "Ini dokumen contoh, bukan data asli."],
                                                       "https://www.linkedin.com"))
    _store(pDb, iUser, iFolder, "2. Ijazah Contoh.pdf", _pdf("IJAZAH CONTOH", ["Hanya untuk mencoba tampilan penerima."]))
    _store(pDb, iUser, iFolder, "3. KTP Contoh.png", _png(), True)
    iKtp = pDb[sCOL_FILES].find_one({"IFOLDERID": iFolder, "BSENSITIVE": "Y"})["IFILEID"]

    aPlan = [  # tujuan, hari, perubahan setelah dibuat, yang bisa dicoba
        ("PT Contoh Aktif", 14, {}, "Masih aktif: lihat dan unduh"),
        ("PT Contoh Segera Berakhir", 3, {"DEXPIRES": dNow + timedelta(hours=20)}, "Tinggal 20 jam"),
        ("PT Contoh Tanpa Batas", None, {}, "Tanpa batas waktu"),
        ("PT Contoh Sudah Berakhir", 3, {"DEXPIRES": dNow - timedelta(minutes=5)}, "Berakhir: tekan Minta perpanjangan"),
        ("PT Contoh Menunggu Jawaban", 3, {"DEXPIRES": dNow - timedelta(minutes=5), "VREQSTAT": "PENDING", "DREQUESTED": dNow,
                                         "VREQEMAIL": None}, "Permintaan menunggu Anda setujui atau tolak"),
        ("PT Contoh Ditolak", 3, {"DEXPIRES": dNow - timedelta(minutes=5), "VREQSTAT": "REJECTED"}, "Permintaan sudah ditolak"),
    ]
    aOut = []
    for sCompany, nDays, vChange, sHint in aPlan:
        iId = share_service.create(pDb, pUser, "JOB", sName, sCompany, nDays, [("FOLDER", iFolder)], [iKtp])["Id"]
        if "DEXPIRES" in vChange and vChange["DEXPIRES"] <= dNow:
            vChange = {**vChange, "VSTATUS": "TRASH", "VENDREASON": "EXPIRED", "DTRASHED": vChange["DEXPIRES"]}
        pDb[sCOL_SHARES].update_one({"ISHAREID": iId}, {"$set": {**vChange, "BDEMO": "Y"}})
        vShare = pDb[sCOL_SHARES].find_one({"ISHAREID": iId})
        if vShare["VREQSTAT"] == "PENDING":
            notify(pDb, iUser, "SHARE_ASKED", vShare["VTITLE"], iId)
        aOut.append((sCompany, sHint, share_url(vShare)))
    return aOut


def main(pArgs: list[str]) -> int:
    aNames = [s for s in pArgs if not s.startswith("--")]
    if len(aNames) != 1:
        print("Pakai: python -m scripts.contoh_link USERNAME [--hapus]")
        return 1
    vDb = get_db()
    vUser = vDb[sCOL_USERS].find_one({"VUSERNAME": aNames[0].strip().lower(), "BACTIVE": "Y"})
    if not vUser:
        print(f"Username \"{aNames[0]}\" tidak ditemukan.")
        return 1
    remove(vDb, vUser["IUSERID"])
    if "--hapus" in pArgs:
        print("Semua data contoh sudah dihapus.")
        return 0
    print("Membuat contoh...\n")
    for sCompany, sHint, sUrl in build(vDb, vUser):
        print(f"{sCompany}\n  {sHint}\n  {sUrl}\n")
    print("Buka link di jendela Incognito supaya tampil seperti yang dilihat HRD.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
