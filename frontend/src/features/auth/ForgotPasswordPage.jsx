// =========================
// LUPA PASSWORD: email -> kode -> password baru
// =========================
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { apiPost } from '../../shared/api.service.js'
import { useAuth } from '../../shared/AuthContext.jsx'
import AuthLayout from '../../shared/AuthLayout.jsx'
import PasswordPair from '../../shared/PasswordPair.jsx'
import { isPasswordValid } from '../../shared/passwordPolicy.js'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Button, Field, Notice } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import OtpStep from './OtpStep.jsx'

export default function ForgotPasswordPage() {
  const { t } = usePrefs()
  const { refresh } = useAuth()
  const vNavigate = useNavigate()
  const { bBusy, sError, run } = useAction()
  const [sEmail, setEmail] = useState('')
  const [vTiming, setTiming] = useState(null)
  const [sTicket, setTicket] = useState('')
  const [sNew, setNew] = useState('')
  const [sRepeat, setRepeat] = useState('')

  const send = async () => setTiming(await apiPost('/auth/forgot', { email: sEmail }))
  const verify = async (pOtp) => setTicket((await apiPost('/auth/forgot/verify', { email: sEmail, otp: pOtp })).Ticket)

  async function reset() {
    await apiPost('/auth/forgot/reset', { ticket: sTicket, password: sNew })
    await refresh()
    vNavigate('/', { replace: true, state: { bReset: true } })
  }

  const sTitle = sTicket ? 'setPassword' : vTiming ? 'enterCode' : 'forgotTitle'
  return (
    <AuthLayout sTitle={t(sTitle)}>
      {!vTiming && (
        <form onSubmit={(e) => (e.preventDefault(), run(send))} className="space-y-5">
          <Field sLabel={t('email')} sHint={t('forgotHint')} type="email" autoComplete="email" value={sEmail} onChange={(e) => setEmail(e.target.value)} required />
          <Notice>{sError}</Notice>
          <Button type="submit" bBusy={bBusy} className="w-full">{t('sendCode')}</Button>
        </form>
      )}
      {vTiming && !sTicket && <OtpStep sInfo={t('codeSentMaybe', { email: sEmail })} vTiming={vTiming} onVerify={verify} onResend={send} />}
      {sTicket && (
        <form onSubmit={(e) => (e.preventDefault(), run(reset))} className="space-y-5">
          <PasswordPair sLabel={t('newPassword')} {...{ sNew, setNew, sRepeat, setRepeat }} />
          <Notice>{sError}</Notice>
          <Button type="submit" bBusy={bBusy} disabled={!isPasswordValid(sNew) || sNew !== sRepeat} className="w-full">{t('save')}</Button>
        </form>
      )}
      <Link to="/" className="link">{t('back')}</Link>
    </AuthLayout>
  )
}
