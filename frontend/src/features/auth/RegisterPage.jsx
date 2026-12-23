// =========================
// DAFTAR: isi data -> kode email -> akun aktif
// =========================
import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { apiPost } from '../../shared/api.service.js'
import { useAuth } from '../../shared/AuthContext.jsx'
import AuthLayout from '../../shared/AuthLayout.jsx'
import PasswordPair from '../../shared/PasswordPair.jsx'
import { isPasswordValid } from '../../shared/passwordPolicy.js'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Button, Field, Notice } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import OtpStep from './OtpStep.jsx'

export default function RegisterPage() {
  const { t } = usePrefs()
  const { vAuth, signedIn } = useAuth()
  const vNavigate = useNavigate()
  const { bBusy, sError, run } = useAction()
  const [vForm, setForm] = useState({ username: '', displayName: '', email: '' })
  const [sNew, setNew] = useState('')
  const [sRepeat, setRepeat] = useState('')
  const [vTiming, setTiming] = useState(null)

  const bind = (pKey) => ({ value: vForm[pKey], onChange: (e) => setForm({ ...vForm, [pKey]: e.target.value }), required: true })
  const send = async () => setTiming(await apiPost('/auth/register', { ...vForm, password: sNew }))

  async function verify(pOtp) {
    const vData = await apiPost('/auth/register/verify', { email: vForm.email, otp: pOtp })
    signedIn(vData)
    vNavigate('/', { replace: true })
  }

  if (vAuth?.State === 'ACTIVE') return <Navigate to="/" replace />
  if (vAuth?.State === 'OUT' && !vAuth.RegistrationOpen)
    return (
      <AuthLayout sTitle={t('createAccount')}>
        <Notice sType="info">{t('regClosed')}</Notice>
        <Link to="/" className="link">{t('haveAccount')}</Link>
      </AuthLayout>
    )

  if (vTiming)
    return (
      <AuthLayout sTitle={t('enterCode')}>
        <OtpStep sInfo={t('codeSent', { email: vForm.email })} vTiming={vTiming} onVerify={verify} onResend={send} />
      </AuthLayout>
    )

  return (
    <AuthLayout sTitle={t('createAccount')}>
      <form onSubmit={(e) => (e.preventDefault(), run(send))} className="space-y-5">
        <Field sLabel={t('name')} autoComplete="name" maxLength={50} {...bind('displayName')} />
        <Field sLabel={t('username')} sHint={t('usernameHint')} autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={30} {...bind('username')} />
        <Field sLabel={t('email')} sHint={t('emailHint')} type="email" autoComplete="email" {...bind('email')} />
        <PasswordPair sLabel={t('password')} {...{ sNew, setNew, sRepeat, setRepeat }} />
        <Notice>{sError}</Notice>
        <Button type="submit" bBusy={bBusy} disabled={!isPasswordValid(sNew) || sNew !== sRepeat} className="w-full">
          {t('sendCode')}
        </Button>
      </form>
      <Link to="/" className="link">{t('haveAccount')}</Link>
    </AuthLayout>
  )
}
