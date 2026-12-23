// =========================
// SEMUA NOTIFIKASI: tandai dibaca, hapus satu, atau hapus semua dari bulan-bulan sebelumnya
// Dihapus otomatis setelah 30 hari.
// =========================
import { useEffect, useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import Modal from '../../shared/Modal.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Button, Notice } from '../../shared/ui.jsx'
import { noticePath, NoticeRow, NoticeTabs, Pager } from './NoticeParts.jsx'
import useNotices from './useNotices.js'

export default function NoticesPage() {
  const { t } = usePrefs()
  const vNavigate = useNavigate()
  const { loadCounts } = useOutletContext()
  const { vData, sTab, bBusy, sError, load, mark, remove } = useNotices(20, loadCounts)
  const [bAsk, setAsk] = useState(false)
  useEffect(() => {
    load('all', 1)
  }, [load])

  async function open(pItem) {
    if (!pItem.Read) await mark([pItem.Id])
    vNavigate(noticePath(pItem))
  }
  const { Items: aItems = [], Counts: vCounts = {} } = vData ?? {}
  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="title-page laptop-only">{t('notices')}</h1>
          <p className="mt-1 text-muted">{t('noticesHint')}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          {vCounts.new > 0 && <Button sKind="plain" disabled={bBusy} onClick={() => mark([])}>{t('readAll')}</Button>}
          {vCounts.old > 0 && <Button sKind="danger" disabled={bBusy} onClick={() => setAsk(true)}>{t('deleteOld', { n: vCounts.old })}</Button>}
        </div>
      </div>
      <div className="mt-4"><NoticeTabs sTab={sTab} vCounts={vCounts} onPick={(s) => load(s, 1)} /></div>
      <div className="mt-3"><Notice>{sError}</Notice></div>
      {vData && !aItems.length && <p className="py-12 text-center text-muted">{t(sTab === 'new' ? 'noNew' : 'noNotices')}</p>}
      {aItems.length > 0 && <ul className="card notices">{aItems.map((v) => <NoticeRow key={v.Id} vItem={v} onOpen={open} onMark={mark} onRemove={remove} />)}</ul>}
      {vData && <div className="mt-4 flex justify-center"><Pager nPage={vData.Page} nPages={vData.Pages} onPage={(n) => load(sTab, n)} /></div>}
      {bAsk && (
        <Modal sTitle={t('deleteOld', { n: vCounts.old })} onClose={() => setAsk(false)}>
          <p>{t('deleteOldText')}</p>
          <div className="mt-5 flex flex-wrap justify-end gap-3">
            <Button sKind="plain" onClick={() => setAsk(false)}>{t('cancel')}</Button>
            <Button sKind="danger" bBusy={bBusy} onClick={async () => (await remove({ old: true }), setAsk(false))}>{t('erase')}</Button>
          </div>
        </Modal>
      )}
    </>
  )
}
