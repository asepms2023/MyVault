# =========================
# MEMULIHKAN LEWAT TOMBOL (database masih hidup). Database yang hilang dipulihkan dengan scripts/pulihkan.py
# Yang dipulihkan: berkas sendiri + Berkas Bersama. Akun, password, dan berkas pribadi orang lain tidak disentuh.
# - Berkas yang lebih baru daripada cadangan tetap ada. Isi file yang sudah diganti tetap memakai isi terbaru.
# - Yang ada di Sampah saat dicadangkan tidak dihidupkan lagi.
# - Tidak pernah melonggarkan privasi: yang sekarang pribadi tetap pribadi, link yang sudah ditutup tetap tertutup.
# =========================
from datetime import timedelta

from core import objectstore
from core.audit import write_audit
from core.database import sCOL_CONFIGS, sCOL_DEVICES, sCOL_FILES, sCOL_FOLDERS, sCOL_SEQS, sCOL_SHARES
from core.errors import AppError
from core.settings import get_settings
from core.timeutil import now_utc
from services.auth import device_service, otp_service
from services.backup import backup_service
from services.notice.notice_service import notify_others
from services.vault.name_service import free_name, vPLACE

vFIELDS = {"FILE": ("VFILENM", "VNOTE", "BSENSITIVE"), "FOLDER": ("VFOLDNM", "VNOTE")}
nNAMES = 5


def may_restore(pUser: dict) -> bool:
    aOnly = get_settings().restore_emails()
    return not aOnly or pUser["VEMAILPRI"] in aOnly


def _mine(pItem: dict, pUserId: int) -> bool:
    return pItem["BSHARED"] == "Y" or pItem["IUSERID"] == pUserId


def _load(pDb, pUser: dict, pName: str) -> dict:
    if not may_restore(pUser):
        raise AppError(403, "RESTORE_DENIED")
    vSnap = backup_service.load(pName)
    if vSnap["DbId"] != backup_service.db_id(pDb):
        raise AppError(409, "BACKUP_OTHER")
    return vSnap


# =========================
# RENCANA: apa saja yang akan berubah. Dipakai untuk penjelasan di layar DAN saat dijalankan.
# =========================
def _place(pOld: dict, pNow: dict, pUserId: int, pParent: str) -> dict:
    vHere = {"BSHARED": pNow["BSHARED"], pParent: pNow[pParent]}
    vThere = {"BSHARED": pOld["BSHARED"], pParent: pOld[pParent]}
    if pNow["BSHARED"] == pOld["BSHARED"]:
        return vThere
    # Sekarang pribadi: tidak dibagikan lagi. Sekarang bersama: ditarik kembali hanya bila masih milik sendiri.
    return vThere if pOld["BSHARED"] == "N" and pNow["IUSERID"] == pUserId else vHere


def plan(pDb, pUserId: int, pSnap: dict) -> dict:
    vPlan = {"Set": [], "Add": [], "Shares": [], "Back": [], "Changed": [], "Lost": [], "Newer": 0, "Shared": False}
    aObjects = None
    for sKind in ("FOLDER", "FILE"):
        sCol, sId, sName, sParent = vPLACE[sKind]
        vNow = {v[sId]: v for v in pDb[sCol].find({})}
        aOld = [v for v in pSnap["Tables"][sCol] if v["VSTATUS"] == "ACTIVE" and _mine(v, pUserId)]
        aIds = {v[sId] for v in aOld}
        vPlan["Newer"] += sum(v["VSTATUS"] == "ACTIVE" and _mine(v, pUserId) and v[sId] not in aIds for v in vNow.values())
        for vOld in aOld:
            vCur = vNow.get(vOld[sId])
            if vCur:
                if not _mine(vCur, pUserId) or vCur["VSTATUS"] not in ("ACTIVE", "TRASH"):
                    continue
                vWant = {**{k: vOld.get(k) for k in vFIELDS[sKind]}, **_place(vOld, vCur, pUserId, sParent), "VSTATUS": "ACTIVE"}
                if sKind == "FILE" and vCur["BSENSITIVE"] == "Y":
                    vWant["BSENSITIVE"] = "Y"
                vDiff = {k: v for k, v in vWant.items() if (vCur.get(k) or None) != (v or None)}
                if not vDiff:
                    continue
                vPlan["Set"].append((sKind, vOld[sId], vDiff))
                vPlan["Back" if "VSTATUS" in vDiff else "Changed"].append(vOld[sName])
            else:
                if sKind == "FILE":
                    aObjects = objectstore.list_objects("f/") if aObjects is None else aObjects
                    if vOld["VOBJKEY"] not in aObjects:
                        vPlan["Lost"].append(vOld[sName])
                        continue
                    if vOld.get("VTHUMBKEY") not in aObjects:
                        vOld = {**vOld, "VTHUMBKEY": None}
                vPlan["Add"].append((sKind, vOld))
                vPlan["Back"].append(vOld[sName])
            vPlan["Shared"] |= vOld["BSHARED"] == "Y"
    _plan_shares(pDb, pUserId, pSnap, vPlan)
    return vPlan


