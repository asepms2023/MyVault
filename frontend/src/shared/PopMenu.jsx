// Tombol yang membuka daftar pilihan. aItems: { sIcon, sLabel, onPick, bDanger, bChecked }
import { useState } from 'react'
import Icon from './Icon.jsx'
import usePop from './usePop.js'

export default function PopMenu({ aItems, fnButton, sClass = '' }) {
  const { bOpen, setOpen, vBox } = usePop()
  const [bUp, setUp] = useState(false)

  function toggle() {
    const { top: nTop, bottom: nBottom } = vBox.current.getBoundingClientRect()
    const nHigh = aItems.length * 48 + 24
    setUp(window.innerHeight - nBottom < nHigh && nTop > nHigh) // dekat tepi bawah layar: buka ke atas bila muat
    setOpen((b) => !b)
  }

  return (
    <div ref={vBox} className={`pop ${sClass}`}>
      {fnButton({ onClick: toggle, 'aria-haspopup': 'menu', 'aria-expanded': bOpen })}
      {bOpen && (
        <div role="menu" className={`pop-menu ${bUp ? 'up' : ''}`}>
          {aItems.map((v) => (
            <button key={v.sLabel} type="button" role={v.bChecked === undefined ? 'menuitem' : 'menuitemradio'} aria-checked={v.bChecked} className={`menu-item ${v.bDanger ? 'danger' : ''} ${v.sClass ?? ''}`} onClick={() => (setOpen(false), v.onPick())}>
              {v.sIcon && <Icon sName={v.sIcon} />}
              {v.sLabel}
              {v.bChecked && <Icon sName="check" className="icon-sm ml-auto" />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
