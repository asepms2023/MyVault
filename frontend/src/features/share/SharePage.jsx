// =========================
// SATU LINK: isi yang terlihat, waktu, nama, dan hapus. Perubahan di sini tidak menyentuh file aslinya.
// =========================
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { apiFetch, apiPost, apiPut } from '../../shared/api.service.js'
import { formatBytes, formatDate } from '../../shared/format.js'
import BackTitle from '../../shared/BackTitle.jsx'
import Icon from '../../shared/Icon.jsx'
import Modal from '../../shared/Modal.jsx'
import PopMenu from '../../shared/PopMenu.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import IconButton from '../../shared/IconButton.jsx'
import { useConfirm } from '../../shared/Confirm.jsx'
import { useMenuPlace } from '../../shared/menuMemory.js'
import { useErrorToast, useToast } from '../../shared/Toast.jsx'
import { Button, Field, Notice } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import Thumb from '../vault/Thumb.jsx'
import AccessHistory from './AccessHistory.jsx'
import DaysPicker from './DaysPicker.jsx'
import { markText, needMarks, runMarks, useMarksDone, vMarkErrors } from './marks.js'
import ShareLink from './ShareLink.jsx'
import { timeLeft } from './shareText.js'

function NameDialog({ sTitle, sStart, sExt = '', sLabel = 'colName', nMax = 160, onSave, onClose }) {
  const { t } = usePrefs()
  const { bBusy, sError, run } = useAction()
  const [sName, setName] = useState(sStart)
  return (
    <Modal sTitle={sTitle} onClose={onClose}>
      <form onSubmit={(e) => (e.preventDefault(), run(() => onSave(sName + sExt)))} className="space-y-5">
        <Field sLabel={t(sLabel)} autoFocus maxLength={nMax} value={sName} onChange={(e) => setName(e.target.value)} required />
        <Notice>{sError}</Notice>
        <Button type="submit" bBusy={bBusy} disabled={!sName.trim()} className="w-full">{t('save')}</Button>
      </form>
    </Modal>
  )
}

function DaysDialog({ onSave, onClose }) {
  const { t } = usePrefs()
  const { bBusy, sError, run } = useAction()
  const [nDays, setDays] = useState(7)
  return (
    <Modal sTitle={t('changeTime')} onClose={onClose}>
      <div className="space-y-5">
        <DaysPicker sLabel={t('fromNow')} nDays={nDays} onChange={setDays} />
        <Notice>{sError}</Notice>
        <Button bBusy={bBusy} disabled={Number.isNaN(nDays)} onClick={() => run(() => onSave(nDays))} className="w-full">{t('save')}</Button>
      </div>
    </Modal>
  )
}

