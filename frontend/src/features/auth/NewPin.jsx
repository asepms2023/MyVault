// PIN baru: ketik dua kali. onDone(sPin) dipanggil bila keduanya sama.
import { useEffect, useRef, useState } from 'react'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { CodeInput, Notice } from '../../shared/ui.jsx'

const nPAUSE_MS = 180 // titik keenam sempat terlihat sebelum pindah ke "Ulangi PIN"

export default function NewPin({ onDone, bBusy, sError, children }) {
  const { t } = usePrefs()
  const [sFirst, setFirst] = useState('')
  const [sPin, setPin] = useState('')
  const [bDiffer, setDiffer] = useState(false)
  const iTimer = useRef(0)
  useEffect(() => () => clearTimeout(iTimer.current), [])

  // Ditolak server (mis. PIN berurutan atau password salah): mulai dari awal
  useEffect(() => {
    if (!sError) return
    setPin('')
    setFirst('')
  }, [sError])

  function full(pPin) {
    if (sFirst && pPin === sFirst) {
      onDone(pPin) // titik-titik tetap tampil sampai server menjawab
      return
    }
    iTimer.current = setTimeout(() => {
      setPin('')
      setDiffer(Boolean(sFirst))
      setFirst(sFirst ? '' : pPin)
    }, nPAUSE_MS)
  }

  return (
    <div className="space-y-5">
      {children}
      <CodeInput bSecret sLabel={t(sFirst ? 'pinRepeat' : 'newPin')} sValue={sPin} onChange={setPin} onFull={full} bBusy={bBusy} bAutoFocus={!children} />
      <p className="text-sm text-muted">{t('pinCreateHint')}</p>
      <Notice>{bDiffer && !sFirst && !sPin ? t('pinDiffer') : sError}</Notice>
    </div>
  )
}