def _plan_shares(pDb, pUserId: int, pSnap: dict, pPlan: dict) -> None:
    """Hanya link yang datanya benar-benar tidak ada. Aplikasi tidak pernah menghapus data link, jadi ini akibat kerusakan."""
    aHave = set(pDb[sCOL_SHARES].distinct("ISHAREID"))
    aGone = [v for v in pSnap["Tables"][sCOL_SHARES] if v["IUSERID"] == pUserId and v["ISHAREID"] not in aHave]
    if not aGone:
        return
    aIds, aFiles = {v["ISHAREID"] for v in aGone}, set(pDb[sCOL_FILES].distinct("IFILEID"))
    aObjects = objectstore.list_objects("f/")
    pPlan["Shares"] = aGone
    pPlan["Back"] += [v["VTITLE"] for v in aGone]
    pPlan["Add"] += [("FILE", v) for v in pSnap["Tables"][sCOL_FILES] if v["VSTATUS"] == "SHARE" and v["ISHAREID"] in aIds
                     and v["IFILEID"] not in aFiles and v["VOBJKEY"] in aObjects]


def preview(pDb, pUser: dict, pName: str) -> dict:
    vPlan = plan(pDb, pUser["IUSERID"], _load(pDb, pUser, pName))
    return {**{s: {"Count": len(vPlan[s]), "Names": vPlan[s][:nNAMES]} for s in ("Back", "Changed", "Lost")}, "Newer": vPlan["Newer"]}


# =========================
# VERIFIKASI: PIN perangkat ini, atau kode ke email pertama
# =========================
def send_code(pDb, pUser: dict, pLang: str) -> dict:
    if not may_restore(pUser):
        raise AppError(403, "RESTORE_DENIED")
    return otp_service.send_otp(pDb, "RESTORE", pUser["VEMAILPRI"], pLang, pUser["IUSERID"])


def _verify(pDb, pUser: dict, pDevice: dict, pMethod: str, pCode: str) -> None:
    if pMethod == "email":
        otp_service.check_otp(pDb, "RESTORE", pUser["VEMAILPRI"], pCode, pUser["IUSERID"])
        return
    if pDevice["BTRUSTED"] != "Y" or not pUser.get("VPINHASH"):
        raise AppError(400, "PIN_NOT_HERE")
    device_service.check_pin(pDb, pUser, pDevice, pCode)
    pDb[sCOL_DEVICES].update_one({"IDEVICEID": pDevice["IDEVICEID"]}, {"$set": {"IPINFAIL": 0}})


