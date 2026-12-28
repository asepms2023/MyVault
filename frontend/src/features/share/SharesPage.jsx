// =========================
// DIBAGIKAN: permintaan perpanjangan, link aktif, yang berakhir, dan riwayat
// =========================
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiFetch } from '../../shared/api.service.js'
import { useAuth } from '../../shared/AuthContext.jsx'
import { copyText } from '../../shared/copyText.js'
import { formatDate } from '../../shared/format.js'
import Icon from '../../shared/Icon.jsx'
import IconButton from '../../shared/IconButton.jsx'
import { useMenuPlace } from '../../shared/menuMemory.js'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { useSticky } from '../../shared/sticky.js'
import ColHead from '../../shared/table/ColHead.jsx'
import Pager from '../../shared/table/Pager.jsx'
import TableTools from '../../shared/table/TableTools.jsx'
import useTable from '../../shared/table/useTable.js'
import { useToast } from '../../shared/Toast.jsx'
import { Notice } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import Empty from '../vault/Empty.jsx'
import RequestCard from './RequestCard.jsx'
import { daysLeft, shareLink } from './shareText.js'

const aTABS = [['live', 'tabLive', 'noneLive'], ['ended', 'tabEnded', 'noneEnded'], ['gone', 'tabGone', 'noneGone']]

export function LeftPill({ vShare }) {
  const { t } = usePrefs()
  if (vShare.State === 'DELETED') return <span className="pill bad">{t('deleted')}</span>
  if (vShare.State !== 'ACTIVE') return <span className="pill mute">{t('tabEnded')}</span>
  const n = daysLeft(vShare)
  return n === null ? <span className="pill warn">{t('noLimit')}</span> : <span className={`pill ${n <= 2 ? 'warn' : 'ok'}`}>{t('daysLeft', { n })}</span>
}

function ShareRow({ vShare: v }) {
  const { t, sLang } = usePrefs()
  const { vUser } = useAuth()
  const toast = useToast()
  const sFor = v.Company || t(v.Type === 'JOB' ? 'forJob' : 'forOther')
  const sOpened = v.Opened ? t('nTimesOnly', { n: v.Opened }) : t('neverOpened')
  const sEnds = v.Expires ? formatDate(v.Expires, sLang) : t('noLimit')
  const vBody = (
    <>
      <span className="item-main">
        <span className="thumb thumb-plain"><Icon sName="share" className="thumb-icon" /></span>
        <span className="item-text">
          <span className="item-name">{v.Title}</span>
          <span className="item-sub">
            <span className="phone-block">{sFor}</span>
            <span className="phone-block">{v.Opened ? t('openedTimes', { n: v.Opened, d: formatDate(v.LastOpen, sLang, true) }) : sOpened}</span>
            <span className="laptop-inline">{v.Gone ? t('madeOn', { d: formatDate(v.Created, sLang) }) : t('nVisible', { n: v.Shown, m: v.Count })}</span>
          </span>
          {!v.Gone && <span className="phone-block mt-1"><LeftPill vShare={v} /></span>}
        </span>
      </span>
      <span className="cell truncate">{sFor}</span>
      <span className="cell">{sOpened}{v.Opened > 0 && <small>{t('lastOn', { d: formatDate(v.LastOpen, sLang, true) })}</small>}</span>
      <span className="cell">{sEnds}</span>
      <span className="cell"><LeftPill vShare={v} /></span>
    </>
  )
  return (
    <li className="item share-item">
      {v.Gone ? <div className="item-link">{vBody}</div> : <Link to={`/shares/${v.Id}`} className="item-link">{vBody}</Link>}
      {v.Token ? <IconButton sIcon="copy" sLabel={`${t('copyLink')}: ${v.Title}`} onClick={async () => (await copyText(shareLink(v.Token, vUser)), toast.success(t('linkCopied')))} /> : <span className="w-11" />}
    </li>
  )
}

export default function SharesPage() {
  const { t } = usePrefs()
  const { sError, runLoad } = useAction()
  const [aShares, setShares] = useState(null)
  const [sTab, setTab] = useSticky('dibagikan:tab', 'live')
  useMenuPlace('/shares')
  const load = useCallback(async () => setShares(await apiFetch('/shares')), [])
  useEffect(() => {
    runLoad(load)
  }, [load, runLoad])

  const vTabs = useMemo(() => ({
    live: (aShares ?? []).filter((v) => v.State === 'ACTIVE'),
    ended: (aShares ?? []).filter((v) => v.State !== 'ACTIVE' && !v.Gone),
    gone: (aShares ?? []).filter((v) => v.Gone),
  }), [aShares])
  const aCols = useMemo(() => [
    { sKey: 'title', sLabel: t('colItem'), sKind: 'text', get: (v) => v.Title },
    { sKey: 'for', sLabel: t('colFor'), sKind: 'list', get: (v) => v.Company || t(v.Type === 'JOB' ? 'forJob' : 'forOther') },
    { sKey: 'opened', sLabel: t('colOpened'), sKind: 'list', get: (v) => (v.Opened ? 'YES' : 'NO'), fmt: (s) => t(`opened${s}`), by: (v) => v.Opened, aSortNames: [t('openedLeast'), t('openedMost')] },
    { sKey: 'ends', sLabel: t('colEnds'), sKind: 'date', get: (v) => v.Expires },
    { sKey: 'left', sLabel: t('colLeft'), sKind: null, get: (v) => (v.State === 'ACTIVE' ? daysLeft(v) : null), aSortNames: [t('leftFirst'), t('leftLast')] },
  ], [t])
  const vTable = useTable(vTabs[sTab], aCols, `dibagikan:${sTab}`)
  return (
    <>
      <h1 className="title-page">{t('shares')}</h1>
      <p className="mt-1 text-muted">{t('sharesHint')}</p>
      <div className="mt-4 space-y-4 empty:hidden">
        {sError && <Notice>{sError}</Notice>}
        {vTabs.ended.filter((v) => v.Request).map((v) => <RequestCard key={v.Id} vShare={v} onDone={load} />)}
      </div>
      {aShares?.length === 0 && <Empty sTitle={t('sharesEmpty')} sNote={t('sharesEmptyNote')} />}
      {aShares?.length > 0 && (
        <>
          <div className="seg tabs">
            {aTABS.map(([sKey, sLabel]) => <button key={sKey} type="button" aria-pressed={sTab === sKey} onClick={() => setTab(sKey)}>{t(sLabel)} <span className="tabular-nums">{vTabs[sKey].length}</span></button>)}
          </div>
          {sTab === 'gone' && <p className="mt-3 text-sm text-muted">{t('goneHint')}</p>}
          {!vTabs[sTab].length ? <p className="card none mt-4">{t(aTABS.find(([s]) => s === sTab)[2])}</p> : (
            <>
              <TableTools vTable={vTable} sHint={t('searchShares')} />
              <div className="card items in-shares">
                <div className="list-head"><div className="cols">{aCols.map((c) => <ColHead key={c.sKey} vTable={vTable} sKey={c.sKey} />)}</div></div>
                <ul>{vTable.aPage.map((v) => <ShareRow key={v.Id} vShare={v} />)}</ul>
                {!vTable.aOut.length && <p className="none">{t('noResult')}</p>}
                <Pager {...vTable.vPager} />
              </div>
            </>
          )}
        </>
      )}
    </>
  )
}
