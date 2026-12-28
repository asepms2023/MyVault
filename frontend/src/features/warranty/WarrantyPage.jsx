// =========================
// GARANSI: semua barang bergaransi, yang paling cepat habis di atas
// =========================
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { apiFetch, apiPost } from '../../shared/api.service.js'
import { formatDate } from '../../shared/format.js'
import Icon from '../../shared/Icon.jsx'
import IconButton from '../../shared/IconButton.jsx'
import { useMenuPlace } from '../../shared/menuMemory.js'
import PopMenu from '../../shared/PopMenu.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { useSticky } from '../../shared/sticky.js'
import ColHead from '../../shared/table/ColHead.jsx'
import Pager from '../../shared/table/Pager.jsx'
import TableTools from '../../shared/table/TableTools.jsx'
import useTable from '../../shared/table/useTable.js'
import { useErrorToast, useToast } from '../../shared/Toast.jsx'
import { Button, Notice } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import Empty from '../vault/Empty.jsx'
import QrDialog from '../vault/QrDialog.jsx'
import WarrantyDialog from './WarrantyDialog.jsx'
import { formatEnd, leftText, slotLabel, toneOf } from './warrantyDates.js'

const aTABS = ['ALL', 'SOON', 'ACTIVE', 'ENDED']

function Row({ v, onAct }) {
  const { t, sLang } = usePrefs()
  const vPill = <span className={`pill ${toneOf(v.Main)}`}>{leftText(v.Main, t)}</span>
  const sMain = v.Covers.length > 1 && v.Main.Label ? ` (${v.Main.Label})` : ''
  return (
    <li className="item">
      <Link to={`/warranty/${v.Id}`} className="item-link">
        <span className="item-main">
          <span className={`thumb tone-${toneOf(v.Main)}`}><Icon sName="warranty" className="thumb-icon" /></span>
          <span className="item-text">
            <span className="item-name">{v.Name}</span>
            <span className="item-sub">
              <span className="phone-block">{t('endsShort', { d: formatEnd(v.Main.End, sLang) + sMain })}</span>
              <span className="laptop-inline">{[v.Covers.length > 1 && t('nCovers', { n: v.Covers.length }), v.Files.length > 0 && t('nFiles', { n: v.Files.length }), !v.Files.some((f) => f.DocType === 'RECEIPT') && t('noReceipt')].filter(Boolean).join(', ')}</span>
            </span>
            <span className="phone-block mt-1">{vPill}{v.Shared && <span className="pill mute ml-1.5"><Icon sName="users" className="icon-xs" /> {t('ownShared')}</span>}</span>
          </span>
        </span>
        <span className="cell">{formatEnd(v.Main.End, sLang)}{sMain && <small>{v.Main.Label}</small>}</span>
        <span className="cell">{vPill}</span>
        <span className="cell">{v.Next ? <>{formatDate(`${v.Next.Day}T00:00`, sLang)}<small>{slotLabel(v.Next.Slot, t, v.Next.Month)}</small></> : '–'}</span>
        <span className="cell">{t(v.Shared ? 'ownShared' : 'ownPrivate')}</span>
      </Link>
      <PopMenu
        fnButton={(vProps) => <IconButton sIcon="more" sLabel={`${t('options')}: ${v.Name}`} {...vProps} />}
        aItems={[
          { sIcon: 'edit', sLabel: t('warrantyEdit'), onPick: () => onAct('edit', v) },
          { sIcon: 'qr', sLabel: t('qrLink'), onPick: () => onAct('qr', v) },
          { sIcon: 'trash', sLabel: t('toTrash'), onPick: () => onAct('trash', v), bDanger: true },
        ]}
      />
    </li>
  )
}

