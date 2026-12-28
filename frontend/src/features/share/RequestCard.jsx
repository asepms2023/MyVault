// Permintaan waktu tambahan dari penerima link: setujui dengan waktu baru, atau tolak
import { useState } from 'react'
import { apiPost } from '../../shared/api.service.js'
import { formatDate } from '../../shared/format.js'
import Icon from '../../shared/Icon.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Button, Notice } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import DaysPicker from './DaysPicker.jsx'

export default function RequestCard({ vShare, onDone }) {
  const { t, sLang } = usePrefs()
  const { bBusy, sError, run } = useAction()
  const [nDays, setDays] = useState(7)
  const send = (pPath, pBody) => run(async () => {
    await apiPost(`/shares/${vShare.Id}/${pPath}`, pBody)
    await onDone()
  })
  return (
    <section aria-label={vShare.Title} className="card request">
      <p className="part-title"><Icon sName="clock" /> {t('requestTitle')}</p>
      <h2 className="mt-2 font-semibold break-words">{t('asksMore', { name: vShare.Title })}</h2>
      <p className="mt-1 text-sm text-muted">
        {formatDate(vShare.Request.At, sLang, true)}. {t(vShare.Request.Email ? 'willTell' : 'noTell', { email: vShare.Request.Email })}
      </p>
      <div className="mt-4 space-y-4">
        <DaysPicker sLabel={t('openAgainFor')} nDays={nDays} onChange={setDays} />
        <Notice>{sError}</Notice>
        <div className="flex flex-wrap gap-3">
          <Button bBusy={bBusy} disabled={Number.isNaN(nDays)} onClick={() => send('days', { days: nDays })}>{t('approve')}</Button>
          <Button sKind="plain" disabled={bBusy} onClick={() => send('reject')}>{t('decline')}</Button>
        </div>
      </div>
    </section>
  )
}
