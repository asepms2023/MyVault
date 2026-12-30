from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

from core.timeutil import now_utc

sPW = "Kebun-Teh88"
sU, sD, sO = "MYVVAVLT_MSTUSERS", "MYVVAVLT_MSTDEVICES", "MYVVAVLT_TXNOTPS"


def otp(aMails):
    return aMails[-1]["Subject"].split(": ")[1]


def post(c, p, **b):
    return c.post(f"/api{p}", json=b)


def signup(c, aMails, sName="anti"):
    r = post(c, "/auth/register", username=sName, displayName=sName.title(), email=f"{sName}@example.com", password=sPW)
    assert r.status_code == 200, r.text
    r = post(c, "/auth/register/verify", email=f"{sName}@example.com", otp=otp(aMails))
    assert r.status_code == 200, r.text
    return r.json()["Data"]


def cool(vDb):
    """Lewati jeda kirim ulang 60 detik."""
    vDb[sO].update_many({}, [{"$set": {"DCREATED": {"$subtract": ["$DCREATED", 61000]}}}])


def test_register_and_slots(fnClient, aMails, vDb):
    c = fnClient()
    assert c.get("/api/auth/status").json()["Data"] == {"State": "OUT", "RegistrationOpen": True}
    r = post(c, "/auth/register", username="x_y", displayName="X", email="orang@lain.com", password=sPW)
    assert r.status_code == 403 and r.json()["Data"]["Code"] == "REG_NOT_ALLOWED"
    assert signup(c, aMails)["Trusted"] is False
    signup(fnClient(), aMails, "asep")
    signup(fnClient(), aMails, "tamu")  # jumlah akun tidak dibatasi, asalkan emailnya diizinkan
    assert vDb[sU].count_documents({}) == 3
    assert fnClient().get("/api/auth/status").json()["Data"]["RegistrationOpen"] is False
    assert not any(sPW in str(v) for v in vDb[sU].find())


def test_password_policy(fnClient):
    c = fnClient()
    for sBad, sCode in (("1111aaaa@", "PW_WEAK"), ("abc-123", "PW_LENGTH"), ("abcdefgh1", "PW_SYMBOL"),
                        ("abcdefg@h", "PW_LETTER_NUMBER"), ("Kebun Teh-88", "PW_CHARS"), ("xx-anti-99", "PW_WEAK")):
        r = post(c, "/auth/register", username="anti", displayName="A", email="anti@example.com", password=sBad)
        assert sCode in r.json()["Data"]["Errors"], sBad


def test_login_identities_and_lock(fnClient, aMails, vDb):
    c = fnClient()
    signup(c, aMails)
    r = post(c, "/account/email2", email="kedua@example.com", password=sPW)
    assert r.status_code == 200, r.text
    assert post(fnClient(), "/auth/login", identity="kedua@example.com", password=sPW).status_code == 401
    assert post(c, "/account/email2/verify", email="kedua@example.com", otp=otp(aMails)).status_code == 200
    for s in ("anti", "ANTI@example.com", "kedua@example.com"):
        assert post(fnClient(), "/auth/login", identity=s, password=sPW).status_code == 200
    a, b = (post(fnClient(), "/auth/login", identity=s, password="salah") for s in ("anti", "takada"))
    assert a.status_code == b.status_code == 401 and a.json() == b.json()
    for _ in range(4):
        r = post(fnClient(), "/auth/login", identity="anti", password="salah")
    assert r.status_code == 423
    assert post(fnClient(), "/auth/login", identity="anti", password=sPW).status_code == 423
    vDb[sU].update_one({}, {"$set": {"DLOCKUNTIL": now_utc() - timedelta(seconds=1)}})
    assert post(fnClient(), "/auth/login", identity="anti", password=sPW).status_code == 200


def test_parallel_guessing_stays_within_limit(fnClient, aMails, vDb):
    signup(fnClient(), aMails)
    with ThreadPoolExecutor(12) as p:
        a = list(p.map(lambda _: post(fnClient(), "/auth/login", identity="anti", password="salah").status_code, range(12)))
    assert a.count(401) <= 4 and a.count(423) >= 8
    assert vDb[sU].find_one()["IFAILCNT"] == 5


