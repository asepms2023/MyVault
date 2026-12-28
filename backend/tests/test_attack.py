"""Simulasi serangan (Tahap 3). Setiap tes mewakili satu cara orang jahat mencoba masuk atau merusak."""
import base64
import json
import re
import threading

import jwt
import pytest

from app import app
from tests.test_auth import post, signup, sPW
from tests.test_vault import aTwo, folder, items, upload  # noqa: F401

BIG = 10 ** 30


def routes():
    return [(m, r.path) for r in app.routes if getattr(r, "methods", None) and r.path.startswith("/api/")
            for m in r.methods if m not in ("HEAD", "OPTIONS")]


def test_every_route_needs_sign_in(fnClient):
    aOpen = re.compile(r"^/api/(auth/(status|register|register/verify|login|unlock|lock|forgot|forgot/verify|forgot/reset)|open/.*|health.*|cron/.*|docs.*|openapi.json)$")
    c, aBad = fnClient(), []
    for sMethod, sPath in routes():
        if aOpen.match(sPath):
            continue
        r = c.request(sMethod, re.sub(r"\{[^}]+\}", "1", sPath), json={} if sMethod != "GET" else None)
        if r.status_code not in (401, 422) or (r.status_code == 422 and r.json()["Data"]["Code"] != "INVALID_REQUEST"):
            aBad.append((sMethod, sPath, r.status_code))
    assert not aBad


def test_changes_need_the_client_header(fnClient, aTwo):  # noqa: F811
    a, _ = aTwo
    for sMethod, sPath in routes():
        if sMethod != "GET":
            r = a.request(sMethod, re.sub(r"\{[^}]+\}", "1", sPath), json={}, headers={"X-MYV-Client": ""})
            assert r.status_code == 403, (sMethod, sPath, r.status_code)
    r = a.options("/api/vault/trash", headers={"Origin": "https://jahat.example", "Access-Control-Request-Method": "POST",
                                               "Access-Control-Request-Headers": "x-myv-client"})
    assert "access-control-allow-origin" not in r.headers


def test_forged_sessions(fnClient, aTwo):  # noqa: F811
    a, _ = aTwo
    s = a.cookies.get("MYV_SESSION")
    v = jwt.decode(s, options={"verify_signature": False})
    b64 = lambda x: base64.urlsafe_b64encode(json.dumps(x).encode()).decode().rstrip("=")  # noqa: E731
    aFake = [b64({"alg": "none", "typ": "JWT"}) + "." + b64(v) + ".", jwt.encode(v, "salah" * 10, algorithm="HS256"),
             jwt.encode({**v, "sub": "2"}, "x" * 40, algorithm="HS256"),  # akun lain dengan perangkat ini, walau kuncinya bocor
             s[:-3] + "AAA", "a.b.c", "x" * 5000]
    for sFake in aFake:
        c = fnClient()
        c.cookies.set("MYV_SESSION", sFake)
        assert c.get("/api/vault/items").status_code == 401, sFake[:40]


@pytest.mark.parametrize("vId", [0, -1, 999999, 2 ** 63, BIG, "abc", "1%27", "%7B%22$gt%22:0%7D"])
def test_strange_ids_never_crash(aTwo, vId):  # noqa: F811
    a, _ = aTwo
    aBad = []
    for sMethod, sPath in routes():
        if "{" in sPath and "/cron/" not in sPath:
            r = a.request(sMethod, re.sub(r"\{[^}]+\}", str(vId), sPath), json={} if sMethod != "GET" else None)
            if r.status_code >= 500 or r.status_code == 200:
                aBad.append((sMethod, sPath, r.status_code))
    for sPath, vBody in (("/vault/trash", {"kind": "FILE", "id": vId}), ("/vault/move", {"kind": "FILE", "id": vId, "folderId": vId}),
                         ("/vault/files", {"name": "a.pdf", "size": 5, "folderId": vId}), ("/vault/files", {"name": "a.pdf", "size": 5, "warrantyId": vId}),
                         ("/shares/preview", {"items": [{"kind": "FILE", "id": vId}]}), ("/vault/folders", {"name": "x", "parentId": vId}),
                         ("/notices/read", {"ids": [vId], "read": True})):
        r = post(a, sPath, **vBody)
        if r.status_code >= 500 or (r.status_code == 200 and vId not in (0,)):
            aBad.append((sPath, r.status_code))
    r = a.get("/api/vault/items", params={"folder": vId})
    if r.status_code >= 500:
        aBad.append(("items", r.status_code))
    assert not aBad


@pytest.mark.parametrize("sText", ["\u0000", "a\u0000b", "\ud800", "\u202egnp.exe", "'; DROP TABLE--", "<img src=x onerror=alert(1)>", "{{7*7}}", "$where", "../../etc/passwd", "A" * 5000])
def test_strange_text_never_crashes(aTwo, sText):  # noqa: F811
    a, _ = aTwo
    sRaw = json.dumps(sText)
    aBad = []
    for sPath, sBody in (("/vault/folders", f'{{"name": {sRaw}}}'), ("/vault/files", f'{{"name": {sRaw[:-1]}.pdf", "size": 5}}'),
                         ("/warranties", f'{{"name": {sRaw}, "covers": [{{"end": "2030-01", "label": {sRaw}}}], "note": {sRaw}, "store": {sRaw}}}'),
                         ("/auth/login", f'{{"identity": {sRaw}, "password": {sRaw}}}'), ("/auth/forgot", f'{{"email": {sRaw}}}'),
                         ("/open/" + "x" * 43 + "/ask", f'{{"email": {sRaw}}}')):
        r = a.post("/api" + sPath, content=sBody.encode(), headers={"Content-Type": "application/json"})
        if r.status_code >= 500:
            aBad.append((sPath, r.status_code))
    for sPath in ("/api/vault/search", "/api/vault/activity"):
        r = a.get(sPath, params={"q": sText.encode("utf-8", "replace").decode()})
        if r.status_code >= 500:
            aBad.append((sPath, r.status_code))
    assert not aBad


