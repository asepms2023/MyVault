// Buka kunci dengan sidik jari. Android dan laptop: jendelanya langsung muncul; iPhone: wajib menekan tombol (aturan Safari).
import { useCallback, useEffect, useRef, useState } from 'react'
import Icon from '../../shared/Icon.jsx'
import { bioCancelled, bioNeedsTap, bioUnlock, sBioIcon, sBioKind } from '../../shared/passkey.js'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Button } from '../../shared/ui.jsx'

export default function BioUnlock({ onDone, onFail, onPin }) {
  const { t } = usePrefs()
  const [bBusy, setBusy] = useState(false)
  const bWorking = useRef(false)
  const vCalls = useRef({})
  useEffect(() => {
    vCalls.current = { onDone, onFail }
  })
  const go = useCallback(async () => {
    if (bWorking.current) return
    bWorking.current = true
    setBusy(true)
    try {
      vCalls.current.onDone(await bioUnlock())
    } catch (vErr) {
      if (!bioCancelled(vErr)) vCalls.current.onFail(vErr)
    } finally {
      bWorking.current = false
      setBusy(false)
    }
  }, [])

  // Layar terkunci saat HP disimpan: jendela sidik jari baru dimunculkan ketika aplikasinya dilihat lagi
  useEffect(() => {
    if (bioNeedsTap) return undefined
    const show = () => document.visibilityState === 'visible' && go()
    const iTimer = setTimeout(show, 150)
    document.addEventListener('visibilitychange', show)
    return () => {
      clearTimeout(iTimer)
      document.removeEventListener('visibilitychange', show)
    }
  }, [go])

  return (
    <div className="grid gap-3">
      <Button bBusy={bBusy} onClick={go} className="h-14"><Icon sName={sBioIcon} className="h-6 w-6" /> {t(`bioOpen${sBioKind}`)}</Button>
      <Button sKind="plain" onClick={onPin}>{t('bioUsePin')}</Button>
    </div>
  )
}
