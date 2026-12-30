"""Sidik jari diuji dengan alat tiruan yang benar-benar menandatangani, termasuk percobaan memalsukannya."""
import base64
import hashlib
import json
import struct
from datetime import timedelta

import cbor2
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec

from core.settings import get_settings
from core.timeutil import now_utc
from tests.test_auth import post, sD, sPW, signup

sPIN = "739251"


def b64(b):
    return base64.urlsafe_b64encode(b).decode().rstrip("=")


class Sensor:
    def __init__(self):
        self.vKey, self.bId, self.nSign = ec.generate_private_key(ec.SECP256R1()), b"kunci-uji-0001", 0

    def _data(self, sOrigin, nFlags, bMore=b""):
        self.nSign += 1
        return hashlib.sha256(sOrigin.split("//")[1].split(":")[0].encode()).digest() + bytes([nFlags]) + struct.pack(">I", self.nSign) + bMore

    def _client(self, sType, sChal, sOrigin):
        return json.dumps({"type": sType, "challenge": sChal, "origin": sOrigin, "crossOrigin": False}).encode()

    def _pack(self, **v):
        return {"credential": {"id": b64(self.bId), "rawId": b64(self.bId), "type": "public-key", "clientExtensionResults": {},
                               "authenticatorAttachment": "platform", "response": {k: b64(b) for k, b in v.items()}}}

    def create(self, o, sOrigin, nFlags=0x45):
        n = self.vKey.public_key().public_numbers()
        bCose = cbor2.dumps({1: 2, 3: -7, -1: 1, -2: n.x.to_bytes(32, "big"), -3: n.y.to_bytes(32, "big")})
        bAuth = self._data(sOrigin, nFlags, b"\0" * 16 + struct.pack(">H", len(self.bId)) + self.bId + bCose)
        return self._pack(clientDataJSON=self._client("webauthn.create", o["challenge"], sOrigin),
                          attestationObject=cbor2.dumps({"fmt": "none", "attStmt": {}, "authData": bAuth}))

    def get(self, o, sOrigin, nFlags=0x05):
        bAuth, bClient = self._data(sOrigin, nFlags), self._client("webauthn.get", o["challenge"], sOrigin)
        bSign = self.vKey.sign(bAuth + hashlib.sha256(bClient).digest(), ec.ECDSA(hashes.SHA256()))
        return self._pack(clientDataJSON=bClient, authenticatorData=bAuth, signature=bSign)


def ask(c, sPath, sOrigin, **b):
    return c.post(f"/api/auth/passkey{sPath}", json=b, headers={"Origin": sOrigin})


def ready(c, aMails):
    """Akun, perangkat tepercaya, sidik jari aktif."""
    sO, v = get_settings().FRONTEND_ORIGIN, Sensor()
    signup(c, aMails)
    assert ask(c, "/register-options", sO, pin=sPIN).json()["Data"]["Code"] == "PIN_NOT_HERE"  # belum tepercaya
    assert post(c, "/auth/trust", pin=sPIN, password=sPW).status_code == 200
    r = ask(c, "/register-options", sO, pin=sPIN)
    assert r.status_code == 200, r.text
    assert post(c, "/auth/passkey/register", **v.create(r.json()["Data"], sO)).status_code == 200
    return sO, v


def test_turn_on_and_unlock(fnClient, aMails, vDb):
    c = fnClient()
    sO, v = ready(c, aMails)
    assert c.get("/api/account/devices").json()["Data"][0]["Passkey"] is True
    post(c, "/auth/lock")
    assert c.get("/api/auth/status").json()["Data"] == {"State": "LOCKED", "DisplayName": "Anti", "Passkey": True}
    assert c.get("/api/vault/items").status_code == 401
    vOpen = v.get(ask(c, "/unlock-options", sO).json()["Data"], sO)
    r = post(c, "/auth/passkey/unlock", **vOpen)
    assert r.status_code == 200 and r.json()["Data"]["State"] == "ACTIVE" and c.get("/api/vault/items").status_code == 200
    # jawaban yang sama tidak bisa dipakai lagi
    post(c, "/auth/lock")
    assert post(c, "/auth/passkey/unlock", **vOpen).json()["Data"]["Code"] == "BIO_EXPIRED"
    # PIN tetap bisa
    assert post(c, "/auth/unlock", pin=sPIN).status_code == 200
    # dimatikan
    assert post(c, "/auth/passkey/remove").status_code == 200
    post(c, "/auth/lock")
    assert c.get("/api/auth/status").json()["Data"]["Passkey"] is False
    assert ask(c, "/unlock-options", sO).json()["Data"]["Code"] == "BIO_OFF"


def test_forgeries(fnClient, aMails, vDb):
    c = fnClient()
    sO, v = ready(c, aMails)
    post(c, "/auth/lock")

    def attempt(fnMake, sWant="BIO_FAILED"):
        o = ask(c, "/unlock-options", sO).json()["Data"]
        r = post(c, "/auth/passkey/unlock", **fnMake(o))
        assert r.status_code == 400 and r.json()["Data"]["Code"] == sWant, r.text
        assert c.get("/api/auth/status").json()["Data"]["State"] == "LOCKED"

    attempt(lambda o: Sensor().get(o, sO))                       # sensor lain, nomor kunci ditiru
    attempt(lambda o: v.get(o, "https://simpanaa-palsu.com"))    # situs tiruan
    attempt(lambda o: v.get(o, sO, 0x01))                        # disentuh saja, tanpa verifikasi sidik jari
    attempt(lambda o: v.get({"challenge": b64(b"x" * 32)}, sO))  # tantangan karangan
    attempt(lambda o: {"credential": {"id": b64(v.bId)}})
    attempt(lambda o: {"credential": {}})

    def late(o):
        vDb[sD].update_many({}, {"$set": {"DPKCHAL": now_utc() - timedelta(minutes=6)}})
        return v.get(o, sO)
    attempt(late, "BIO_EXPIRED")
    # alamat asing tidak mendapat tantangan; tanpa cookie perangkat tidak dikenal
    assert ask(c, "/unlock-options", "https://simpanaa-palsu.com").status_code == 403
    assert ask(fnClient(), "/unlock-options", sO).status_code == 423
    assert post(fnClient(), "/auth/passkey/remove").status_code == 401


def test_dies_with_the_device(fnClient, aMails, vDb):
    c = fnClient()
    sO, v = ready(c, aMails)
    # PIN salah saat mengaktifkan ikut dihitung; 5 kali = perangkat dilupakan beserta sidik jarinya
    for _ in range(4):
        assert ask(c, "/register-options", sO, pin="111222").json()["Data"]["Code"] == "PIN_WRONG"
    assert ask(c, "/register-options", sO, pin="111222").status_code == 423
    assert ask(c, "/unlock-options", sO).status_code == 423
    # keluar lalu masuk lagi: harus diaktifkan ulang
    assert post(c, "/auth/login", identity="anti", password=sPW).status_code == 200
    assert not any(x["Passkey"] for x in c.get("/api/account/devices").json()["Data"])
    assert vDb["MYVVAVLT_LOGAUDITS"].count_documents({"VACTION": "BIO_ON"}) == 1
