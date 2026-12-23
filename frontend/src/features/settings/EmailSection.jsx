// =========================
// EMAIL PERTAMA & KEDUA (email kedua baru aktif setelah kode dimasukkan)
// =========================
import { useState } from 'react'
import { apiPost } from '../../shared/api.service.js'
import { useAuth } from '../../shared/AuthContext.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Button, Field, Notice, TextButton } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import OtpStep from '../auth/OtpStep.jsx'
import PasswordConfirm from './PasswordConfirm.jsx'
import Section from './Section.jsx'

export default function EmailSection() {
  const { t } = usePrefs()
  const { vUser, setUser } = useAuth()
  const { bBusy, sError, run } = useAction()
  const [sMode, setMode] = useState('view') // view | add | code | remove
  const [sEmail, setEmail] = useState('')
  const [sPassword, setPassword] = useState('')
  const [vTiming, setTiming] = useState(null)

  const close = () => (setMode('view'), setPassword(''), setEmail(''))
  async function send() {
    setTiming(await apiPost('/account/email2', { email: sEmail, password: sPassword }))
    setMode('code')
  }
  async function verify(pOtp) {
    setUser(await apiPost('/account/email2/verify', { email: sEmail, otp: pOtp }))
    close()
  }
  async function remove(pPassword) {
    setUser(await apiPost('/account/email2/remove', { password: pPassword }))
    close()
  }

  return (
    <Section sTitle={t('emails')}>
      <dl className="rows">
        <div>
          <dt className="text-sm text-muted">{t('email1')}</dt>
          <dd className="font-semibold break-all">{vUser.EmailPrimary}</dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <div>
            <dt className="text-sm text-muted">{t('email2')}</dt>
            <dd className="font-semibold break-all">{vUser.EmailSecondary ?? t('email2None')}</dd>
          </div>
          {sMode === 'view' && <TextButton onClick={() => setMode(vUser.EmailSecondary ? 'remove' : 'add')}>{t(vUser.EmailSecondary ? 'remove' : 'add')}</TextButton>}
        </div>
      </dl>
      {sMode === 'add' && (
        <form onSubmit={(e) => (e.preventDefault(), run(send))} className="space-y-5">
          <Field sLabel={t('email2')} sHint={t('email2Hint')} type="email" value={sEmail} onChange={(e) => setEmail(e.target.value)} required />
          <Field sLabel={t('password')} type="password" autoComplete="current-password" value={sPassword} onChange={(e) => setPassword(e.target.value)} required />
          <Notice>{sError}</Notice>
          <div className="flex flex-wrap gap-3">
            <Button type="submit" bBusy={bBusy}>{t('sendCode')}</Button>
            <Button sKind="plain" onClick={close}>{t('cancel')}</Button>
          </div>
        </form>
      )}
      {sMode === 'code' && (
        <div className="space-y-3">
          <OtpStep sInfo={t('codeSent', { email: sEmail })} vTiming={vTiming} onVerify={verify} onResend={send} />
          <TextButton onClick={close}>{t('cancel')}</TextButton>
        </div>
      )}
      {sMode === 'remove' && <PasswordConfirm sTitle={`${t('remove')}: ${vUser.EmailSecondary}`} sAction={t('remove')} onConfirm={remove} onCancel={close} />}
    </Section>
  )
}
