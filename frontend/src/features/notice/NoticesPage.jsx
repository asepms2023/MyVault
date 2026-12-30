// =========================
// SEMUA NOTIFIKASI: tandai dibaca, hapus satu, beberapa yang dipilih, semua, atau semua dari bulan-bulan sebelumnya
// Dihapus otomatis setelah 30 hari.
// =========================
import { useEffect, useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import { useConfirm } from '../../shared/Confirm.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Button, Notice } from '../../shared/ui.jsx'
import { SelectionBar } from '../vault/ActionBars.jsx'
import { noticePath, NoticeRow, NoticeTabs, Pager } from './NoticeParts.jsx'
import useNotices from './useNotices.js'

export default function NoticesPage() {
  const { t } = usePrefs()
  const vNavigate = useNavigate()
  const { loadCounts } = useOutletContext()
  const { vData, sTab, bBusy, sError, load, mark, remove } = useNotices(20, loadCounts)
  const ask = useConfirm()
  const [aPicked, setPicked] = useState([])
  const [bEvery, setEvery] = useState(false) // semua isi tab, termasuk halaman lain
  useEffect(() => {
    load('all', 1)
  }, [load])

  async function open(pItem) {
    if (!pItem.Read) await mark([pItem.Id])
    vNavigate(noticePath(pItem))
  }
  const { Items: aItems = [], Counts: vCounts = {} } = vData ?? {}
  const removeOld = async () => {
    if (await ask({ sTitle: t('deleteOld', { n: vCounts.old }), sBody: t('deleteOldText'), sOk: t('erase'), bDanger: true })) remove({ old: true })
  }
  const nTotal = vCounts[sTab] ?? 0
  const aShown = aItems.map((v) => v.Id)
  const aNow = bEvery ? aShown : aPicked.filter((n) => aShown.includes(n)) // yang sudah tidak tampil tidak pernah ikut diproses
  const nPicked = bEvery ? nTotal : aNow.length
  const clear = () => (setPicked([]), setEvery(false))
  const show = (pTab, pPage) => (clear(), load(pTab, pPage))
  const pick = (pId) => (setEvery(false), setPicked(aNow.includes(pId) ? aNow.filter((n) => n !== pId) : [...aNow, pId]))
  const pickPage = () => (aNow.length === aShown.length ? clear() : setPicked(aShown))
  const removePicked = async () => {
    if (!(await ask({ sTitle: t('deletePicked', { n: nPicked }), sBody: t('deletePickedText'), sOk: t('erase'), bDanger: true }))) return
    await remove(bEvery ? { tab: sTab, upTo: vData.Top } : { ids: aNow })
    clear()
  }
  const readPicked = async () => {
    await mark(bEvery ? [] : aNow)
    clear()
  }
  const aActions = [
    ...(sTab === 'read' ? [] : [{ sIcon: 'check', sLabel: t('markRead'), onPick: readPicked }]),
    { sIcon: 'trash', sLabel: t('erase'), bDanger: true, onPick: removePicked },
  ]
  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="title-page">{t('notices')}</h1>
          <p className="mt-1 text-muted">{t('noticesHint')}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          {vCounts.new > 0 && <Button sKind="plain" disabled={bBusy} onClick={() => mark([])}>{t('readAll')}</Button>}
          {vCounts.old > 0 && <Button sKind="danger" disabled={bBusy} onClick={removeOld}>{t('deleteOld', { n: vCounts.old })}</Button>}
        </div>
      </div>
      <div className="mt-4"><NoticeTabs sTab={sTab} vCounts={vCounts} onPick={(s) => show(s, 1)} /></div>
      <div className="mt-3"><Notice>{sError}</Notice></div>
      {vData && !aItems.length && <p className="py-12 text-center text-muted">{t(sTab === 'new' ? 'noNew' : 'noNotices')}</p>}
      {aItems.length > 0 && (
        <div className="card notices">
          <label className="notice-all">
            <input type="checkbox" className="big-check" checked={aNow.length === aShown.length} ref={(e) => e && (e.indeterminate = aNow.length > 0 && aNow.length < aShown.length)} onChange={pickPage} />
            {t(vData.Pages > 1 ? 'pickThisPage' : 'pickEvery')}
          </label>
          <ul>{aItems.map((v) => <NoticeRow key={v.Id} vItem={v} onOpen={open} onMark={mark} onRemove={remove} bPicked={aNow.includes(v.Id)} onPick={pick} />)}</ul>
        </div>
      )}
      {nPicked > 0 && <SelectionBar nCount={nPicked} nAll={nTotal} onAll={() => setEvery(true)} onClear={clear} aActions={aActions} bBusy={bBusy} />}
      {vData && <div className="mt-4 flex justify-center"><Pager nPage={vData.Page} nPages={vData.Pages} onPage={(n) => show(sTab, n)} /></div>}
    </>
  )
}
