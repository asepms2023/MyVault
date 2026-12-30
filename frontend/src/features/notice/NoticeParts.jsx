// Bagian yang dipakai bersama oleh lonceng dan halaman Notifikasi: tab, baris, dan tombol halaman
import { formatDay, timeAgo } from '../../shared/format.js'
import { formatEnd } from '../warranty/warrantyDates.js'
import Icon from '../../shared/Icon.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import IconButton from '../../shared/IconButton.jsx'

const toShare = (v) => `/shares/${v.RefId}`
const vKINDS = {
  SHARE_FIRST: ['eye', toShare],
  SHARE_OPENED: ['eye', toShare],
  SHARE_DOWNLOADED: ['download', toShare],
  SHARE_ASKED: ['share', () => '/shares'],
  SHARE_ENDING: ['clock', toShare],
  SHARE_ENDED: ['clock', toShare],
  WARRANTY: ['warranty', (v) => `/warranty/${v.RefId}`],
  DEVICE: ['devices', () => '/settings/devices'],
  STORAGE: ['storage', () => '/settings/storage'],
  BACKUP_FAILED: ['warning', () => '/settings/storage'],
  BACKUP_RESTORED: ['restore', () => '/shared'],
  PARTNER_TRASHED: ['trash', () => '/trash'],
}

// eslint-disable-next-line react/only-export-components
export const noticePath = (pItem) => vKINDS[pItem.Kind]?.[1](pItem) ?? '/'

export function NoticeTabs({ sTab, vCounts, onPick }) {
  const { t } = usePrefs()
  return (
    <div className="seg tabs">
      {[['all', 'nAll'], ['new', 'nNew'], ['read', 'nRead']].map(([sKey, sLabel]) => (
        <button key={sKey} type="button" aria-pressed={sTab === sKey} onClick={() => onPick(sKey)}>{t(sLabel)} <span className="chip-count">({vCounts?.[sKey] ?? 0})</span></button>
      ))}
    </div>
  )
}

export function NoticeRow({ vItem, onOpen, onMark, onRemove, bPicked, onPick }) {
  const { t, sLang } = usePrefs()
  const bMany = vItem.Kind === 'PARTNER_TRASHED' && vItem.Count > 1
  const sKey = bMany ? 'nPARTNER_TRASHED_MANY' : vItem.Kind === 'SHARE_DOWNLOADED' && !vItem.Item ? 'nSHARE_DOWNLOADED_ALL' : `n${vItem.Kind}`
  const sMark = t(vItem.Read ? 'markNew' : 'markRead')
  return (
    <li className={vItem.Read ? '' : 'new'}>
      {onPick && <label className="notice-pick"><input type="checkbox" className="big-check" aria-label={t('pickNotice')} checked={bPicked} onChange={() => onPick(vItem.Id)} /></label>}
      <button type="button" onClick={() => onOpen(vItem)} className="bell-item">
        <span className="bell-icon"><Icon sName={vKINDS[vItem.Kind]?.[0] ?? 'bell'} /></span>
        <span className="min-w-0 flex-1 break-words">
          {t(sKey, { name: vItem.Kind === 'BACKUP_RESTORED' ? formatDay(vItem.Name, sLang) : vItem.Name, item: vItem.Kind === 'WARRANTY' ? formatEnd(vItem.Item, sLang) : vItem.Item, by: vItem.By || t('someone'), n: vItem.Count })}{vItem.Count > 1 && !bMany && ` ${t('nTimes', { n: vItem.Count })}`}
          <small>{timeAgo(vItem.At, sLang)}</small>
        </span>
      </button>
      <button type="button" aria-label={sMark} title={sMark} onClick={() => onMark([vItem.Id], !vItem.Read)} className="bell-dot"><span /></button>
      {onRemove && <IconButton sIcon="trash" sLabel={t('noticeDelete')} onClick={() => onRemove({ ids: [vItem.Id] })} />}
    </li>
  )
}

export function Pager({ nPage, nPages, onPage }) {
  const { t } = usePrefs()
  if (nPages <= 1) return null
  return (
    <span className="pager">
      <IconButton sIcon="left" sLabel={t('prevPage')} disabled={nPage <= 1} onClick={() => onPage(nPage - 1)} />
      <span className="tabular-nums">{nPage} / {nPages}</span>
      <IconButton sIcon="right" sLabel={t('nextPage')} disabled={nPage >= nPages} onClick={() => onPage(nPage + 1)} />
    </span>
  )
}
