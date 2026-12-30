# =========================
# GARANSI (MYVVAVLT_MSTWARRANTIES): satu barang, satu atau beberapa garansi (mis. servis dan kompresor), dan filenya
# File garansi disimpan di MSTFILES dengan VSTATUS "WARRANTY", sehingga tidak pernah muncul di Berkas, pencarian, atau Bagikan.
# Milik: pribadi (hanya pembuatnya) atau bersama (semua akun boleh melihat, mengubah, dan menghapus).
# =========================
import secrets

from core.audit import write_audit
from core.database import sCOL_FILES, sCOL_WARRANTIES
from core.errors import AppError
from core.sequence import next_seq
from core.timeutil import now_utc
from services.auth.mail_prefs import ways
from services.notice.notice_service import notify_others
from services.vault.common import get_warranty, new_link, show_file, user_names, visible
from services.vault.file_service import nMAX_WARRANTY, remove_objects
from services.warranty import rules

nTRASH_DAYS = 30
nMAX_COVERS = 6


def _text(pText: str, pMax: int) -> str:
    return " ".join(pText.split())[:pMax]


def _clean(pBody: dict, pOld: dict | None) -> dict:
    sName = _text(pBody["name"], 121)
    if not 1 <= len(sName) <= 120:
        raise AppError(422, "WARRANTY_NAME")
    if not 1 <= len(pBody["covers"]) <= nMAX_COVERS:
        raise AppError(422, "WARRANTY_END")
    vOld = {v["VCOVERID"]: v for v in (pOld or {}).get("ACOVERS", [])}
    sToday, aCovers = rules.today().isoformat(), []
    for v in pBody["covers"]:
        sEnd = rules.clean_day(v["end"], True, "WARRANTY_END")
        aRemind = v.get("remind")
        if aRemind is not None:
            aRemind = [s for s in rules.slots_for(sEnd) if s in aRemind]
        vWas = vOld.pop(v.get("id") or "", None)
        # Tanggal diganti: pengingatnya dihitung dari awal lagi
        bSame = bool(vWas) and vWas["VEND"] == sEnd
        aCovers.append({"VCOVERID": vWas["VCOVERID"] if vWas else secrets.token_hex(6), "VLABEL": _text(v.get("label") or "", 60),
                        "VEND": sEnd, "AREMIND": aRemind, "VSET": vWas["VSET"] if bSame else sToday})
    return {
        "VNAME": sName, "BSHARED": "Y" if pBody["shared"] else "N", "ACOVERS": aCovers,
        "VBOUGHT": rules.clean_day(pBody["bought"], False, "WARRANTY_BOUGHT") if pBody["bought"] else "",
        "VSTORE": _text(pBody["store"], 100), "VSERIAL": _text(pBody["serial"], 100), "VNOTE": pBody["note"].strip()[:2000],
    }


# =========================
# BENTUK UNTUK LAYAR
# =========================
def _next(pCover: dict, pUser: dict, pToday) -> dict | None:
    """Pengingat berikutnya untuk orang ini, mengikuti pengaturan barang atau matrix akunnya."""
    sEnd, bOwn = pCover["VEND"], pCover["AREMIND"] is not None
    for s in rules.slots_for(sEnd):
        if bOwn and s not in pCover["AREMIND"]:
            continue
        dDay = rules.slot_day(sEnd, s)
        if dDay > pToday and any(ways(pUser, rules.kind_for(sEnd), s, bOwn).values()):
            return {"Slot": s, "Day": dDay.isoformat(), "Month": rules.is_month(sEnd)}
    return None


def show(pItem: dict, pNames: dict, pUser: dict, pFiles: list[dict]) -> dict:
    dToday = rules.today()
    aCovers = [{
        "Id": v["VCOVERID"], "Label": v["VLABEL"], "End": v["VEND"], "Last": rules.last_day(v["VEND"]).isoformat(),
        "DaysLeft": (rules.last_day(v["VEND"]) - dToday).days, "State": rules.state(v["VEND"], dToday),
        "Remind": v["AREMIND"], "Next": _next(v, pUser, dToday),
    } for v in pItem["ACOVERS"]]
    # Yang ditampilkan di daftar: garansi terdekat yang masih berlaku; bila semua habis, yang terakhir habis
    aLive = sorted((v for v in aCovers if v["State"] != "ENDED"), key=lambda v: v["Last"])
    vMain = aLive[0] if aLive else max(aCovers, key=lambda v: v["Last"])
    aNext = sorted((v["Next"] for v in aCovers if v["Next"]), key=lambda v: v["Day"])
    return {
        "Id": pItem["IWARRANTYID"], "Name": pItem["VNAME"], "Shared": pItem["BSHARED"] == "Y", "Link": pItem["VLINKCD"],
        "Owner": pNames.get(pItem["IUSERID"], ""), "Mine": pItem["IUSERID"] == pUser["IUSERID"], "Updated": pItem["DUPDATED"],
        "Bought": pItem["VBOUGHT"], "Store": pItem["VSTORE"], "Serial": pItem["VSERIAL"], "Note": pItem["VNOTE"],
        "Covers": aCovers, "Main": vMain, "Next": aNext[0] if aNext else None,
        "Files": [show_file(v, pNames) for v in pFiles],
    }