export default function WarrantyPage() {
  const { t } = usePrefs()
  const toast = useToast()
  const { sError, run, runLoad } = useAction()
  const vNavigate = useNavigate()
  const { state: vRoute } = useLocation()
  const [aItems, setItems] = useState(null)
  const [sTab, setTab] = useSticky('garansi:tab', 'ALL')
  const [vOpen, setOpen] = useState(null) // { sName, vItem }
  useMenuPlace('/warranty')
  useErrorToast(aItems ? sError : '')
  const load = useCallback(async () => setItems(await apiFetch('/warranties')), [])
  useEffect(() => {
    runLoad(load)
  }, [load, runLoad])
  // Tombol + di menu bawah HP
  useEffect(() => {
    if (!vRoute?.bAdd) return
    setOpen({ sName: 'edit' })
    vNavigate('/warranty', { replace: true, state: null })
  }, [vRoute, vNavigate])

  const vTabs = useMemo(() => Object.fromEntries(aTABS.map((s) => [s, (aItems ?? []).filter((v) => s === 'ALL' || v.Main.State === s)])), [aItems])
  const aCols = useMemo(() => [
    { sKey: 'name', sLabel: t('colThing'), sKind: 'text', get: (v) => v.Name },
    { sKey: 'end', sLabel: t('colEnds'), sKind: 'date', get: (v) => `${v.Main.Last}T00:00`, by: (v) => v.Main.Last },
    { sKey: 'left', sLabel: t('colLeft'), sKind: 'list', get: (v) => v.Main.State, fmt: (s) => t(`state${s}`), aOrder: ['SOON', 'ACTIVE', 'ENDED'], by: (v) => v.Main.DaysLeft, aSortNames: [t('leftFirst'), t('leftLast')] },
    { sKey: 'next', sLabel: t('colRemind'), sKind: 'date', get: (v) => (v.Next ? `${v.Next.Day}T00:00` : null) },
    { sKey: 'own', sLabel: t('belongs'), sKind: 'list', get: (v) => t(v.Shared ? 'ownShared' : 'ownPrivate') },
  ], [t])
  const vTable = useTable(vTabs[sTab], aCols, `garansi:${sTab}`)

  const trash = (pItem) => run(async () => {
    await apiPost('/vault/trash', { kind: 'WARRANTY', id: pItem.Id })
    toast.success(t('trashed', { name: pItem.Name }), { sLabel: t('undo'), onPick: () => run(async () => (await apiPost('/vault/trash/restore', { kind: 'WARRANTY', id: pItem.Id }), await load())) })
    await load()
  })
  const act = (pName, pItem) => (pName === 'trash' ? trash(pItem) : setOpen({ sName: pName, vItem: pItem }))
  const nSoon = vTabs.SOON.length
  return (
    <>
      <div className="page-head">
        <div className="min-w-0">
          <h1 className="title-page">{t('warranties')}</h1>
          <p className="text-muted">{aItems?.length ? [t('nThings', { n: aItems.length }), nSoon > 0 && t('nSoon', { n: nSoon })].filter(Boolean).join(', ') : t('warrantyHint')}</p>
        </div>
        <Button className="btn-icon laptop-only-flex" onClick={() => setOpen({ sName: 'edit' })}><Icon sName="plus" /> {t('warrantyAdd')}</Button>
      </div>
      {sError && !aItems && <div className="mt-4"><Notice>{sError}</Notice></div>}
      {aItems?.length === 0 && <Empty sTitle={t('warrantyEmpty')} sNote={t('warrantyEmptyNote')}><Button className="mt-5" onClick={() => setOpen({ sName: 'edit' })}>{t('warrantyAdd')}</Button></Empty>}
      {aItems?.length > 0 && (
        <>
          <div className="seg tabs">
            {aTABS.map((s) => <button key={s} type="button" aria-pressed={sTab === s} onClick={() => setTab(s)}>{t(s === 'ALL' ? 'nAll' : `state${s}`)} <span className="tabular-nums">{vTabs[s].length}</span></button>)}
          </div>
          {!vTabs[sTab].length ? <p className="card none mt-4">{t('noneHere')}</p> : (
            <>
              <TableTools vTable={vTable} sHint={t('searchThings')} />
              <div className="card items in-warranty">
                <div className="list-head"><div className="cols">{aCols.map((c) => <ColHead key={c.sKey} vTable={vTable} sKey={c.sKey} />)}</div></div>
                <ul>{vTable.aPage.map((v) => <Row key={v.Id} v={v} onAct={act} />)}</ul>
                {!vTable.aOut.length && <p className="none">{t('noResult')}</p>}
                <Pager {...vTable.vPager} />
              </div>
            </>
          )}
        </>
      )}
      {vOpen?.sName === 'edit' && <WarrantyDialog vItem={vOpen.vItem} onClose={() => setOpen(null)} onSaved={() => (setOpen(null), runLoad(load))} />}
      {vOpen?.sName === 'qr' && <QrDialog vItem={vOpen.vItem} onClose={() => setOpen(null)} />}
    </>
  )
}
