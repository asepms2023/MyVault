// Nama & username (ganti username wajib password karena dipakai untuk masuk)
import { useState } from 'react'
import { apiPut } from '../../shared/api.service.js'
import { useAuth } from '../../shared/AuthContext.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Button, Field, Notice } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import Section from './Section.jsx'

export default function ProfileSection() {
  const { t } = usePrefs()
  const { vUser, setUser } = useAuth()
  const { bBusy, sError, run } = useAction()
  const [sName, setName] = useState(vUser.DisplayName)
  const [sUsername, setUsername] = useState(vUser.Username)
  const [sPassword, setPassword] = useState('')
  const [bDone, setDone] = useState(false)
  const bNewUsername = sUsername.trim().toLowerCase() !== vUser.Username
  const bChanged = bNewUsername || sName.trim() !== vUser.DisplayName

  function submit(e) {
    e.preventDefault()
    setDone(false)
    run(async () => {
      const vNew = await apiPut('/account/profile', { displayName: sName, username: sUsername, password: sPassword })
      setUser(vNew)
      setName(vNew.DisplayName)
      setUsername(vNew.Username)
      setPassword('')
      setDone(true)
    })
  }

  return (
    <Section sTitle={t('profile')}>
      <form onSubmit={submit} className="space-y-5">
        <Field sLabel={t('name')} maxLength={50} value={sName} onChange={(e) => setName(e.target.value)} required />
        <Field sLabel={t('username')} sHint={t('usernameHint')} autoCapitalize="none" spellCheck={false} maxLength={30} value={sUsername} onChange={(e) => setUsername(e.target.value)} required />
        {bNewUsername && <Field sLabel={t('usernamePw')} type="password" autoComplete="current-password" value={sPassword} onChange={(e) => setPassword(e.target.value)} required />}
        <Notice>{sError}</Notice>
        {bDone && !bChanged && <Notice sType="ok">{t('saved')}</Notice>}
        <Button type="submit" bBusy={bBusy} disabled={!bChanged}>{t('save')}</Button>
      </form>
    </Section>
  )
}
