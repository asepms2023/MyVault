// =========================
// SATU BARIS BERKAS: buka, menu pilihan, kotak centang, bisa diseret ke folder lain (laptop)
// =========================
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { formatBytes, formatDate } from '../../shared/format.js'
import Icon from '../../shared/Icon.jsx'
import PopMenu from '../../shared/PopMenu.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import IconButton from '../../shared/IconButton.jsx'
import { kindOf } from './fileColumns.js'
import Thumb from './Thumb.jsx'

export const sDRAG = 'application/x-myvault'

export default function ItemRow({ vItem, bFolder, bPicked, bPicking, bFaded, onPick, getDrag, onAction, onDropItems }) {
  const { t, sLang } = usePrefs()
  const [bOver, setOver] = useState(false)
  const act = (pName) => () => onAction(pName, vItem, bFolder)

  const sSize = bFolder ? t('nItems', { n: vItem.Count ?? 0 }) : formatBytes(vItem.Size, sLang)
  const aInfo = [vItem.Shared && t('by', { name: vItem.Owner }), vItem.Where !== undefined && (vItem.Where || t(vItem.Shared ? 'titleShared' : 'titleMine'))].filter(Boolean)
  const vTag = <span className="tag"><Icon sName="shield" className="icon-sm" />{t('sensitive')}</span>

  const vDrop = bFolder && {
    onDragOver: (e) => {
      if (!e.dataTransfer.types.includes(sDRAG)) return
      e.preventDefault()
      setOver(true)
    },
    onDragLeave: () => setOver(false),
    onDrop: (e) => {
      setOver(false)
      const sData = e.dataTransfer.getData(sDRAG)
      if (!sData) return
      e.preventDefault()
      const aFrom = JSON.parse(sData).filter((v) => !(v.kind === 'FOLDER' && v.id === vItem.Id))
      if (aFrom.length) onDropItems(aFrom, vItem)
    },
  }

  return (
    <li
      className={`item ${bFolder ? 'is-folder' : ''} ${bOver ? 'over' : ''} ${bPicked ? 'picked' : ''} ${bPicking ? 'picking' : ''} ${bFaded ? 'faded' : ''}`}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(sDRAG, JSON.stringify(getDrag()))
        e.dataTransfer.effectAllowed = 'move'
      }}
      {...vDrop}
    >
      <label className="item-check">
        <input type="checkbox" checked={bPicked} aria-label={t('selectItem', { name: vItem.Name })} onChange={(e) => onPick(e.nativeEvent.shiftKey)} />
      </label>
      <Link
        to={`/${bFolder ? 'folder' : 'file'}/${vItem.Id}`}
        draggable={false}
        className="item-link"
        onClick={(e) => {
          // Ctrl/Shift+klik memilih; di HP, setelah mulai memilih, ketukan ikut memilih
          const bPhonePick = bPicking && window.matchMedia('(max-width: 1023px)').matches
          if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !bPhonePick) return
          e.preventDefault()
          onPick(e.shiftKey)
        }}
      >
        <span className="item-main">
          <Thumb vItem={vItem} bFolder={bFolder} />
          <span className="item-text">
            <span className="item-name" title={vItem.Name}>{vItem.Name}</span>
            <span className="item-sub">
              <span className="phone-inline">
                {vItem.Sensitive && vTag}
                {sSize}, {formatDate(vItem.Updated, sLang)}
              </span>
              {aInfo.length > 0 && <span className="item-info">{aInfo.join(', ')}</span>}
            </span>
          </span>
        </span>
        <span className="cell">{t(`type${kindOf({ vItem, bFolder })}`)}</span>
        <span className="cell">{sSize}</span>
        <span className="cell">{formatDate(vItem.Updated, sLang)}</span>
        <span className="cell">{vItem.Sensitive && vTag}</span>
      </Link>
      <span className="row-share"><IconButton sIcon="share" sLabel={`${t('share')}: ${vItem.Name}`} onClick={act('share')} /></span>
      <PopMenu
        fnButton={(vProps) => <IconButton sIcon="more" sLabel={`${t('options')}: ${vItem.Name}`} {...vProps} />}
        aItems={[
          { sIcon: 'select', sLabel: t('select'), onPick: () => onPick(false) },
          ...(bFolder ? [] : [{ sIcon: 'external', sLabel: t('openTab'), onPick: () => window.open(`/view/${vItem.Id}`, '_blank', 'noopener') }]),
          { sIcon: 'share', sLabel: t('share'), onPick: act('share') },
          { sIcon: 'qr', sLabel: t('qrLink'), onPick: act('qr') },
          { sIcon: 'edit', sLabel: t('edit'), onPick: act('edit') },
          { sIcon: 'copy', sLabel: t('copy'), onPick: act('copy') },
          { sIcon: 'move', sLabel: t('move'), onPick: act('move') },
          { sIcon: 'trash', sLabel: t('toTrash'), onPick: act('trash'), bDanger: true },
        ]}
      />
    </li>
  )
}
