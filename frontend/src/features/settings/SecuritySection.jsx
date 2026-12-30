// =========================
// GANTI PASSWORD & PIN
// =========================
import { useState } from 'react'
import { apiPost } from '../../shared/api.service.js'
import { useAuth } from '../../shared/AuthContext.jsx'
import PasswordPair from '../../shared/PasswordPair.jsx'
import { isPasswordValid } from '../../shared/passwordPolicy.js'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { useToast } from '../../shared/Toast.jsx'
import { Button, Field, Notice, TextButton } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import NewPin from '../auth/NewPin.jsx'
import BioCard from './BioCard.jsx'
import Section from './Section.jsx'

function PasswordForm({ onDone, onCancel }) {
  const { t } = usePrefs()
  const { bBusy, sError, run } = useAction()
  const [sCurrent, setCurrent] = useState('')
  const [sNew, setNew] = useState('')
  const [sRepeat, setRepeat] = useState('')
  const save = () => run(async () => {
    await apiPost('/account/password', { currentPassword: sCurrent, newPassword: sNew })
    onDone('passwordChanged')
  })
  return (
    <form onSubmit={(e) => (e.preventDefault(), save())} className="space-y-5">
      <p>{t('changePasswordHint')}</p>
      <Field sLabel={t('currentPassword')} type="password" autoComplete="current-password" value={sCurrent} onChange={(e) => setCurrent(e.target.value)} required />
      <PasswordPair sLabel={t('newPassword')} {...{ sNew, setNew, sRepeat, setRepeat }} />
      <Notice>{sError}</Notice>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" bBusy={bBusy} disabled={!isPasswordValid(sNew) || sNew !== sRepeat}>{t('save')}</Button>
        <Button sKind="plain" onClick={onCancel}>{t('cancel')}</Button>
      </div>
    </form>
  )
}

function PinForm({ onDone, onCancel }) {
  const { t } = usePrefs()
  const { vUser, setUser } = useAuth()
  const { bBusy, sError, run } = useAction()
  const [sPassword, setPassword] = useState('')
  const save = (pPin) => run(async () => {
    setUser(await apiPost('/account/pin', { pin: pPin, password: sPassword }))
    onDone('pinChanged')
  })
  return (
    <div className="space-y-5">
      <NewPin onDone={save} bBusy={bBusy} sError={sError}>
        {vUser.HasPin && <Field sLabel={t('currentPassword')} type="password" autoComplete="current-password" value={sPassword} onChange={(e) => setPassword(e.target.value)} />}
      </NewPin>
      <Button sKind="plain" onClick={onCancel}>{t('cancel')}</Button>
    </div>
  )
}

export default function SecuritySection() {
  const { t } = usePrefs()
  const [sMode, setMode] = useState('') // '' | password | pin
  const toast = useToast()
  const vForm = { onDone: (s) => (toast.success(t(s)), setMode('')), onCancel: () => setMode('') }
  return (
    <Section sTitle={t('security')}>
      {!sMode && (
        <>
        <BioCard />
        <div className="flex flex-col items-start">
          <TextButton onClick={() => setMode('password')}>{t('changePassword')}</TextButton>
          <TextButton onClick={() => setMode('pin')}>{t('changePin')}</TextButton>
        </div>
        </>
      )}
      {sMode === 'password' && <PasswordForm {...vForm} />}
      {sMode === 'pin' && <PinForm {...vForm} />}
    </Section>
  )
}
