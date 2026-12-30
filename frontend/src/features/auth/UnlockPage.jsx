// =========================
// KUNCI LAYAR: perangkat tepercaya cukup memasukkan PIN atau sidik jari
// =========================
import { useEffect, useState } from 'react'
import { apiPost } from '../../shared/api.service.js'
import { useAuth } from '../../shared/AuthContext.jsx'
import AuthLayout from '../../shared/AuthLayout.jsx'
import { bioAvailable } from '../../shared/passkey.js'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { CodeInput, Notice, TextButton } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import BioUnlock from './BioUnlock.jsx'
import LoginPage from './LoginPage.jsx'

export default function UnlockPage() {
  const { t } = usePrefs()
  const { vAuth, apply } = useAuth()
  const { bBusy, sError, run } = useAction()
  const [sPin, setPin] = useState('')
  const [sMode, setMode] = useState(vAuth.Passkey ? 'check' : 'pin') // check | bio | pin | password | locked
  const [bBio, setBio] = useState(false)
  const [sBioError, setBioError] = useState('')

  useEffect(() => {
    if (vAuth.Passkey) bioAvailable().then((b) => (setBio(b), setMode((s) => (s === 'check' ? (b ? 'bio' : 'pin') : s))))
  }, [vAuth.Passkey])

  const unlock = (pPin) =>
    run(async () => apply(await apiPost('/auth/unlock', { pin: pPin })), (vErr) => {
      setPin('')
      if (vErr.nHttp === 423) setMode('locked')
    })

  if (sMode === 'password') return <LoginPage onBack={() => setMode(bBio ? 'bio' : 'pin')} />
  return (
    <AuthLayout bArt sTitle={t('hello', { name: vAuth.DisplayName })}>
      {sMode === 'pin' && <CodeInput bSecret sLabel={t('pinLabel')} sValue={sPin} onChange={setPin} onFull={unlock} bBusy={bBusy} />}
      {sMode === 'bio' && <BioUnlock onDone={apply} onPin={() => (setBioError(''), setMode('pin'))} onFail={(vErr) => (setBioError(vErr.nHttp ? vErr.message : t('bioFailed')), setMode(vErr.nHttp === 423 ? 'locked' : 'pin'))} />}
      <Notice>{sError || sBioError}</Notice>
      {sMode === 'pin' && bBio && <TextButton onClick={() => (setBioError(''), setMode('bio'))}>{t('bioUse')}</TextButton>}
      <TextButton onClick={() => setMode('password')}>{t('usePassword')}</TextButton>
    </AuthLayout>
  )
}
