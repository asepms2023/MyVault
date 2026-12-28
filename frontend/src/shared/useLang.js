// =========================
// GANTI BAHASA
// - Sudah masuk: simpan ke akun dulu, lalu MUAT ULANG, supaya semua teks (termasuk dari server) pasti ikut berganti.
//   Folder, tab, filter, dan posisi gulir kembali seperti semula (sticky.js).
// - Belum masuk atau penerima link: langsung berganti di tempat, supaya isian tidak hilang.
// - Ditanya dulu bila ada unggahan berjalan atau form yang sedang diisi.
// =========================
import { useCallback } from 'react'
import { apiPut } from './api.service.js'
import { useAuth } from './AuthContext.jsx'
import { useConfirm } from './Confirm.jsx'
import { usePrefs } from './PrefsContext.jsx'
import { writeLocal } from './storage.js'

const vWork = { nUploads: 0, bLeaving: false }
export const setUploads = (n) => (vWork.nUploads = n)
export const isLeaving = () => vWork.bLeaving // sudah disetujui di dialog, jadi browser tidak perlu bertanya lagi

// Isian yang sudah diubah: isi saat pertama kali disentuh dibandingkan dengan isi sekarang. Setelah dikirim dianggap bersih.
const vStart = new Map()
const sFIELDS = ':is(main, .modal) form :is(input:not([type=search], [type=checkbox], [type=radio], [type=range]), textarea)'
document.addEventListener('focusin', ({ target: el }) => el.matches?.(sFIELDS) && !vStart.has(el) && vStart.set(el, el.value))
document.addEventListener('submit', (e) => vStart.forEach((_, el) => e.target.contains(el) && vStart.delete(el)), true)
function filled() {
  vStart.forEach((_, el) => el.isConnected || vStart.delete(el))
  return [...vStart].some(([el, s]) => el.value !== s)
}

export default function useLang() {
  const { t, sLang, sTheme, sAccent, applyPrefs } = usePrefs()
  const { vAuth, bAskTrust } = useAuth()
  const ask = useConfirm()
  return useCallback(async (pLang) => {
    if (pLang === sLang) return
    const vNew = { theme: sTheme, lang: pLang, accent: sAccent }
    const bInside = vAuth?.State === 'ACTIVE' && !bAskTrust && !window.location.pathname.startsWith('/s/')
    if (!bInside) {
      applyPrefs(vNew)
      if (vAuth?.State === 'ACTIVE') apiPut('/account/preferences', vNew).catch(() => {})
      return
    }
    if ((vWork.nUploads || filled()) && !(await ask({ sTitle: t('langAsk'), sBody: t(vWork.nUploads ? 'langUpload' : 'langForm'), sOk: t('langGo'), bDanger: true }))) return
    try {
      await apiPut('/account/preferences', vNew)
    } catch {
      /* gagal menyimpan ke akun: tetap berlaku di perangkat ini */
    }
    writeLocal('MYV_LANG', pLang)
    vWork.bLeaving = true
    window.location.reload()
  }, [t, sLang, sTheme, sAccent, applyPrefs, vAuth?.State, bAskTrust, ask])
}
