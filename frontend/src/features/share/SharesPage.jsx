// =========================
// DIBAGIKAN: permintaan perpanjangan, link aktif, yang berakhir, dan riwayat
// =========================
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiFetch, apiPost } from '../../shared/api.service.js'
import { copyText } from '../../shared/copyText.js'
import { formatDate } from '../../shared/format.js'
import Icon from '../../shared/Icon.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import SafeArt from '../../shared/SafeArt.jsx'
import { Button, Notice } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import DaysPicker from './DaysPicker.jsx'
import { shareLink, timeLeft } from './shareText.js'

function RequestCard({ vShare, onDone }) {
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

function ShareRow({ vShare }) {
  const { t, sLang } = usePrefs()
  const [bCopied, setCopied] = useState(false)
  const sOpened = vShare.Opened ? t('openedTimes', { n: vShare.Opened, d: formatDate(vShare.LastOpen, sLang, true) }) : t('neverOpened')
  const sTime = vShare.State === 'DELETED' ? t('deleted') : timeLeft(vShare, t, sLang)
  const sTone = vShare.State !== 'ACTIVE' ? 'bad' : vShare.Expires ? '' : 'warn'
  const vBody = (
    <>
      <span className="thumb thumb-folder"><Icon sName="share" className="thumb-icon" /></span>
      <span className="min-w-0 flex-1">
        <span className="item-name">{vShare.Title}</span>
        <span className="item-sub">{vShare.Gone ? t('madeOn', { d: formatDate(vShare.Created, sLang) }) : t('nVisible', { n: vShare.Shown, m: vShare.Count })}. {sOpened}</span>
        {!vShare.Gone && <span className={`pill mt-1 ${sTone}`}>{sTime}</span>}
      </span>
    </>
  )
  return (
    <li className="item">
      {vShare.Gone ? <div className="share-row">{vBody}</div> : <Link to={`/shares/${vShare.Id}`} className="share-row">{vBody}</Link>}
      {vShare.Token && <Button sKind="plain" className="row-copy" onClick={async () => (await copyText(shareLink(vShare.Token)), setCopied(true))}>{t(bCopied ? 'copied' : 'copyLink')}</Button>}
    </li>
  )
}

export default function SharesPage() {
  const { t } = usePrefs()
  const { sError, runLoad } = useAction()
  const [aShares, setShares] = useState(null)
  const [sTab, setTab] = useState('live') // live | ended | gone
  const load = useCallback(async () => setShares(await apiFetch('/shares')), [])
  useEffect(() => {
    runLoad(load)
  }, [load, runLoad])

  const vTabs = {
    live: (aShares ?? []).filter((v) => v.State === 'ACTIVE'),
    ended: (aShares ?? []).filter((v) => v.State !== 'ACTIVE' && !v.Gone),
    gone: (aShares ?? []).filter((v) => v.Gone),
  }
  const aRequests = vTabs.ended.filter((v) => v.Request)
  const aRows = vTabs[sTab]
  return (
    <>
      <h1 className="title-page laptop-only">{t('shares')}</h1>
      <p className="mt-1 text-muted">{t('sharesHint')}</p>
      <div className="mt-4 space-y-4">
        <Notice>{sError}</Notice>
        {aRequests.map((v) => <RequestCard key={v.Id} vShare={v} onDone={load} />)}
      </div>
      {aShares?.length === 0 && (
        <div className="card empty">
          <SafeArt />
          <p className="mt-6 text-xl font-semibold">{t('sharesEmpty')}</p>
          <p className="mt-1 max-w-sm text-muted">{t('sharesEmptyNote')}</p>
        </div>
      )}
      {aShares?.length > 0 && (
        <>
          <div className="tabs mt-5">
            {[['live', 'tabLive'], ['ended', 'tabEnded'], ['gone', 'tabGone']].map(([sKey, sLabel]) => (
              <button key={sKey} type="button" aria-pressed={sTab === sKey} onClick={() => setTab(sKey)}>{t(sLabel)} <span className="chip-count">({vTabs[sKey].length})</span></button>
            ))}
          </div>
          {sTab === 'gone' && <p className="mt-3 text-sm text-muted">{t('goneHint')}</p>}
          {aRows.length > 0 ? <ul className="card items">{aRows.map((v) => <ShareRow key={v.Id} vShare={v} />)}</ul> : <div className="card empty"><SafeArt /><p className="mt-5 font-semibold">{t(sTab === 'live' ? 'noneLive' : sTab === 'ended' ? 'noneEnded' : 'noneGone')}</p></div>}
        </>
      )}
    </>
  )
}