def _files(pDb, pIds: list[int]) -> dict:
    vOut = {i: [] for i in pIds}
    for v in pDb[sCOL_FILES].find({"IWARRANTYID": {"$in": pIds}, "VSTATUS": "WARRANTY"}).sort("IFILEID", 1):
        vOut[v["IWARRANTYID"]].append(v)
    return vOut


def list_all(pDb, pUser: dict) -> list[dict]:
    aItems = list(pDb[sCOL_WARRANTIES].find({"VSTATUS": "ACTIVE", **visible(pUser["IUSERID"])}))
    vNames, vFiles = user_names(pDb), _files(pDb, [v["IWARRANTYID"] for v in aItems])
    aOut = [show(v, vNames, pUser, vFiles[v["IWARRANTYID"]]) for v in aItems]
    # Yang paling cepat habis di atas; yang sudah habis di bawah, yang terbaru lebih dulu
    aLive = sorted((v for v in aOut if v["Main"]["State"] != "ENDED"), key=lambda v: (v["Main"]["Last"], v["Name"].lower()))
    return aLive + sorted((v for v in aOut if v["Main"]["State"] == "ENDED"), key=lambda v: v["Main"]["Last"], reverse=True)


def get_one(pDb, pUser: dict, pId: int) -> dict:
    vItem = get_warranty(pDb, pUser["IUSERID"], pId)
    return show(vItem, user_names(pDb), pUser, _files(pDb, [pId])[pId])


# =========================
# MENAMBAH & MENGUBAH
# =========================
def create(pDb, pUser: dict, pBody: dict) -> dict:
    vSet, dNow = _clean(pBody, None), now_utc()
    iId = next_seq(pDb, "SE_MSTWARRANTIES")
    pDb[sCOL_WARRANTIES].insert_one({
        "IWARRANTYID": iId, "IUSERID": pUser["IUSERID"], **vSet, "ASENT": [], "VLINKCD": new_link(),
        "VSTATUS": "ACTIVE", "DTRASHED": None, "DCREATED": dNow, "DUPDATED": dNow,
    })
    write_audit(pDb, pUser["IUSERID"], "WARRANTY_ADDED", "WARRANTY", iId, {"Name": vSet["VNAME"]}, vSet["BSHARED"])
    return get_one(pDb, pUser, iId)


def update(pDb, pUser: dict, pId: int, pBody: dict) -> dict:
    vOld = get_warranty(pDb, pUser["IUSERID"], pId)
    vSet = _clean(pBody, vOld)
    # Barang orang lain hanya bisa dilihat karena bersama; hanya pemiliknya yang boleh menjadikannya pribadi
    if vSet["BSHARED"] == "N" and vOld["IUSERID"] != pUser["IUSERID"]:
        raise AppError(403, "WARRANTY_OWNER")
    aEnds = {f"{v['VCOVERID']}:{v['VEND']}" for v in vSet["ACOVERS"]}
    aSent = [s for s in vOld["ASENT"] if s.rsplit(":", 2)[0] in aEnds]  # catatan kirim untuk tanggal lama dibuang
    pDb[sCOL_WARRANTIES].update_one({"IWARRANTYID": pId}, {"$set": {**vSet, "ASENT": aSent, "DUPDATED": now_utc()}})
    pDb[sCOL_FILES].update_many({"IWARRANTYID": pId}, {"$set": {"BSHARED": vSet["BSHARED"]}})
    sShared = "Y" if "Y" in (vOld["BSHARED"], vSet["BSHARED"]) else "N"
    write_audit(pDb, pUser["IUSERID"], "WARRANTY_EDITED", "WARRANTY", pId, {"Name": vSet["VNAME"]}, sShared)
    return get_one(pDb, pUser, pId)


def set_file_type(pDb, pUser: dict, pId: int, pFileId: int, pType: str) -> dict:
    get_warranty(pDb, pUser["IUSERID"], pId)
    vRule = {"IFILEID": pFileId, "IWARRANTYID": pId, "VSTATUS": "WARRANTY"}
    if not pDb[sCOL_FILES].update_one(vRule, {"$set": {"VDOCTYPE": pType}}).matched_count:
        raise AppError(404, "NOT_FOUND")
    return get_one(pDb, pUser, pId)