# =========================
# MENJALANKAN. Aman diulang bila terputus di tengah: rencana dihitung lagi dari keadaan terakhir.
# =========================
def restore(pDb, pUser: dict, pDevice: dict, pName: str, pMethod: str, pCode: str) -> dict:
    vSnap = _load(pDb, pUser, pName)  # cadangan yang rusak ditolak sebelum kode dipakai
    _verify(pDb, pUser, pDevice, pMethod, pCode)
    dNow, vCol = now_utc(), pDb[sCOL_CONFIGS]
    vRule = {"ICONFIGID": 0, "$or": [{"DRESTORING": None}, {"DRESTORING": {"$lt": dNow - timedelta(minutes=5)}}]}
    if not vCol.update_one(vRule, {"$set": {"DRESTORING": dNow}}).modified_count:
        raise AppError(409, "RESTORE_BUSY")
    try:
        backup_service.save(pDb, "R")  # keadaan sekarang disimpan dulu, supaya bisa dibatalkan
        vPlan = plan(pDb, pUser["IUSERID"], vSnap)
        _apply(pDb, vPlan)
    finally:
        vCol.update_one({"ICONFIGID": 0}, {"$set": {"DRESTORING": None}})
    sDate = vSnap["At"].isoformat()
    write_audit(pDb, pUser["IUSERID"], "BACKUP_RESTORED", "BACKUP", None, None, "Y" if vPlan["Shared"] else "N")
    if vPlan["Shared"]:
        notify_others(pDb, pUser["IUSERID"], "BACKUP_RESTORED", sDate)
    return {"Back": len(vPlan["Back"]), "Changed": len(vPlan["Changed"]), "Lost": len(vPlan["Lost"])}


def _apply(pDb, pPlan: dict) -> None:
    aTouched = []
    for sKind, vDoc in pPlan["Add"]:
        sCol, sId, _, _ = vPLACE[sKind]
        pDb[sCol].insert_one(dict(vDoc))
        aTouched.append((sKind, vDoc[sId]))
    for v in pPlan["Shares"]:
        pDb[sCOL_SHARES].insert_one(dict(v))
    for sKind, iId, vDiff in pPlan["Set"]:
        sCol, sId, _, _ = vPLACE[sKind]
        vLive = {"VTRASHKEY": None, "DTRASHED": None} if "VSTATUS" in vDiff else {}
        pDb[sCol].update_one({sId: iId}, {"$set": {**vDiff, **vLive}, **({"$unset": {"ITRASHBY": ""}} if vLive else {})})
        aTouched.append((sKind, iId))
    aTouched += _fix_places(pDb)
    for sKind, iId in aTouched:  # nama yang sudah dipakai berkas lebih baru diberi angka
        sCol, sId, sName, sParent = vPLACE[sKind]
        v = pDb[sCol].find_one({sId: iId, "VSTATUS": "ACTIVE"})
        sFree = free_name(pDb, sKind, v["IUSERID"], v[sParent], v["BSHARED"], v[sName], iId) if v else None
        if v and sFree != v[sName]:
            pDb[sCol].update_one({sId: iId}, {"$set": {sName: sFree}})
    bump_sequences(pDb)


def _fix_places(pDb) -> list[tuple[str, int]]:
    """Berkas yang foldernya kini tidak aktif atau berbeda ruang dipindah ke halaman utama ruangnya sendiri."""
    vFolders = {v["IFOLDERID"]: v for v in pDb[sCOL_FOLDERS].find({"VSTATUS": "ACTIVE"})}

    def fits(v: dict, pParent: int) -> bool:
        vUp = vFolders.get(pParent)
        return bool(vUp) and vUp["BSHARED"] == v["BSHARED"] and (v["BSHARED"] == "Y" or vUp["IUSERID"] == v["IUSERID"])

    aMoved = []
    for sKind in ("FOLDER", "FILE"):
        sCol, sId, _, sParent = vPLACE[sKind]
        for v in list(pDb[sCol].find({"VSTATUS": "ACTIVE", sParent: {"$ne": None}})):
            if not fits(v, v[sParent]):
                pDb[sCol].update_one({sId: v[sId]}, {"$set": {sParent: None}})
                aMoved.append((sKind, v[sId]))
    return aMoved


def bump_sequences(pDb) -> None:
    """Nomor berikutnya tidak boleh menabrak nomor yang sudah dipakai."""
    for sSeq, sCol, sId in (("SE_MSTFILES", sCOL_FILES, "IFILEID"), ("SE_MSTFOLDERS", sCOL_FOLDERS, "IFOLDERID"),
                            ("SE_MSTSHARES", sCOL_SHARES, "ISHAREID")):
        vTop = pDb[sCol].find_one({}, {sId: 1}, sort=[(sId, -1)])
        if vTop:
            pDb[sCOL_SEQS].update_one({"VSEQNM": sSeq}, {"$max": {"ISEQVAL": vTop[sId]}}, upsert=True)
