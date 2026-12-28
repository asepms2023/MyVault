// Link berakhir: penerima cukup menekan satu tombol untuk meminta waktu tambahan
import { useState } from 'react'
import { apiPost } from '../../shared/api.service.js'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Button, Field, Notice } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import FolderArt from '../vault/FolderArt.jsx'

export default function GuestEnded({ sToken, sAsk, onAsked }) {
  const { t } = usePrefs()
  const { bBusy, sError, run } = useAction()
  const [bMail, setMail] = useState(false)
  const [sEmail, setEmail] = useState('')
  const ask = () => run(async () => {
    await apiPost(`/open/${sToken}/ask`, { email: bMail ? sEmail : '' })
    onAsked()
  })
  return (
    <div className="card empty">
      <FolderArt />
      <h1 className="mt-6 text-xl font-semibold">{t('guestEnded')}</h1>
      {sAsk === 'NO' && <p className="mt-1 max-w-sm text-muted">{t('guestNo')}</p>}
      {sAsk === 'SENT' && <p role="status" className="mt-1 max-w-sm text-muted">{t('guestSent')}</p>}
      {sAsk === 'CAN' && (
        <form onSubmit={(e) => (e.preventDefault(), ask())} className="mt-2 w-full max-w-sm space-y-4">
          <p className="text-muted">{t('guestCan')}</p>
          <label className="check-row justify-center">
            <input type="checkbox" checked={bMail} onChange={(e) => setMail(e.target.checked)} />
            {t('guestTell')}
          </label>
          {bMail && <div className="text-left"><Field sLabel="Email" type="email" autoFocus value={sEmail} onChange={(e) => setEmail(e.target.value)} required /></div>}
          <Notice>{sError}</Notice>
          <Button type="submit" bBusy={bBusy} className="w-full">{t('guestAsk')}</Button>
        </form>
      )}
    </div>
  )
}
