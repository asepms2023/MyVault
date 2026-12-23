// =========================
// LONCENG: 3 notifikasi per halaman, supaya tidak pernah menutupi layar. Selengkapnya di halaman Notifikasi.
// =========================
import { useNavigate } from 'react-router-dom'
import Icon from '../../shared/Icon.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { TextButton } from '../../shared/ui.jsx'
import usePop from '../../shared/usePop.js'
import { noticePath, NoticeRow, NoticeTabs, Pager } from './NoticeParts.jsx'
import useNotices from './useNotices.js'

const nROWS = 3

export default function NoticeBell({ nUnread, onChanged }) {
  const { t } = usePrefs()
  const vNavigate = useNavigate()
  const { bOpen, setOpen, vBox } = usePop()
  const { vData, sTab, sError, load, mark } = useNotices(nROWS, onChanged)

  function toggle() {
    if (!bOpen) load('all', 1)
    setOpen((b) => !b)
  }
  function open(pItem) {
    if (!pItem.Read) mark([pItem.Id])
    setOpen(false)
    vNavigate(noticePath(pItem))
  }

  return (
    <div ref={vBox} className="bell">
      <button type="button" aria-label={nUnread ? t('noticesNew', { n: nUnread }) : t('notices')} title={t('notices')} aria-expanded={bOpen} onClick={toggle} className={`icon-btn ${bOpen ? 'active' : ''}`}>
        <Icon sName="bell" />
        {nUnread > 0 && <span className="bell-count">{nUnread > 9 ? '9+' : nUnread}</span>}
      </button>
      {bOpen && (
        <section aria-label={t('notices')} className="bell-pop">
          <div className="bell-head">
            <h2 className="flex-1 font-semibold">{t('notices')}</h2>
            {vData?.Counts.new > 0 && <TextButton onClick={() => mark([])}>{t('readAll')}</TextButton>}
          </div>
          <NoticeTabs sTab={sTab} vCounts={vData?.Counts} onPick={(s) => load(s, 1)} />
          {sError && <p className="bell-empty">{sError}</p>}
          {vData && !vData.Items.length && <p className="bell-empty">{t(sTab === 'new' ? 'noNew' : 'noNotices')}</p>}
          <ul className="bell-list">{vData?.Items.map((v) => <NoticeRow key={v.Id} vItem={v} onOpen={open} onMark={mark} />)}</ul>
          <div className="bell-foot">
            <TextButton onClick={() => (setOpen(false), vNavigate('/notices'))}>{t('seeAll')}</TextButton>
            {vData && <Pager nPage={vData.Page} nPages={vData.Pages} onPage={(n) => load(sTab, n)} />}
          </div>
        </section>
      )}
    </div>
  )
}
