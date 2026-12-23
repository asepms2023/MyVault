// Unduh semua file dalam satu ZIP. Dibuka enkripsinya dan digabung di browser penerima.
import { apiFetch, apiPost } from '../../shared/api.service.js'
import { saveBlob } from '../vault/saveBlob.js'
import { fetchDecrypted } from '../vault/vaultCrypto.js'

// Memberi tahu pengirim. pCode kosong = semua file
export const tellDownload = (pToken, pCode = '') => apiPost(`/open/${encodeURIComponent(pToken)}/downloaded`, { code: pCode }).catch(() => {})

export async function downloadAll(pToken, pFiles, pTitle, onStep) {
  const { zipSync } = await import('fflate')
  const vParts = {}
  for (const [i, v] of pFiles.entries()) {
    onStep(i + 1)
    const vFile = await apiFetch(`/open/${encodeURIComponent(pToken)}/${encodeURIComponent(v.Code)}`)
    const vBlob = await fetchDecrypted(vFile.Url, vFile.Key, vFile.Mime)
    vParts[v.Path ? `${v.Path}/${v.Name}` : v.Name] = new Uint8Array(await vBlob.arrayBuffer())
  }
  // level 0: PDF dan foto sudah padat, dikompres lagi hanya memperlambat
  saveBlob(new Blob([zipSync(vParts, { level: 0 })], { type: 'application/zip' }), `${pTitle.replace(/[\\/:*?"<>|]/g, ' ')}.zip`)
  tellDownload(pToken)
}