def remove_file(pDb, pUser: dict, pId: int, pFileId: int) -> dict:
    vItem = get_warranty(pDb, pUser["IUSERID"], pId)
    vFile = pDb[sCOL_FILES].find_one({"IFILEID": pFileId, "IWARRANTYID": pId, "VSTATUS": "WARRANTY"})
    if not vFile:
        raise AppError(404, "NOT_FOUND")
    pDb[sCOL_FILES].update_one({"IFILEID": pFileId}, {"$set": {
        "VSTATUS": "TRASH", "VTRASHKEY": f"FILE:{pFileId}", "DTRASHED": now_utc(), "ITRASHBY": pUser["IUSERID"]}})
    write_audit(pDb, pUser["IUSERID"], "TRASHED", "FILE", pFileId, {"Name": vFile["VFILENM"]}, vItem["BSHARED"])
    if vItem["BSHARED"] == "Y":
        notify_others(pDb, pUser["IUSERID"], "PARTNER_TRASHED", vFile["VFILENM"])
    return get_one(pDb, pUser, pId)


def restore_file(pDb, pUserId: int, pFile: dict) -> None:
    """Kembali ke barangnya. Barangnya sendiri di Sampah: pulihkan barangnya dulu."""
    vItem = pDb[sCOL_WARRANTIES].find_one({"IWARRANTYID": pFile["IWARRANTYID"], "VSTATUS": "ACTIVE"})
    if not vItem:
        raise AppError(422, "WARRANTY_FIRST")
    if pDb[sCOL_FILES].count_documents({"IWARRANTYID": vItem["IWARRANTYID"], "VSTATUS": {"$in": ["WARRANTY", "PENDING"]}}) >= nMAX_WARRANTY:
        raise AppError(422, "WARRANTY_FILES", n=nMAX_WARRANTY)
    pDb[sCOL_FILES].update_one({"IFILEID": pFile["IFILEID"], "VSTATUS": "TRASH"}, {
        "$set": {"VSTATUS": "WARRANTY", "VTRASHKEY": None, "DTRASHED": None}, "$unset": {"ITRASHBY": ""}})
    write_audit(pDb, pUserId, "RESTORED", "FILE", pFile["IFILEID"], {"Name": pFile["VFILENM"]}, vItem["BSHARED"])


# =========================
# SAMPAH (30 hari, sama seperti berkas). Filenya tetap terikat ke barang dan tidak bisa dibuka selama di Sampah.
# =========================
def trash(pDb, pUserId: int, pId: int) -> None:
    vItem = get_warranty(pDb, pUserId, pId)
    pDb[sCOL_WARRANTIES].update_one({"IWARRANTYID": pId}, {"$set": {"VSTATUS": "TRASH", "DTRASHED": now_utc(), "ITRASHBY": pUserId}})
    write_audit(pDb, pUserId, "TRASHED", "WARRANTY", pId, {"Name": vItem["VNAME"]}, vItem["BSHARED"])
    if vItem["BSHARED"] == "Y":
        notify_others(pDb, pUserId, "PARTNER_TRASHED", vItem["VNAME"])


def restore(pDb, pUserId: int, pId: int) -> None:
    vItem = get_warranty(pDb, pUserId, pId, "TRASH")
    pDb[sCOL_WARRANTIES].update_one({"IWARRANTYID": pId}, {"$set": {"VSTATUS": "ACTIVE", "DTRASHED": None}, "$unset": {"ITRASHBY": ""}})
    write_audit(pDb, pUserId, "RESTORED", "WARRANTY", pId, {"Name": vItem["VNAME"]}, vItem["BSHARED"])


def _erase(pDb, pId: int) -> bool:
    aFiles = list(pDb[sCOL_FILES].find({"IWARRANTYID": pId}))
    if remove_objects(pDb, aFiles) < len(aFiles):
        return False
    pDb[sCOL_WARRANTIES].delete_one({"IWARRANTYID": pId, "VSTATUS": "TRASH"})
    return True


def purge(pDb, pUserId: int, pId: int) -> None:
    vItem = get_warranty(pDb, pUserId, pId, "TRASH")
    if not _erase(pDb, pId):
        raise AppError(503, "STORAGE_DOWN")
    write_audit(pDb, pUserId, "PURGED", "WARRANTY", pId, {"Name": vItem["VNAME"]}, vItem["BSHARED"])


def purge_expired(pDb, pBefore) -> int:
    aIds = pDb[sCOL_WARRANTIES].distinct("IWARRANTYID", {"VSTATUS": "TRASH", "DTRASHED": {"$lt": pBefore}})
    return sum(_erase(pDb, i) for i in aIds)


def list_trash(pDb, pUserId: int) -> list[dict]:
    vNames = user_names(pDb)
    aItems = list(pDb[sCOL_WARRANTIES].find({"VSTATUS": "TRASH", **visible(pUserId)}))
    vFiles = _files(pDb, [v["IWARRANTYID"] for v in aItems])
    return [{
        "Id": v["IWARRANTYID"], "Name": v["VNAME"], "Shared": v["BSHARED"] == "Y", "Type": "WARRANTY",
        "Count": len(vFiles[v["IWARRANTYID"]]), "Trashed": v["DTRASHED"], "Updated": v["DUPDATED"], "By": vNames.get(v["ITRASHBY"], ""), "Owner": vNames.get(v["IUSERID"], ""),
        "DaysLeft": max(nTRASH_DAYS - (now_utc() - v["DTRASHED"]).days, 0),
    } for v in aItems]