def test_trust_pin_unlock_lockout(fnClient, aMails, vDb):
    c = fnClient()
    signup(c, aMails)
    for s in ("111111", "123456", "987654"):
        assert post(c, "/auth/trust", pin=s).json()["Data"]["Code"] == "PIN_WEAK"
    assert post(c, "/auth/trust", pin="274913").json()["Data"]["Trusted"] is True
    assert "iPhone" in aMails[-1]["Text"]
    post(c, "/auth/lock")
    assert c.get("/api/auth/status").json()["Data"] == {"State": "LOCKED", "DisplayName": "Anti", "Passkey": False}
    assert c.get("/api/account/devices").status_code == 401
    assert post(c, "/auth/unlock", pin="000001").json()["Data"]["AttemptsLeft"] == 4
    assert post(c, "/auth/unlock", pin="274913").status_code == 200
    assert c.get("/api/account/devices").json()["Data"][0]["Current"] is True
    # Perangkat lain tidak bisa memakai PIN tanpa password
    assert post(fnClient(), "/auth/unlock", pin="274913").json()["Data"]["Code"] == "DEVICE_UNKNOWN"
    # 5 kali salah: PIN yang benar pun ditolak sampai login password
    post(c, "/auth/lock")
    a = [post(c, "/auth/unlock", pin="000001").status_code for _ in range(5)]
    assert a == [400] * 4 + [423]
    assert post(c, "/auth/unlock", pin="274913").status_code == 423
    r = post(c, "/auth/login", identity="anti", password=sPW)
    assert r.json()["Data"]["Trusted"] is False and r.json()["Data"]["User"]["HasPin"]
    assert post(c, "/auth/trust", pin="274913").status_code == 200


def test_forgot_pin_needs_password(fnClient, aMails):
    c = fnClient()
    signup(c, aMails)
    post(c, "/auth/trust", pin="274913")
    d = fnClient()
    post(d, "/auth/login", identity="anti", password=sPW)
    assert post(d, "/auth/trust", pin="802461", newPin=True).json()["Data"]["Code"] == "PW_WRONG"
    assert post(d, "/auth/trust", pin="802461", newPin=True, password=sPW).status_code == 200
    post(c, "/auth/lock")
    assert post(c, "/auth/unlock", pin="802461").status_code == 200


def test_revoke_only_own_devices(fnClient, aMails, vDb):
    c, d, e = fnClient(), fnClient(pAgent="Mozilla/5.0 (Windows NT 10.0) Chrome/140"), fnClient()
    signup(c, aMails)
    post(c, "/auth/trust", pin="274913")
    signup(e, aMails, "asep")
    post(d, "/auth/login", identity="anti", password=sPW)
    aDev = d.get("/api/account/devices").json()["Data"]
    assert [x["Name"] for x in aDev] == ["Windows · Chrome", "iPhone · Safari"]
    iPhone = aDev[1]["DeviceId"]
    assert post(e, f"/account/devices/{iPhone}/revoke", password=sPW).status_code == 404
    assert post(d, f"/account/devices/{iPhone}/revoke", password="salah").status_code == 400
    assert post(d, f"/account/devices/{iPhone}/revoke", password=sPW).status_code == 200
    assert c.get("/api/account/devices").status_code == 401
    assert c.get("/api/auth/status").json()["Data"]["State"] == "OUT"
    assert e.get("/api/account/devices").status_code == 200


def test_reset_password(fnClient, aMails, vDb):
    c = fnClient()
    signup(c, aMails)
    post(c, "/auth/trust", pin="274913")
    cool(vDb)
    x = fnClient("EN")
    n = len(aMails)
    a, b = post(x, "/auth/forgot", email="anti@example.com"), post(x, "/auth/forgot", email="tidak@ada.com")
    assert a.json() == b.json() and len(aMails) == n + 1
    sOtp = otp(aMails)
    sWrong = "000000" if sOtp != "000000" else "000001"
    assert post(x, "/auth/forgot/verify", email="anti@example.com", otp=sWrong).status_code == 400
    sTicket = post(x, "/auth/forgot/verify", email="anti@example.com", otp=sOtp).json()["Data"]["Ticket"]
    assert post(x, "/auth/forgot/verify", email="anti@example.com", otp=sOtp).status_code == 400
    assert post(x, "/auth/forgot/reset", ticket=sTicket, password="lemah").status_code == 422
    assert post(x, "/auth/forgot/reset", ticket=sTicket, password="Gunung-Salak7").status_code == 200
    assert post(x, "/auth/forgot/reset", ticket=sTicket, password="Gunung-Salak8").status_code == 400
    assert c.get("/api/auth/status").json()["Data"]["State"] == "OUT"
    assert post(x, "/auth/login", identity="anti", password=sPW).json()["Message"].startswith("Incorrect")
    assert post(x, "/auth/login", identity="anti", password="Gunung-Salak7").status_code == 200


def test_otp_limits(fnClient, aMails, vDb):
    c = fnClient()
    signup(c, aMails)
    assert post(c, "/auth/forgot", email="anti@example.com").status_code == 200  # jatahnya terpisah dari kode pendaftaran
    assert post(c, "/auth/forgot", email="anti@example.com").status_code == 429
    cool(vDb)
    post(c, "/auth/forgot", email="anti@example.com")
    sOtp = otp(aMails)
    sWrong = "000000" if sOtp != "000000" else "000001"
    for _ in range(3):
        post(c, "/auth/forgot/verify", email="anti@example.com", otp=sWrong)
    assert post(c, "/auth/forgot/verify", email="anti@example.com", otp=sOtp).status_code == 400
    # Kode RESET tidak bisa dipakai untuk REGISTER
    cool(vDb)
    post(c, "/auth/forgot", email="anti@example.com")
    assert post(c, "/auth/register/verify", email="anti@example.com", otp=otp(aMails)).status_code == 400


