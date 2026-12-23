# =========================
# BACKBLAZE B2 lewat API S3
# Alamat bertanda tangan (presigned) dibuat di sini tanpa menghubungi B2. Berlaku singkat, untuk satu objek saja.
# =========================
import hashlib
import hmac
import logging
import re
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from urllib.parse import quote

from core.errors import AppError
from core.settings import get_settings
from core.timeutil import now_utc

vLog = logging.getLogger("myvvavlt")
nPUT_SECONDS = 900
nGET_SECONDS = 300


def _hmac(pKey: bytes, pText: str) -> bytes:
    return hmac.new(pKey, pText.encode(), hashlib.sha256).digest()


def presign(pMethod: str, pObjKey: str, pSeconds: int, pMore: dict | None = None) -> str:
    """pObjKey kosong = alamat bucket itu sendiri (dipakai untuk melihat daftar isi)."""
    vCfg = get_settings()
    if not (vCfg.B2_ENDPOINT and vCfg.B2_BUCKET and vCfg.B2_KEY_ID and vCfg.B2_APP_KEY):
        raise AppError(503, "STORAGE_UNSET")
    sScheme, _, sHost = vCfg.B2_ENDPOINT.rpartition("://")
    sHost = sHost.strip("/")
    vRegion = re.match(r"s3\.([\w-]+)\.", sHost)
    sRegion = vRegion.group(1) if vRegion else "us-east-1"
    dNow = now_utc()
    sStamp, sDay = dNow.strftime("%Y%m%dT%H%M%SZ"), dNow.strftime("%Y%m%d")
    sScope = f"{sDay}/{sRegion}/s3/aws4_request"
    sPath = f"/{vCfg.B2_BUCKET}/{quote(pObjKey, safe='/')}" if pObjKey else f"/{vCfg.B2_BUCKET}"
    vQuery = {
        **(pMore or {}),
        "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
        "X-Amz-Credential": f"{vCfg.B2_KEY_ID}/{sScope}",
        "X-Amz-Date": sStamp,
        "X-Amz-Expires": str(pSeconds),
        "X-Amz-SignedHeaders": "host",
    }
    sQuery = "&".join(f"{k}={quote(v, safe='')}" for k, v in sorted(vQuery.items()))
    sRequest = f"{pMethod}\n{sPath}\n{sQuery}\nhost:{sHost}\n\nhost\nUNSIGNED-PAYLOAD"
    sToSign = f"AWS4-HMAC-SHA256\n{sStamp}\n{sScope}\n{hashlib.sha256(sRequest.encode()).hexdigest()}"
    bKey = f"AWS4{vCfg.B2_APP_KEY}".encode()
    for sPart in (sDay, sRegion, "s3", "aws4_request"):
        bKey = _hmac(bKey, sPart)
    sSign = hmac.new(bKey, sToSign.encode(), hashlib.sha256).hexdigest()
    return f"{sScheme or 'https'}://{sHost}{sPath}?{sQuery}&X-Amz-Signature={sSign}"


def put_url(pObjKey: str) -> str:
    return presign("PUT", pObjKey, nPUT_SECONDS)


def get_url(pObjKey: str) -> str:
    return presign("GET", pObjKey, nGET_SECONDS)


def _call(pMethod: str, pObjKey: str):
    return urllib.request.urlopen(urllib.request.Request(presign(pMethod, pObjKey, 60), method=pMethod), timeout=15)


# =========================
# DIKIRIM & DIBACA OLEH SERVER (hanya untuk cadangan database; file pengguna selalu langsung dari browser)
# =========================
def _server(pMethod: str, pObjKey: str, pBody: bytes | None = None, pMore: dict | None = None) -> bytes:
    vReq = urllib.request.Request(presign(pMethod, pObjKey, 120, pMore), data=pBody, method=pMethod,
                                  headers={"Content-Type": "application/octet-stream"} if pBody is not None else {})
    try:
        with urllib.request.urlopen(vReq, timeout=60) as vResp:
            return vResp.read()
    except urllib.error.HTTPError as vError:
        if vError.code == 404:
            raise AppError(404, "NOT_FOUND") from vError
        vLog.error(f"B2 | {pMethod} | {vError.code} | {vError.read()[:200]!r}")
        raise AppError(503, "STORAGE_DOWN") from vError
    except OSError as vError:
        vLog.error(f"B2 | {pMethod} | {vError!r}")
        raise AppError(503, "STORAGE_DOWN") from vError


def put_object(pObjKey: str, pBody: bytes) -> None:
    _server("PUT", pObjKey, pBody)


def get_object(pObjKey: str) -> bytes:
    return _server("GET", pObjKey)


def list_objects(pPrefix: str) -> dict[str, int]:
    """Semua objek dengan awalan ini: {nama: ukuran}."""
    vOut, vMore = {}, {"list-type": "2", "prefix": pPrefix}
    while True:
        vRoot = ET.fromstring(_server("GET", "", None, vMore))
        sNs = vRoot.tag.partition("}")[0] + "}" if vRoot.tag.startswith("{") else ""
        for v in vRoot.iter(f"{sNs}Contents"):
            vOut[v.findtext(f"{sNs}Key")] = int(v.findtext(f"{sNs}Size"))
        sNext = vRoot.findtext(f"{sNs}NextContinuationToken")
        if not sNext:
            return vOut
        vMore = {**vMore, "continuation-token": sNext}


def object_size(pObjKey: str) -> int | None:
    """Ukuran objek di B2, atau None bila belum ada."""
    try:
        with _call("HEAD", pObjKey) as vResp:
            return int(vResp.headers["Content-Length"])
    except urllib.error.HTTPError as vError:
        if vError.code == 404:
            return None
        vLog.error(f"B2 | HEAD | {vError.code}")
        raise AppError(503, "STORAGE_DOWN") from vError
    except OSError as vError:
        vLog.error(f"B2 | HEAD | {vError!r}")
        raise AppError(503, "STORAGE_DOWN") from vError


def delete_object(pObjKey: str) -> bool:
    try:
        with _call("DELETE", pObjKey):
            return True
    except urllib.error.HTTPError as vError:
        if vError.code == 404:
            return True
        vLog.error(f"B2 | DELETE | {vError.code}")
    except OSError as vError:
        vLog.error(f"B2 | DELETE | {vError!r}")
    return False
