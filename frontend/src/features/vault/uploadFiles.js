// =========================
// MEMBACA FILE YANG DIPILIH / DISERET, DAN MENGIRIM SATU FILE
// =========================
import { apiPost } from '../../shared/api.service.js'
import { encryptBytes } from './vaultCrypto.js'

export const nMAX_BYTES = 25 * 1024 * 1024
export const aEXTS = ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'log', 'csv']
export const sACCEPT = aEXTS.map((s) => `.${s}`).join(',')
const nTHUMB_PX = 480 // cukup tajam untuk tampilan kotak di layar HP

// Alasan file ditolak (kunci teks), atau '' bila boleh
export function rejectReason(pFile) {
  const sExt = pFile.name.includes('.') ? pFile.name.split('.').pop().toLowerCase() : ''
  if (!aEXTS.includes(sExt)) return 'badType'
  if (!pFile.size) return 'badEmpty'
  return pFile.size > nMAX_BYTES ? 'badSize' : ''
}

// =========================
// SERET: file dan folder (beserta subfolder). Hasil: { file, aPath } atau { aPath } untuk folder kosong
// =========================
async function readEntry(pEntry, pPath, pOut) {
  if (pEntry.isFile) {
    const vFile = await new Promise((ok, no) => pEntry.file(ok, no))
    if (!vFile.name.startsWith('.')) pOut.push({ file: vFile, aPath: pPath }) // .DS_Store dan sejenisnya dilewati
    return
  }
  const aPath = [...pPath, pEntry.name]
  pOut.push({ aPath })
  const vReader = pEntry.createReader()
  for (;;) {
    // readEntries hanya memberi sebagian (maks. 100) setiap kali dipanggil
    const aPart = await new Promise((ok, no) => vReader.readEntries(ok, no))
    if (!aPart.length) return
    for (const vChild of aPart) await readEntry(vChild, aPath, pOut)
  }
}

export async function readDrop(pTransfer) {
  // Harus diambil sebelum await pertama: browser mengosongkan daftar ini setelah event selesai
  const aEntries = [...pTransfer.items].map((v) => v.webkitGetAsEntry?.()).filter(Boolean)
  if (!aEntries.length) return [...pTransfer.files].map((file) => ({ file, aPath: [] }))
  const aOut = []
  for (const vEntry of aEntries) await readEntry(vEntry, [], aOut)
  return aOut
}

export const readInput = (pFiles) =>
  [...pFiles].filter((f) => !f.name.startsWith('.')).map((file) => ({ file, aPath: file.webkitRelativePath ? file.webkitRelativePath.split('/').slice(0, -1) : [] }))

// =========================
// GAMBAR KECIL untuk daftar. Gagal (mis. HEIC di Chrome) -> tanpa gambar kecil
// =========================
async function makeThumb(pFile) {
  if (!/\.(jpe?g|png|webp|hei[cf])$/i.test(pFile.name)) return null
  const sUrl = URL.createObjectURL(pFile)
  try {
    const vImg = new Image()
    vImg.src = sUrl
    await new Promise((ok, no) => {
      vImg.onload = ok
      vImg.onerror = no
    })
    const nScale = Math.min(1, nTHUMB_PX / Math.max(vImg.naturalWidth, vImg.naturalHeight))
    const vCanvas = document.createElement('canvas')
    vCanvas.width = Math.max(1, Math.round(vImg.naturalWidth * nScale))
    vCanvas.height = Math.max(1, Math.round(vImg.naturalHeight * nScale))
    const vCtx = vCanvas.getContext('2d')
    vCtx.fillStyle = '#fff'
    vCtx.fillRect(0, 0, vCanvas.width, vCanvas.height)
    vCtx.drawImage(vImg, 0, 0, vCanvas.width, vCanvas.height)
    return await new Promise((ok) => vCanvas.toBlob(ok, 'image/jpeg', 0.75))
  } catch {
    return null
  } finally {
    URL.revokeObjectURL(sUrl)
  }
}

export function sendBlob(pUrl, pBlob, pSignal, pOnProgress) {
  return new Promise((ok, no) => {
    const vXhr = new XMLHttpRequest()
    vXhr.open('PUT', pUrl)
    vXhr.upload.onprogress = (e) => pOnProgress?.(e.loaded / e.total)
    vXhr.onload = () => (vXhr.status < 300 ? ok() : no(new Error('uploadNet')))
    vXhr.onerror = () => no(new Error('uploadNet'))
    vXhr.onabort = () => no(new Error('aborted'))
    pSignal.addEventListener('abort', () => vXhr.abort())
    vXhr.send(pBlob)
  })
}

export async function uploadOne(pFile, pTarget, pSignal, pOnProgress) {
  const bThumb = await makeThumb(pFile)
  const vInit = await apiPost('/vault/files', { name: pFile.name, size: pFile.size, folderId: pTarget.iFolder ?? null, space: pTarget.sSpace ?? 'mine', thumb: Boolean(bThumb), conflict: pTarget.sConflict ?? 'keep', warrantyId: pTarget.iWarranty ?? null, docType: pTarget.sDocType ?? 'OTHER' })
  try {
    if (pSignal.aborted) throw new Error('aborted')
    await sendBlob(vInit.Url, await encryptBytes(await pFile.arrayBuffer(), vInit.Key), pSignal, pOnProgress)
    // Gambar kecil gagal terkirim: file utama tetap disimpan
    if (bThumb) await sendBlob(vInit.ThumbUrl, await encryptBytes(await bThumb.arrayBuffer(), vInit.Key), pSignal).catch(() => {})
    return await apiPost(`/vault/files/${vInit.Id}/complete`)
  } catch (vErr) {
    apiPost(`/vault/files/${vInit.Id}/abort`).catch(() => {})
    throw vErr
  }
}
