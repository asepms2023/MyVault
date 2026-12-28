# =========================
# PENGATURAN BUCKET B2: izin unggah dari browser (CORS), dan penghapusan versi lama
# Jalankan dari folder backend, sekali saja dan setiap kali alamat aplikasi berubah:
#   python -m scripts.setup_cors
#   python -m scripts.setup_cors https://alamat-lain.vercel.app      (menambah alamat)
# Sekaligus memasang aturan "simpan versi terakhir saja". Bawaan B2 menyimpan semua versi: file yang dihapus permanen
# sebenarnya hanya disembunyikan dan tetap memakan jatah. Dengan aturan ini B2 benar-benar menghapusnya dalam sekitar sehari.
# Pengaturan ini butuh izin writeBuckets. Bila kunci myvault-app tidak punya, skrip meminta Master Key.
# Master Key hanya dipakai saat itu juga dan TIDAK disimpan.
# =========================
import base64
import getpass
import json
import sys
import urllib.error
import urllib.request

from core.settings import get_settings


def _post(pUrl: str, pToken: str, pBody: dict | None) -> dict:
    vReq = urllib.request.Request(pUrl, headers={"Authorization": pToken},
                                  data=json.dumps(pBody).encode() if pBody is not None else None)
    with urllib.request.urlopen(vReq, timeout=20) as vResp:
        return json.load(vResp)


def _apply(pKeyId: str, pKey: str, pBucket: str, pOrigins: list[str]) -> list[str]:
    sBasic = base64.b64encode(f"{pKeyId}:{pKey}".encode()).decode()
    vAuth = _post("https://api.backblazeb2.com/b2api/v2/b2_authorize_account", f"Basic {sBasic}", None)
    sApi, sToken = vAuth["apiUrl"] + "/b2api/v2/", vAuth["authorizationToken"]
    aFound = _post(sApi + "b2_list_buckets", sToken, {"accountId": vAuth["accountId"], "bucketName": pBucket})["buckets"]
    if not aFound:
        raise SystemExit(f"  ! Bucket {pBucket} tidak ditemukan oleh kunci ini.")
    vOld = next((v for v in aFound[0].get("corsRules", []) if v["corsRuleName"] == "myvault-web"), {})
    aOrigins = list(dict.fromkeys([*pOrigins, *vOld.get("allowedOrigins", [])]))
    aRules = [v for v in aFound[0].get("lifecycleRules") or [] if v.get("fileNamePrefix")]  # aturan lain untuk folder tertentu dibiarkan
    _post(sApi + "b2_update_bucket", sToken, {
        "accountId": vAuth["accountId"], "bucketId": aFound[0]["bucketId"],
        "lifecycleRules": [*aRules, {"fileNamePrefix": "", "daysFromHidingToDeleting": 1, "daysFromUploadingToHiding": None}],
        "corsRules": [{
            "corsRuleName": "myvault-web", "allowedOrigins": aOrigins, "allowedHeaders": ["*"],
            "allowedOperations": ["s3_put", "s3_get", "s3_head"], "maxAgeSeconds": 3600,
        }],
    })
    return aOrigins


def main() -> int:
    vCfg = get_settings()
    if not (vCfg.B2_BUCKET and vCfg.B2_KEY_ID and vCfg.B2_APP_KEY):
        print("  ! Isi B2_KEY_ID dan B2_APP_KEY di .env dulu.")
        return 1
    aOrigins = [s.rstrip("/") for s in (vCfg.FRONTEND_ORIGIN, *filter(None, [vCfg.PUBLIC_BASE_URL]), "http://localhost:5190", *sys.argv[1:])]
    sKeyId, sKey = vCfg.B2_KEY_ID, vCfg.B2_APP_KEY
    for bMaster in (False, True):
        try:
            aDone = _apply(sKeyId, sKey, vCfg.B2_BUCKET, aOrigins)
            print("  OK Alamat yang diizinkan mengunggah:")
            for sItem in aDone:
                print(f"     {sItem}")
            print("  OK File yang dihapus permanen kini benar-benar dihapus B2 (dalam sekitar sehari), bukan hanya disembunyikan.")
            return 0
        except urllib.error.HTTPError as vError:
            sBody = vError.read().decode(errors="replace")[:200]
            if vError.code not in (401, 403) or bMaster:
                print(f"  ! B2 menolak ({vError.code}): {sBody}")
                return 1
        except OSError as vError:
            print(f"  ! B2 tidak bisa dihubungi: {vError}")
            return 1
        print("  Kunci myvault-app tidak punya izin mengubah pengaturan bucket (ini wajar).")
        print("  Buka B2 > Application Keys > Generate New Master Application Key, lalu isi di sini.")
        print("  Ketikan applicationKey tidak terlihat, dan tidak disimpan.\n")
        sKeyId = input("  Master keyID         : ").strip()
        sKey = getpass.getpass("  Master applicationKey: ").strip()
    return 1


if __name__ == "__main__":
    sys.exit(main())