export default function SharePage() {
  const { t, sLang } = usePrefs()
  const { iShare } = useParams()
  const vNavigate = useNavigate()
  const { bBusy, sError, run, runLoad } = useAction()
  const [vShare, setShare] = useState(null)
  const [vOpen, setOpen] = useState(null) // { sName, vFile }
  const toast = useToast()
  const ask = useConfirm()
  useErrorToast(vShare ? sError : '')
  useMenuPlace('/shares', Boolean(sError && !vShare))

  const load = useCallback(async () => setShare(await apiFetch(`/shares/${iShare}`)), [iShare])
  useEffect(() => {
    runLoad(load)
  }, [load, runLoad])

  const refresh = useCallback(() => load().catch(() => {}), [load])
  useMarksDone(refresh)

  if (!vShare)
    return sError ? (
      <div className="card empty">
        <h1 className="text-xl font-semibold">{sError}</h1>
        <Link to="/shares" className="link">{t('shares')}</Link>
      </div>
    ) : null

  const sPath = `/shares/${vShare.Id}`
  const bLive = vShare.State === 'ACTIVE'
  const close = () => setOpen(null)
  const saveFile = async (pFile, pChange) => setShare(await apiPut(`${sPath}/files/${pFile.Id}`, { shown: pFile.Ticked, name: pFile.Name, ...pChange }))
  const toggle = (pFile) => run(async () => {
    await saveFile(pFile, { shown: !pFile.Ticked })
    toast.success(t(pFile.Shown ? 'nowHidden' : 'nowShown', { name: pFile.Name }))
  })
  const remove = async (pFile) => {
    if (await ask({ sTitle: t('takeOutAsk', { name: pFile.Name }), sBody: t('takeOutText'), sOk: t('takeOut'), bDanger: true })) run(async () => setShare(await apiPost(`${sPath}/files/${pFile.Id}/remove`)))
  }
  const saveMark = async (pFile, pText) => {
    vMarkErrors.delete(pFile.Id)
    setShare(await apiPut(`${sPath}/files/${pFile.Id}/mark`, { text: pText }))
    if (pText) needMarks()
  }
  const unmark = async (pFile) => {
    const sBody = `${t(vShare.Opened ? 'unmarkOpened' : 'unmarkNever', { n: vShare.Opened })} ${t('unmarkText')}`
    if (await ask({ sTitle: t('unmarkAsk', { name: pFile.Name }), sBody, sOk: t('unmark'), bDanger: true })) run(async () => (await saveMark(pFile, ''), toast.success(t('unmarked', { name: pFile.Name }))))
  }
  const remark = () => run(async () => {
    await runMarks({ iShare: vShare.Id, bRetry: true })
    await load()
  })
  const aNoMark = vShare.Files.filter((v) => v.Shown && v.Mark && !v.MarkReady && vMarkErrors.has(v.Id))
  const markItems = (v) => (v.Mark
    ? [{ sIcon: 'shield', sLabel: t('markEdit'), onPick: () => setOpen({ sName: 'mark', vFile: v }) }, { sIcon: 'eye', sLabel: t('unmark'), onPick: () => unmark(v) }]
    : v.CanMark ? [{ sIcon: 'shield', sLabel: t('markAdd'), onPick: () => setOpen({ sName: 'mark', vFile: v }) }] : [])
  const endNow = async () => {
    if (await ask({ sTitle: t('endNowAsk'), sBody: t('endNowText'), sOk: t('endNow'), bDanger: true })) run(async () => (setShare(await apiPost(`${sPath}/end`)), toast.success(t('linkEnded'))))
  }
  const trash = async () => {
    if (!(await ask({ sTitle: t('deleteLinkAsk'), sBody: t('deleteLinkText'), sOk: t('deleteLink'), bDanger: true }))) return
    run(async () => {
      await apiPost('/vault/trash', { kind: 'SHARE', id: vShare.Id })
      toast.success(t('trashed', { name: vShare.Title }))
      vNavigate('/shares', { replace: true })
    })
  }

  return (
    <>
      <BackTitle sTo="/shares" sToName={t('shares')}>{vShare.Title}</BackTitle>
      <div className="mt-2 flex flex-wrap gap-2">
        <span className={`pill ${bLive ? 'ok' : 'bad'}`}>{t(bLive ? 'tabLive' : vShare.State === 'ENDED' ? 'tabEnded' : 'deleted')}</span>
        {vShare.State !== 'DELETED' && <span className={`pill ${vShare.Expires ? '' : 'warn'}`}><Icon sName="clock" className="icon-sm" />{timeLeft(vShare, t, sLang)}</span>}
        <span className="pill mute"><Icon sName="eye" className="icon-sm" />{vShare.Opened ? t('openedTimes', { n: vShare.Opened, d: formatDate(vShare.LastOpen, sLang, true) }) : t('neverOpened')}</span>
      </div>
      <div className="file-view">
        <section className="card p-5">
          <h2 className="font-semibold">{t('whatVisible', { n: vShare.Files.filter((v) => v.Shown).length, m: vShare.Files.length })}</h2>
          <p className="text-sm text-muted">{t('tickLater')}</p>
          <ul className="share-files">
            {vShare.Files.map((v) => (
              <li key={v.Id} className={`item ${v.Shown ? 'picked' : 'faded-soft'}`}>
                <label className="share-row">
                  <input type="checkbox" className="big-check" checked={v.Shown} disabled={bBusy || v.Deleted} aria-label={t('canSee', { name: v.Name })} onChange={() => toggle(v)} />
                  <Thumb vItem={v} />
                  <span className="min-w-0 flex-1">
                    <span className="item-name">{v.Name}</span>
                    <span className="item-sub">
                      {[v.Path, formatBytes(v.Size, sLang), v.Views > 0 && t('viewedTimes', { n: v.Views }), v.Downloads > 0 && t('downTimes', { n: v.Downloads }), v.Mark && !v.Deleted && t(v.MarkReady ? 'markIs' : vMarkErrors.has(v.Id) ? 'markNot' : 'markSoon')].filter(Boolean).join(', ')}
                    </span>
                  </span>
                  {v.Deleted ? <span className="pill bad"><Icon sName="trash" className="icon-sm" />{t('srcDeleted')}</span> : <span className={`pill ${v.Shown ? (v.Sensitive ? 'warn' : '') : 'mute'}`}><Icon sName={v.Sensitive ? 'shield' : v.Shown ? 'eye' : 'eye-off'} className="icon-sm" />{t(v.Sensitive ? (v.Shown ? 'sensitiveShown' : 'sensitiveHidden') : v.Shown ? 'isShown' : 'isHidden')}</span>}
                </label>
                <PopMenu
                  fnButton={(vProps) => <IconButton sIcon="more" sLabel={`${t('options')}: ${v.Name}`} {...vProps} />}
                  aItems={[
                    { sIcon: 'edit', sLabel: t('rename'), onPick: () => setOpen({ sName: 'file', vFile: v }) },
                    ...markItems(v),
                    { sIcon: 'trash', sLabel: t('takeOut'), bDanger: true, onPick: () => remove(v) },
                  ]}
                />
              </li>
            ))}
          </ul>
          <div className="mt-4 space-y-3">
            {aNoMark.map((v) => <Notice key={v.Id}>{t('markFailed', { name: v.Name })} {t(vMarkErrors.get(v.Id))} <button type="button" className="link" disabled={bBusy} onClick={remark}>{t('retry')}</button></Notice>)}
            {vShare.Files.some((v) => v.Deleted) && <Notice>{t('srcDeletedHint')}</Notice>}
            <Notice sType="info">{t('addMoreHint')}</Notice>
          </div>
        </section>
        <aside className="space-y-4">
          {bLive ? <div className="card p-4"><h2 className="mb-3 font-semibold">{t('linkTitle')}</h2><ShareLink key={vShare.Expires} vShare={vShare} bNoTime /></div> : vShare.State === 'ENDED' && <Button className="w-full" onClick={() => setOpen({ sName: 'days' })}>{t('openAgain')}</Button>}
          <div className="card p-2">
            <h2 className="px-3 pb-1 pt-3 font-semibold">{t('manageTitle')}</h2>
            {vShare.State !== 'DELETED' && <button type="button" onClick={() => setOpen({ sName: 'days' })} className="menu-item"><Icon sName="clock" /> {t('changeTime')}</button>}
            <button type="button" onClick={() => setOpen({ sName: 'title' })} className="menu-item"><Icon sName="edit" /> {t('rename')}</button>
            {bLive && <button type="button" disabled={bBusy} onClick={endNow} className="menu-item"><Icon sName="lock" /> {t('endNow')}</button>}
            {bLive && <button type="button" disabled={bBusy} onClick={trash} className="menu-item danger"><Icon sName="trash" /> {t('deleteLink')}</button>}
          </div>
          {!bLive && <p className="text-sm text-muted">{t('inTrash')} <Link to="/trash" className="underline">{t('trash')}</Link></p>}
        </aside>
      </div>
      <AccessHistory iShare={vShare.Id} nOpened={vShare.Opened} />
      {vOpen?.sName === 'days' && <DaysDialog onClose={close} onSave={async (n) => (setShare(await apiPost(`${sPath}/days`, { days: n })), close())} />}
      {vOpen?.sName === 'title' && <NameDialog sTitle={t('rename')} sStart={vShare.Title} onClose={close} onSave={async (s) => (setShare(await apiPut(sPath, { title: s })), close())} />}
      {vOpen?.sName === 'mark' && <NameDialog sTitle={t(vOpen.vFile.Mark ? 'markEdit' : 'markAdd')} sLabel="markTextLabel" nMax={120} sStart={vOpen.vFile.Mark || markText(vShare, t, formatDate(new Date(), sLang))} onClose={close} onSave={async (s) => (await saveMark(vOpen.vFile, s), close())} />}
      {vOpen?.sName === 'file' && <NameDialog sTitle={t('rename')} sStart={vOpen.vFile.Name.slice(0, -vOpen.vFile.Ext.length - 1)} sExt={`.${vOpen.vFile.Ext}`} onClose={close} onSave={async (s) => (await saveFile(vOpen.vFile, { name: s }), close())} />}
    </>
  )
}