def test_session_expiry_csrf_and_change_password(fnClient, aMails):
    from core.security import create_session_token  # noqa: F401
    import jwt
    c, d = fnClient(), fnClient()
    signup(c, aMails)
    post(d, "/auth/login", identity="anti", password=sPW)
    r = c.post("/api/auth/lock", json={}, headers={"X-MYV-Client": ""})
    assert r.status_code == 403
    v = jwt.decode(c.cookies["MYV_SESSION"], options={"verify_signature": False})
    assert v["exp"] - v["iat"] == 360
    c.cookies.set("MYV_SESSION", jwt.encode({**v, "exp": 1}, "x" * 40, algorithm="HS256"))
    assert c.get("/api/account/devices").status_code == 401
    assert post(d, "/account/password", currentPassword=sPW, newPassword="Pantai-Sawarna5").status_code == 200
    assert d.get("/api/account/devices").status_code == 200
    r = d.put("/api/account/preferences", json={"theme": "DARK", "lang": "EN", "accent": "#7c3aed"}).json()["Data"]
    assert (r["Theme"], r["Lang"], r["Accent"]) == ("DARK", "EN", "#7C3AED")
    r = d.put("/api/account/preferences", json={"theme": "DARK", "lang": "EN", "accent": "#FF4F00"}).json()["Data"]
    assert r["Accent"] == "#2563EB"  # terlalu terang untuk tulisan putih: kembali ke bawaan
    r = d.put("/api/account/preferences", json={"theme": "DARK", "lang": "EN", "accent": "red;}"})
    assert r.status_code == 422


def test_slow_mail_does_not_block_trust(fnClient, aMails, vDb, monkeypatch):
    """Email pemberitahuan & audit berjalan setelah jawaban dikirim."""
    from core import background, mailer
    aOrder = []
    monkeypatch.setattr(mailer, "send_mail", lambda *a: aOrder.append("mail"))
    fnRun = background.run_tasks
    monkeypatch.setattr("app.run_tasks", lambda a: (aOrder.append("mulai"), fnRun(a)))
    c = fnClient()
    signup(c, aMails)
    aOrder.clear()
    assert post(c, "/auth/trust", pin="274913").status_code == 200
    assert aOrder == ["mulai", "mail"]
    assert vDb["MYVVAVLT_LOGAUDITS"].count_documents({"VACTION": "DEVICE_TRUSTED"}) == 1


def test_logout_one_and_all(fnClient, aMails):
    c, d, e = fnClient(), fnClient(), fnClient()
    signup(c, aMails)
    signup(e, aMails, "asep")
    post(c, "/auth/trust", pin="274913")
    post(d, "/auth/login", identity="anti", password=sPW)
    assert post(d, "/auth/logout").status_code == 200
    assert d.get("/api/auth/status").json()["Data"]["State"] == "OUT"
    assert c.get("/api/account/devices").status_code == 200
    post(d, "/auth/login", identity="anti", password=sPW)
    assert post(d, "/auth/logout-all").status_code == 200
    assert c.get("/api/auth/status").json()["Data"]["State"] == "OUT"
    assert post(c, "/auth/unlock", pin="274913").status_code == 423
    assert e.get("/api/account/devices").status_code == 200


def test_mail_switches(fnClient, aMails, vDb):
    c = fnClient()
    signup(c, aMails)

    def again(x):
        n = len(aMails)
        post(x, "/auth/logout")
        assert post(x, "/auth/login", identity="anti", password=sPW).json()["Data"]["Trusted"] is False
        assert post(x, "/auth/trust", pin="274913").status_code == 200
        return len(aMails) - n
    n = len(aMails)
    assert post(c, "/auth/trust", pin="274913").status_code == 200 and len(aMails) == n + 1
    assert again(c) == 0  # browser yang sama: tidak ada email lagi
    assert again(fnClient()) == 1
    v = c.put("/api/account/mails", json={"mail": "DEVICE", "on": False}).json()["Data"]["Mails"]
    assert v["DEVICE"] is False and v["STORAGE"] is True
    assert again(fnClient()) == 0
    assert c.put("/api/account/mails", json={"mail": "OTP", "on": False}).status_code == 422
    assert c.put("/api/account/mails", json={"mail": "DEVICE", "on": True}).json()["Data"]["Mails"]["DEVICE"] is True
    # tanda palsu tidak meredam email, dan password baru membuat semua browser dianggap baru
    d = fnClient()
    d.cookies.set("MYV_KNOWN_1", "palsu")
    assert again(d) == 1
    assert post(c, "/account/password", currentPassword=sPW, newPassword="Baru-Sekali77").status_code == 200
    post(c, "/auth/logout")
    n = len(aMails)
    post(c, "/auth/login", identity="anti", password="Baru-Sekali77")
    post(c, "/auth/trust", pin="274913")
    assert len(aMails) == n + 1
