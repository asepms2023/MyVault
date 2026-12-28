# =========================
# PENGATURAN NOTIFIKASI PER AKUN (matrix di Pengaturan > Notifikasi), disimpan di VNOTIF
# - Tiap jenis: saklar Aktif + waktu. Tiap waktu: di aplikasi (lonceng) dan/atau email.
# - Garansi punya waktu (M-3 ... Hari H); jenis lain hanya "saat terjadi" (NOW).
# - Email utama mati = tidak ada email, kecuali kode OTP dan "password diganti", yang selalu dikirim dan tidak lewat sini.
# - Akun lama belum punya VNOTIF: pilihannya dibaca dari AMAILOFF dan AMAILON sampai pertama kali disimpan.
# =========================
from core.audit import write_audit
from core.database import sCOL_USERS
from core.timeutil import now_utc

aDATE_SLOTS = ("M3", "M2", "M1", "H7", "H1", "H0")
aMONTH_SLOTS = ("M3", "M2", "M1", "H0")
_NOW = {"NOW": (True, True)}
_ON, _OFF = (True, True), (False, False)
# Kode: (kelompok, aktif di awal, {waktu: (aplikasi, email)}, saluran yang tersedia)
vKINDS = {
    "WDATE": ("WARRANTY", True, {"M3": _OFF, "M2": _OFF, "M1": _ON, "H7": _ON, "H1": (True, False), "H0": _OFF}, ("App", "Email")),
    "WMONTH": ("WARRANTY", True, {"M3": _OFF, "M2": (True, False), "M1": _ON, "H0": _ON}, ("App", "Email")),
    "SHAREREQ": ("SHARE", True, _NOW, ("App", "Email")),
    "SHAREEND": ("SHARE", True, _NOW, ("App", "Email")),
    "SHAREOPEN": ("SHARE", True, _NOW, ("App",)),
    "SHARELONG": ("SHARE", False, _NOW, ("Email",)),
    "PARTNER": ("SYSTEM", True, _NOW, ("App",)),
    "DEVICE": ("SYSTEM", True, _NOW, ("App", "Email")),
    "STORAGE": ("SYSTEM", True, _NOW, ("App", "Email")),
    "BACKUP": ("SYSTEM", True, _NOW, ("App", "Email")),
}
aMAILS = ("DEVICE", "STORAGE", "BACKUP", "SHAREREQ", "SHAREEND", "SHARELONG")


def prefs(pUser: dict) -> dict:
    """Bentuk lengkap: bawaan, ditimpa pilihan lama, lalu ditimpa pilihan yang disimpan. Isi yang tidak dikenal diabaikan."""
    vSaved = pUser.get("VNOTIF") or {}
    aOff, aOn = pUser.get("AMAILOFF") or [], pUser.get("AMAILON") or []
    aKinds = []
    for sKind, (sGroup, bOn, vSlots, aWays) in vKINDS.items():
        vMine = (vSaved.get("Kinds") or {}).get(sKind) or {}
        vOut = {}
        for sSlot, (bApp, bEmail) in vSlots.items():
            vPick = (vMine.get("Slots") or {}).get(sSlot) or {}
            vOut[sSlot] = {"App": "App" in aWays and bool(vPick.get("App", bApp)),
                           "Email": "Email" in aWays and bool(vPick.get("Email", bEmail and (bool(vSaved) or sKind not in aOff)))}
        bStart = bOn or (not vSaved and sKind in aOn)
        aKinds.append({"Kind": sKind, "Group": sGroup, "On": bool(vMine.get("On", bStart)), "Ways": list(aWays), "Slots": vOut})
    return {"Email": bool(vSaved.get("Email", True)), "Kinds": aKinds}


def ways(pUser: dict, pKind: str, pSlot: str = "NOW", pForce: bool = False) -> dict:
    """Lewat mana kabar ini dikirim. pForce: waktunya dipilih khusus untuk satu barang, jadi memakai saluran yang sedang menyala
    di waktu mana pun untuk jenis itu (bila semua waktu dimatikan, lewat aplikasi)."""
    vAll = prefs(pUser)
    vKind = next(v for v in vAll["Kinds"] if v["Kind"] == pKind)
    if not vKind["On"]:
        return {"App": False, "Email": False}
    vSlot = vKind["Slots"].get(pSlot) or {"App": False, "Email": False}
    if pForce:
        aAll = list(vKind["Slots"].values())
        bEmail = any(v["Email"] for v in aAll)
        vSlot = {"App": any(v["App"] for v in aAll) or not bEmail, "Email": bEmail}
    return {"App": vSlot["App"], "Email": vSlot["Email"] and vAll["Email"]}


def wants(pUser: dict, pMail: str) -> bool:
    return ways(pUser, pMail)["Email"]


def mail_settings(pUser: dict) -> dict:
    return {s: wants(pUser, s) for s in aMAILS}


def _store(pDb, pUser: dict, pAll: dict) -> dict:
    vKeep = {"Email": pAll["Email"], "Kinds": {v["Kind"]: {"On": v["On"], "Slots": v["Slots"]} for v in pAll["Kinds"]}}
    pDb[sCOL_USERS].update_one({"IUSERID": pUser["IUSERID"]}, {"$set": {"VNOTIF": vKeep, "DUPDATED": now_utc()}})
    return pDb[sCOL_USERS].find_one({"IUSERID": pUser["IUSERID"]})


def save_all(pDb, pUser: dict, pEmail: bool, pKinds: dict) -> dict:
    """pKinds: {kode: {"on": bool, "slots": {waktu: {"app": bool, "email": bool}}}}. Yang tidak dikenal diabaikan."""
    vAll = prefs(pUser)
    vAll["Email"] = pEmail
    for v in vAll["Kinds"]:
        vNew = pKinds.get(v["Kind"])
        if not vNew:
            continue
        v["On"] = vNew["on"]
        for sSlot, vSlot in vNew["slots"].items():
            if sSlot in v["Slots"]:
                v["Slots"][sSlot] = {"App": vSlot["app"] and "App" in v["Ways"], "Email": vSlot["email"] and "Email" in v["Ways"]}
    if vAll != prefs(pUser):
        write_audit(pDb, pUser["IUSERID"], "NOTIFY_SET", "USER", pUser["IUSERID"])
    return _store(pDb, pUser, vAll)


def save(pDb, pUser: dict, pMail: str, pOn: bool) -> dict:
    """Satu tombol email. Masih dipakai aplikasi versi lama yang belum dimuat ulang."""
    vAll, bWas = prefs(pUser), wants(pUser, pMail)
    v = next(v for v in vAll["Kinds"] if v["Kind"] == pMail)
    v["Slots"]["NOW"]["Email"] = pOn
    if pOn:
        v["On"] = vAll["Email"] = True
    if bWas != pOn:
        write_audit(pDb, pUser["IUSERID"], "MAIL_ON" if pOn else "MAIL_OFF", "USER", pUser["IUSERID"])
    return _store(pDb, pUser, vAll)
