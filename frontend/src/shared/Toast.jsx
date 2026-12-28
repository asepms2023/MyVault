// =========================
// PEMBERITAHUAN PROSES di kanan atas: hijau berhasil (4 detik), merah gagal (10 detik + tombol tutup)
// toast.success(teks, { sLabel, onPick }): tombol tambahan, mis. "Batalkan" (tampil 8 detik)
// =========================
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import Icon from './Icon.jsx'
import { usePrefs } from './PrefsContext.jsx'
import IconButton from './IconButton.jsx'

const ToastContext = createContext(null)
const nMAX = 3
let iNext = 1

export function ToastProvider({ children }) {
  const { t } = usePrefs()
  const [aToasts, setToasts] = useState([])
  const remove = useCallback((pId) => setToasts((a) => a.filter((v) => v.iId !== pId)), [])
  const push = useCallback((sType, sText, vAct) => {
    const iId = iNext++
    setToasts((a) => [...a.filter((v) => v.sText !== sText), { iId, sType, sText, vAct }].slice(-nMAX))
    setTimeout(() => remove(iId), sType === 'error' ? 10_000 : vAct ? 8000 : 4000)
  }, [remove])
  const clear = useCallback(() => setToasts([]), []) // mis. sesudah hapus permanen, tombol "Batalkan" yang lama tidak berlaku lagi
  const vApi = useMemo(() => ({ clear, success: (s, v) => push('ok', s, v), error: (s) => push('error', s) }), [push, clear])
  return (
    <ToastContext.Provider value={vApi}>
      {children}
      <div className="toasts">
        {aToasts.map((v) => (
          <div key={v.iId} role={v.sType === 'error' ? 'alert' : 'status'} className={`toast toast-${v.sType}`}>
            <Icon sName={v.sType === 'error' ? 'warning' : 'check'} />
            <p className="min-w-0 flex-1 wrap-anywhere">{v.sText}</p>
            {v.vAct && <button type="button" className="toast-act" onClick={() => (remove(v.iId), v.vAct.onPick())}>{v.vAct.sLabel}</button>}
            {v.sType === 'error' && <IconButton sIcon="close" sLabel={t('close')} onClick={() => remove(v.iId)} />}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

// eslint-disable-next-line react/only-export-components
export const useToast = () => useContext(ToastContext)

// Error dari useAction di halaman daftar ditampilkan sebagai pemberitahuan merah
// eslint-disable-next-line react/only-export-components
export function useErrorToast(pError) {
  const toast = useToast()
  useEffect(() => {
    if (pError) toast.error(pError)
  }, [pError, toast])
}
