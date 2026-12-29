// =========================
// MENGERJAKAN WATERMARK YANG DITUNGGU LINK
// Dijalankan setelah link dibuat, dan setiap aplikasi dibuka atau file diganti. Selama belum jadi, penerima belum melihat filenya.
// =========================
import { useEffect } from 'react'
import { apiFetch, apiPost } from '../../shared/api.service.js'
import { sendBlob } from '../vault/uploadFiles.js'
import { encryptBytes, fetchDecrypted } from '../vault/vaultCrypto.js'
import { stamp } from './stamp.js'

const sNEED = 'marks-needed'
const sDONE = 'marks-done'
export const vMarkErrors = new Map() // nomor file di link -> kunci teks kesalahan
let vLine = Promise.resolve() // satu per satu: PDF besar bisa menghabiskan memori HP

export const needMarks = () => window.dispatchEvent(new Event(sNEED))

async function makeOne({ ShareId, Id }, pSignal) {
  const sPath = `/shares/${ShareId}/files/${Id}/mark`
  const vSrc = await apiFetch(sPath)
  const { bFile, bThumb } = await stamp(await fetchDecrypted(vSrc.Url, vSrc.Key, vSrc.Mime), vSrc.Kind, vSrc.Text)
  if (pSignal.aborted) throw new Error('aborted')
  const vInit = await apiPost(sPath, { size: bFile.size, thumb: Boolean(bThumb), of: vSrc.Of, text: vSrc.Text })
  await sendBlob(vInit.Url, await encryptBytes(await bFile.arrayBuffer(), vInit.Key), pSignal)
  if (bThumb) await sendBlob(vInit.ThumbUrl, await encryptBytes(await bThumb.arrayBuffer(), vInit.Key), pSignal).catch(() => {})
  await apiPost(`${sPath}/${vInit.Id}/complete`)
}

async function work({ iShare = null, onStep, vSignal, bRetry }) {
  const aAll = (await apiFetch('/shares/marks')).filter((v) => !iShare || v.ShareId === iShare)
  const aTodo = aAll.filter((v) => bRetry || !vMarkErrors.has(v.Id)) // yang tidak bisa dibuka tidak dicoba terus-menerus
  for (const [i, v] of aTodo.entries()) {
    if (vSignal.aborted) return []
    onStep?.(i + 1, aTodo.length)
    try {
      await makeOne(v, vSignal)
      vMarkErrors.delete(v.Id)
    } catch (vErr) {
      if (vSignal.aborted) return []
      vMarkErrors.set(v.Id, vErr.message)
    }
    window.dispatchEvent(new Event(sDONE))
  }
  return aAll.filter((v) => vMarkErrors.has(v.Id)).map((v) => v.Name)
}

// Hasil: nama file yang gagal
export function runMarks(pOptions = {}) {
  const vJob = () => work({ vSignal: new AbortController().signal, ...pOptions })
  const vResult = vLine.then(vJob, vJob)
  vLine = vResult.catch(() => {})
  return vResult
}

export function useMarkRunner() {
  useEffect(() => {
    const vStop = new AbortController()
    const go = () => runMarks({ vSignal: vStop.signal }).catch(() => {})
    go()
    const aEvents = [sNEED, 'storage-changed'] // storage-changed: unggahan selesai, mungkin mengganti file yang dibagikan
    aEvents.forEach((s) => window.addEventListener(s, go))
    return () => {
      vStop.abort() // terkunci atau keluar
      aEvents.forEach((s) => window.removeEventListener(s, go))
    }
  }, [])
}

export function useMarksDone(pFn) {
  useEffect(() => {
    window.addEventListener(sDONE, pFn)
    return () => window.removeEventListener(sDONE, pFn)
  }, [pFn])
}

// Tulisan bawaan mengikuti tujuan link
export function markText({ Type: sType, Company: sCompany, Name: sName }, t, pDate) {
  const s = sCompany.trim()
  if (sType === 'JOB') return s ? t('markJob', { c: s, d: pDate }) : t('markJobAny', { d: pDate })
  return s ? t('markFor', { c: s, d: pDate }) : t('markBy', { name: sName.trim(), d: pDate })
}
