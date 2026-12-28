// =========================
// RIWAYAT AKSES satu link: kapan dibuka, dilihat, diunduh, dan jenis perangkatnya (tanpa alamat IP). Disimpan 90 hari.
// =========================
import { useEffect, useMemo, useState } from 'react'
import { apiFetch } from '../../shared/api.service.js'
import { formatDate } from '../../shared/format.js'
import Icon from '../../shared/Icon.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import ColHead from '../../shared/table/ColHead.jsx'
import Pager from '../../shared/table/Pager.jsx'
import TableTools from '../../shared/table/TableTools.jsx'
import useTable from '../../shared/table/useTable.js'
import { Notice } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'

const vICONS = { OPENED: 'external', VIEWED: 'eye', DOWNLOADED: 'download', ASKED: 'clock' }

export default function AccessHistory({ iShare, nOpened }) {
  const { t, sLang } = usePrefs()
  const { sError, runLoad } = useAction()
  const [aRows, setRows] = useState(null)
  useEffect(() => {
    runLoad(async () => setRows(await apiFetch(`/shares/${iShare}/history`)))
  }, [iShare, runLoad])
  const aCols = useMemo(() => [
    { sKey: 'at', sLabel: t('colTime'), sKind: 'date', get: (v) => v.At },
    { sKey: 'event', sLabel: t('colEvent'), sKind: 'list', get: (v) => v.Event, fmt: (s) => t(`event${s}`), by: (v) => t(`event${v.Event}`) },
    { sKey: 'item', sLabel: t('file'), sKind: 'text', get: (v) => v.Item || t('allFiles') },
    { sKey: 'device', sLabel: t('colDevice'), sKind: 'list', get: (v) => v.Device },
  ], [t])
  const vTable = useTable(aRows ?? [], aCols, `akses:${iShare}`)
  const what = (v) => (v.Event === 'DOWNLOADED' && !v.Item ? t('allFiles') : v.Item)
  return (
    <section className="mt-6">
      <h2 className="text-lg font-semibold">{t('historyTitle')}</h2>
      <p className="text-sm text-muted">{t('historyHint')}</p>
      <div className="mt-3 empty:hidden">{sError && <Notice>{sError}</Notice>}</div>
      {aRows?.length === 0 && <p className="card none mt-3">{t(nOpened ? 'historyBefore' : 'historyNone')}</p>}
      {aRows?.length > 0 && (
        <>
          <TableTools vTable={vTable} sHint={t('searchFile')} />
          <div className="card items in-history">
            <div className="list-head"><div className="cols">{aCols.map((c) => <ColHead key={c.sKey} vTable={vTable} sKey={c.sKey} />)}</div></div>
            <ul>
              {vTable.aPage.map((v) => (
                <li key={v.Id} className="item history-item">
                  <span className="history-icon"><Icon sName={vICONS[v.Event]} /></span>
                  <span className="history-at">{formatDate(v.At, sLang, true)}</span>
                  <b className="history-event">{t(`event${v.Event}`)}</b>
                  <span className="history-file">{what(v)}</span>
                  <span className="history-device">{v.Device}</span>
                </li>
              ))}
            </ul>
            {!vTable.aOut.length && <p className="none">{t('noResult')}</p>}
            <Pager {...vTable.vPager} />
          </div>
        </>
      )}
    </section>
  )
}
