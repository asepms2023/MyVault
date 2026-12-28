// Tombol yang membuka daftar pilihan. aItems: { sIcon, sLabel, onPick, bDanger, bChecked }
import { useLayoutEffect, useRef, useState } from 'react'
import Icon from './Icon.jsx'
import usePop from './usePop.js'

const nWIDE = 248 // lebar .pop-menu

export default function PopMenu({ aItems, fnButton, sClass = '' }) {
  const { bOpen, setOpen, vBox } = usePop()
  const [nTop, setTop] = useState(null)
  const vMenu = useRef(null)
  const [nLeft, setLeft] = useState(null)

  function toggle() {
    const { left: nX, right: nRight } = vBox.current.getBoundingClientRect()
    setLeft(nRight < nWIDE + 8 ? Math.min(0, window.innerWidth - nWIDE - 8 - nX) : null) // dekat tepi kiri: digeser supaya tidak terpotong
    setTop(null)
    setOpen((b) => !b)
  }

  // Dibuka ke bawah; bila tidak muat ke atas; bila keduanya tidak muat digeser. Tidak pernah tertutup menu bawah di HP.
  useLayoutEffect(() => {
    if (!bOpen) return
    const vButton = vBox.current.getBoundingClientRect()
    const nHigh = vMenu.current.offsetHeight
    const nFloor = window.innerHeight - (document.querySelector('.bottom-nav')?.offsetHeight ?? 0) - 24
    if (vButton.bottom + 4 + nHigh <= nFloor) return
    const bFits = vButton.top - 4 - nHigh >= 64
    setTop(bFits ? -nHigh - 4 : Math.max(64, nFloor - nHigh) - vButton.top)
  }, [bOpen, vBox])

  return (
    <div ref={vBox} className={`pop ${sClass}`}>
      {fnButton({ onClick: toggle, 'aria-haspopup': 'menu', 'aria-expanded': bOpen })}
      {bOpen && (
        <div ref={vMenu} role="menu" className="pop-menu" style={{ ...(nLeft !== null && { left: nLeft, right: 'auto' }), ...(nTop !== null && { top: nTop }) }}>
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
