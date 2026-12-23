// =========================
// SATU LINK: isi yang terlihat, waktu, nama, dan hapus. Perubahan di sini tidak menyentuh file aslinya.
// =========================
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { apiFetch, apiPost, apiPut } from '../../shared/api.service.js'
import { formatBytes, formatDate } from '../../shared/format.js'
import Icon from '../../shared/Icon.jsx'
import Modal from '../../shared/Modal.jsx'
import PopMenu from '../../shared/PopMenu.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { IconButton } from '../../shared/Toggles.jsx'
import { Button, Field, Notice, TextButton } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import Thumb from '../vault/Thumb.jsx'
import DaysPicker from './DaysPicker.jsx'
import ShareLink from './ShareLink.jsx'
import { timeLeft } from './shareText.js'

function NameDialog({ sTitle, sStart, sExt = '', onSave, onClose }) {
  const { t } = usePrefs()
  const { bBusy, sError, run } = useAction()
  const [sName, setName] = useState(sStart)
  return (
    <Modal sTitle={sTitle} onClose={onClose}>
      <form onSubmit={(e) => (e.preventDefault(), run(() => onSave(sName + sExt)))} className="space-y-5">
        <Field sLabel={t('colName')} autoFocus maxLength={160} value={sName} onChange={(e) => setName(e.target.value)} required />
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
  const [sDone, setDone] = useState('')

  const load = useCallback(async () => setShare(await apiFetch(`/shares/${iShare}`)), [iShare])
  useEffect(() => {
    runLoad(load)
  }, [load, runLoad])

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
  const saveFile = async (pFile, pChange) => setShare(await apiPut(`${sPath}/files/${pFile.Id}`, { shown: pFile.Shown, name: pFile.Name, ...pChange }))
  const toggle = (pFile) => run(async () => {
    await saveFile(pFile, { shown: !pFile.Shown })
    setDone(t(pFile.Shown ? 'nowHidden' : 'nowShown', { name: pFile.Name }))
  })
  const remove = (pFile) => run(async () => setShare(await apiPost(`${sPath}/files/${pFile.Id}/remove`)))
  const trash = () => run(async () => {
    await apiPost('/vault/trash', { kind: 'SHARE', id: vShare.Id })
    vNavigate('/shares', { replace: true })
  })

  return (
    <>
      <nav className="crumbs"><Link to="/shares">{t('shares')}</Link></nav>
      <h1 className="title-page break-words">{vShare.Title}</h1>
      <div className="mt-2 flex flex-wrap gap-2">
        <span className={`pill ${bLive ? 'ok' : 'bad'}`}>{t(bLive ? 'tabLive' : vShare.State === 'ENDED' ? 'tabEnded' : 'deleted')}</span>
        {vShare.State !== 'DELETED' && <span className={`pill ${vShare.Expires ? '' : 'warn'}`}><Icon sName="clock" className="icon-sm" />{timeLeft(vShare, t, sLang)}</span>}
        <span className="pill mute"><Icon sName="eye" className="icon-sm" />{vShare.Opened ? t('openedTimes', { n: vShare.Opened, d: formatDate(vShare.LastOpen, sLang, true) }) : t('neverOpened')}</span>
      </div>
      <div className="mt-3 space-y-3">
        <Notice>{sError}</Notice>
        {sDone && <Notice sType="ok">{sDone}</Notice>}
      </div>
      <div className="file-view">
        <section className="card p-5">
          <h2 className="font-semibold">{t('whatVisible', { n: vShare.Files.filter((v) => v.Shown).length, m: vShare.Files.length })}</h2>
          <p className="text-sm text-muted">{t('tickLater')}</p>
          <ul className="share-files">
            {vShare.Files.map((v) => (
              <li key={v.Id} className={`item ${v.Shown ? 'picked' : 'faded-soft'}`}>
                <label className="share-row">
                  <input type="checkbox" className="big-check" checked={v.Shown} disabled={bBusy} aria-label={t('canSee', { name: v.Name })} onChange={() => toggle(v)} />
                  <Thumb vItem={v} />
                  <span className="min-w-0 flex-1">
                    <span className="item-name">{v.Name}</span>
                    <span className="item-sub">
                      {[v.Path, formatBytes(v.Size, sLang), v.Views > 0 && t('viewedTimes', { n: v.Views }), v.Downloads > 0 && t('downTimes', { n: v.Downloads })].filter(Boolean).join(', ')}
                    </span>
                  </span>
                  <span className={`pill ${v.Shown ? (v.Sensitive ? 'warn' : '') : 'mute'}`}><Icon sName={v.Sensitive ? 'shield' : v.Shown ? 'eye' : 'eye-off'} className="icon-sm" />{t(v.Sensitive ? (v.Shown ? 'sensitiveShown' : 'sensitiveHidden') : v.Shown ? 'isShown' : 'isHidden')}</span>
                </label>
                <PopMenu
                  fnButton={(vProps) => <IconButton sIcon="more" sLabel={`${t('options')}: ${v.Name}`} {...vProps} />}
                  aItems={[
                    { sIcon: 'edit', sLabel: t('rename'), onPick: () => setOpen({ sName: 'file', vFile: v }) },
                    { sIcon: 'trash', sLabel: t('takeOut'), bDanger: true, onPick: () => remove(v) },
                  ]}
                />
              </li>
            ))}
          </ul>
          <div className="mt-4"><Notice sType="info">{t('addMoreHint')}</Notice></div>
        </section>
        <aside className="space-y-4">
          {bLive ? <div className="card p-4"><h2 className="mb-3 font-semibold">{t('linkTitle')}</h2><ShareLink key={vShare.Expires} vShare={vShare} bNoTime /></div> : vShare.State === 'ENDED' && <Button className="w-full" onClick={() => setOpen({ sName: 'days' })}>{t('openAgain')}</Button>}
          <div className="card p-2">
            <h2 className="px-3 pb-1 pt-3 font-semibold">{t('manageTitle')}</h2>
            {vShare.State !== 'DELETED' && <button type="button" onClick={() => setOpen({ sName: 'days' })} className="menu-item"><Icon sName="clock" /> {t('changeTime')}</button>}
            <button type="button" onClick={() => setOpen({ sName: 'title' })} className="menu-item"><Icon sName="edit" /> {t('rename')}</button>
            {bLive && <button type="button" disabled={bBusy} onClick={() => setOpen({ sName: 'end' })} className="menu-item"><Icon sName="lock" /> {t('endNow')}</button>}
            {bLive && <button type="button" disabled={bBusy} onClick={() => setOpen({ sName: 'trash' })} className="menu-item danger"><Icon sName="trash" /> {t('deleteLink')}</button>}
          </div>
          {!bLive && <p className="text-sm text-muted">{t('inTrash')} <Link to="/trash" className="underline">{t('trash')}</Link></p>}
        </aside>
      </div>
      {vOpen?.sName === 'days' && <DaysDialog onClose={close} onSave={async (n) => (setShare(await apiPost(`${sPath}/days`, { days: n })), close())} />}
      {vOpen?.sName === 'title' && <NameDialog sTitle={t('rename')} sStart={vShare.Title} onClose={close} onSave={async (s) => (setShare(await apiPut(sPath, { title: s })), close())} />}
      {vOpen?.sName === 'file' && <NameDialog sTitle={t('rename')} sStart={vOpen.vFile.Name.slice(0, -vOpen.vFile.Ext.length - 1)} sExt={`.${vOpen.vFile.Ext}`} onClose={close} onSave={async (s) => (await saveFile(vOpen.vFile, { name: s }), close())} />}
      {vOpen?.sName === 'end' && (
        <Modal sTitle={t('endNowAsk')} onClose={close}>
          <p>{t('endNowText')}</p>
          <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
            <TextButton onClick={close}>{t('cancel')}</TextButton>
            <Button bBusy={bBusy} onClick={() => run(async () => (setShare(await apiPost(`${sPath}/end`)), close()))}>{t('endNow')}</Button>
          </div>
        </Modal>
      )}
      {vOpen?.sName === 'trash' && (
        <Modal sTitle={t('deleteLinkAsk')} onClose={close}>
          <p>{t('deleteLinkText')}</p>
          <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
            <TextButton onClick={close}>{t('cancel')}</TextButton>
            <Button sKind="danger" bBusy={bBusy} onClick={trash}>{t('deleteLink')}</Button>
          </div>
        </Modal>
      )}
    </>
  )
}