def test_injection_as_objects(aTwo):  # noqa: F811
    a, _ = aTwo
    for sPath, vBody in (("/auth/login", {"identity": {"$gt": ""}, "password": {"$gt": ""}}), ("/auth/forgot", {"email": {"$ne": None}}),
                         ("/vault/trash", {"kind": "FILE", "id": {"$gt": 0}}), ("/auth/forgot/reset", {"ticket": {"$ne": ""}, "password": sPW})):
        assert post(a, sPath, **vBody).status_code == 422
    # isian tambahan tidak boleh ikut tersimpan
    v = post(a, "/warranties", name="X", covers=[{"end": "2030-01"}], IUSERID=2, VSTATUS="TRASH", ASENT=["x"]).json()["Data"]
    assert v["Mine"] is True


def test_account_names_cannot_be_probed(aTwo, fnClient, vDb):  # noqa: F811
    c = fnClient()
    ask = lambda s: [post(c, "/auth/forgot", email=s) for _ in range(2)]  # noqa: E731
    aReal, aNone = ask("anti@example.com"), ask("tidakada@example.com")
    assert [(r.status_code, r.json()["Data"].get("Code")) for r in aReal] == [(r.status_code, r.json()["Data"].get("Code")) for r in aNone]
    tries = lambda s: [post(c, "/auth/login", identity=s, password="Salah-123").status_code for _ in range(7)]  # noqa: E731
    aSeen = tries("asep")
    assert aSeen == tries("hantu") == [401] * 4 + [423] * 3
    assert "hantu" not in str(list(vDb["MYVVAVLT_TXNGUARDS"].find({})))


def test_failed_mail_does_not_reveal_accounts(aTwo, fnClient, monkeypatch):  # noqa: F811
    from core.errors import AppError
    from services.auth import otp_service

    def down(*_):
        raise AppError(503, "MAIL_FAILED")
    monkeypatch.setattr(otp_service, "send_mail", down)
    c = fnClient()
    assert post(c, "/auth/forgot", email="anti@example.com").status_code == post(c, "/auth/forgot", email="tidakada@example.com").status_code


def test_reset_flood_does_not_block_other_codes(aTwo, fnClient, vDb):  # noqa: F811
    from core.timeutil import now_utc
    from datetime import timedelta
    a, _ = aTwo
    for _ in range(10):
        post(fnClient(), "/auth/forgot", email="anti@example.com")
        vDb["MYVVAVLT_TXNOTPS"].update_many({}, {"$set": {"DCREATED": now_utc() - timedelta(minutes=5)}})
    assert post(a, "/backups/code").status_code == 200


def test_parallel_uploads_and_limit(aTwo, vDb):  # noqa: F811
    a, _ = aTwo
    v = post(a, "/warranties", name="X", covers=[{"end": "2030-01"}]).json()["Data"]
    aCodes = []
    aT = [threading.Thread(target=lambda: aCodes.append(post(a, "/vault/files", name="a.pdf", size=5, warrantyId=v["Id"]).status_code)) for _ in range(40)]
    [t.start() for t in aT]
    [t.join() for t in aT]
    assert 30 <= aCodes.count(200) < 40 and 500 not in aCodes
    vCol = vDb["MYVVAVLT_MSTFILES"]
    for i in sorted(vCol.distinct("IFILEID"), reverse=True):  # yang sempat lolos tetap ditolak saat selesai
        post(a, f"/vault/files/{i}/complete")
    assert vCol.count_documents({}) == 30


def test_upload_cannot_be_completed_by_others_or_with_wrong_size(aTwo):  # noqa: F811
    from tests.test_vault import put
    a, b = aTwo
    v = post(a, "/vault/files", name="a.pdf", size=5, space="shared").json()["Data"]
    put(v["Url"], b"x" * 999)
    assert post(b, f"/vault/files/{v['Id']}/complete").status_code == 404 and post(a, f"/vault/files/{v['Id']}/complete").status_code == 422
    assert post(b, f"/vault/files/{v['Id']}/abort").status_code == 200 and a.get(f"/api/vault/files/{v['Id']}").status_code == 404


def test_share_link_gives_only_its_files(aTwo, fnClient):  # noqa: F811
    a, _ = aTwo
    f1, f2 = upload(a, "cv.pdf"), upload(a, "ktp.jpg")
    s = post(a, "/shares", type="OTHER", name="A", company="", days=7, items=[{"kind": "FILE", "id": f["Id"]} for f in (f1, f2)], hidden=[f2["Id"]]).json()["Data"]
    c = fnClient()
    r = c.get(f"/api/open/{s['Token']}")
    assert [f["Name"] for f in r.json()["Data"]["Files"]] == ["cv.pdf"] and "ktp" not in r.text
    v2 = next(f for f in a.get(f"/api/shares/{s['Id']}").json()["Data"]["Files"] if f["Name"] == "ktp.jpg")
    aLinks = [x for x in (v2.get("Link"), v2.get("Code"), f1["Link"], f2["Link"], str(v2["Id"])) if x]
    assert all(c.get(f"/api/open/{s['Token']}/{x}").status_code == 404 for x in aLinks)
    assert c.get(f"/api/vault/links/{f1['Link']}").status_code == 401
    post(a, f"/shares/{s['Id']}/end")
    sCode = r.json()["Data"]["Files"][0]["Code"]
    assert c.get(f"/api/open/{s['Token']}/{sCode}").status_code == 410 and post(c, f"/open/{s['Token']}/downloaded", code=sCode).status_code == 410
