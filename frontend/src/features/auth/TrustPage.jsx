// =========================
// PERCAYAI PERANGKAT INI? -> buat PIN (pertama kali), masukkan PIN, atau ganti PIN yang lupa
// =========================
import { useState } from 'react'
import { apiPost } from '../../shared/api.service.js'
import { useAuth } from '../../shared/AuthContext.jsx'
import AuthLayout from '../../shared/AuthLayout.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Button, CodeInput, Field, Notice, TextButton } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import NewPin from './NewPin.jsx'

export default function TrustPage() {
  const { t } = usePrefs()
  const { vUser, setAskTrust, apply, refresh } = useAuth()
  const { bBusy, sError, setError, run } = useAction()
  const [sStep, setStep] = useState('ask') // ask | pin | new
  const [sPin, setPin] = useState('')
  const [sPassword, setPassword] = useState('')

  const trust = (pPin, pNew) =>
    run(
      async () => {
        const vData = await apiPost('/auth/trust', { pin: pPin, newPin: pNew, password: sPassword })
        setAskTrust(false)
        apply(vData)
      },
      (vErr) => {
        setPin('')
        if (vErr.sCode === 'PIN_LOCKED') {
          setAskTrust(false)
          refresh()
        }
      },
    )

  if (sStep === 'ask')
    return (
      <AuthLayout sTitle={t('trustTitle')}>
        <p>{t('trustBody')}</p>
        <p className="text-muted">{t('pinSame')}</p>
        <Button className="w-full" onClick={() => setStep(vUser.HasPin ? 'pin' : 'new')}>{t('trustYes')}</Button>
        <Button sKind="plain" className="w-full" onClick={() => setAskTrust(false)}>{t('trustNo')}</Button>
      </AuthLayout>
    )

  if (sStep === 'pin')
    return (
      <AuthLayout sTitle={t('pinEnter')}>
        <CodeInput bSecret sLabel={t('pinLabel')} sValue={sPin} onChange={setPin} onFull={(s) => trust(s, false)} bBusy={bBusy} />
        <Notice>{sError}</Notice>
        <div className="flex flex-col items-start">
          <TextButton onClick={() => (setError(''), setStep('new'))}>{t('pinForgot')}</TextButton>
          <TextButton onClick={() => setAskTrust(false)}>{t('trustNo')}</TextButton>
        </div>
      </AuthLayout>
    )

  return (
    <AuthLayout sTitle={t('pinCreate')}>
      <NewPin onDone={(s) => trust(s, true)} bBusy={bBusy} sError={sError}>
        {vUser.HasPin && (
          <Field sLabel={t('password')} type="password" autoComplete="current-password" value={sPassword} onChange={(e) => setPassword(e.target.value)} />
        )}
      </NewPin>
      <TextButton onClick={() => setAskTrust(false)}>{t('trustNo')}</TextButton>
    </AuthLayout>
  )
}
