// =========================
// MASUK: username, email pertama, atau email kedua + password
// =========================
import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { apiPost } from '../../shared/api.service.js'
import { useAuth } from '../../shared/AuthContext.jsx'
import AuthLayout from '../../shared/AuthLayout.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Button, Field, Notice, TextButton } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'

export default function LoginPage({ onBack }) {
  const { t } = usePrefs()
  const { vAuth, signedIn, bIdle } = useAuth()
  const vLocation = useLocation()
  const { bBusy, sError, run } = useAction()
  const [sIdentity, setIdentity] = useState('')
  const [sPassword, setPassword] = useState('')

  function submit(e) {
    e.preventDefault()
    run(async () => signedIn(await apiPost('/auth/login', { identity: sIdentity, password: sPassword })), () => setPassword(''))
  }

  return (
    <AuthLayout bArt sTitle={t('signIn')} sHint={t('tagline')}>
      <form onSubmit={submit} className="space-y-5">
        {vLocation.state?.bReset && <Notice sType="ok">{t('resetDone')}</Notice>}
        {bIdle && !vLocation.state?.bReset && <Notice sType="info">{t('endedIdle')}</Notice>}
        <Field sLabel={t('identity')} autoComplete="username" autoCapitalize="none" spellCheck={false} value={sIdentity} onChange={(e) => setIdentity(e.target.value)} required />
        <Field sLabel={t('password')} type="password" autoComplete="current-password" value={sPassword} onChange={(e) => setPassword(e.target.value)} required />
        <Notice>{sError}</Notice>
        <Button type="submit" bBusy={bBusy} className="w-full">
          {t('signIn')}
        </Button>
      </form>
      <div className="flex flex-col items-start border-t border-line pt-3">
        {onBack && <TextButton onClick={onBack}>{t('back')}</TextButton>}
        <Link to="/forgot-password" className="link">
          {t('forgot')}
        </Link>
        {vAuth?.RegistrationOpen && (
          <Link to="/register" className="link">
            {t('createAccount')}
          </Link>
        )}
      </div>
    </AuthLayout>
  )
}
