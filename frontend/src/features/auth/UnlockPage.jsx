// =========================
// KUNCI LAYAR: perangkat tepercaya cukup memasukkan PIN
// =========================
import { useState } from 'react'
import { apiPost } from '../../shared/api.service.js'
import { useAuth } from '../../shared/AuthContext.jsx'
import AuthLayout from '../../shared/AuthLayout.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { CodeInput, Notice, TextButton } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import LoginPage from './LoginPage.jsx'

export default function UnlockPage() {
  const { t } = usePrefs()
  const { vAuth, apply } = useAuth()
  const { bBusy, sError, run } = useAction()
  const [sPin, setPin] = useState('')
  const [sMode, setMode] = useState('pin') // pin | password | locked

  const unlock = (pPin) =>
    run(async () => apply(await apiPost('/auth/unlock', { pin: pPin })), (vErr) => {
      setPin('')
      if (vErr.nHttp === 423) setMode('locked')
    })

  if (sMode === 'password') return <LoginPage onBack={() => setMode('pin')} />
  return (
    <AuthLayout bArt sTitle={t('hello', { name: vAuth.DisplayName })}>
      {sMode === 'pin' && <CodeInput bSecret sLabel={t('pinLabel')} sValue={sPin} onChange={setPin} onFull={unlock} bBusy={bBusy} />}
      <Notice>{sError}</Notice>
      <TextButton onClick={() => setMode('password')}>{t('usePassword')}</TextButton>
    </AuthLayout>
  )
}
