// Konfirmasi password sebelum tindakan penting
import { useState } from 'react'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Button, Field, Notice } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'

export default function PasswordConfirm({ sTitle, sAction, onConfirm, onCancel }) {
  const { t } = usePrefs()
  const { bBusy, sError, run } = useAction()
  const [sPassword, setPassword] = useState('')
  return (
    <form onSubmit={(e) => (e.preventDefault(), run(() => onConfirm(sPassword), () => setPassword('')))} className="confirm space-y-4">
      <p className="font-semibold">{sTitle}</p>
      <Field sLabel={t('password')} sHint={t('confirmWithPw')} type="password" autoComplete="current-password" autoFocus value={sPassword} onChange={(e) => setPassword(e.target.value)} required />
      <Notice>{sError}</Notice>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" sKind="danger" bBusy={bBusy}>{sAction}</Button>
        <Button sKind="plain" onClick={onCancel}>{t('cancel')}</Button>
      </div>
    </form>
  )
}
