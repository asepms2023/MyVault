// =========================
// JENDELA DIALOG. Tutup: X, ketuk latar, atau Esc.
// =========================
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { usePrefs } from './PrefsContext.jsx'
import { IconButton } from './Toggles.jsx'

export default function Modal({ sTitle, sKicker, sClass = '', onClose, children }) {
  const { t } = usePrefs()
  const vBox = useRef(null)
  const fnClose = useRef(onClose)
  fnClose.current = onClose
  useEffect(() => {
    // Dialog bertumpuk: Esc hanya menutup yang paling atas
    const key = (e) => e.key === 'Escape' && [...document.querySelectorAll('.modal')].pop() === vBox.current && fnClose.current()
    const vBack = document.activeElement
    window.addEventListener('keydown', key)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', key)
      document.body.style.overflow = ''
      vBack?.focus?.()
    }
  }, [])
  return createPortal(
    <div ref={vBox} className="modal" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={sTitle} className={`modal-box ${sClass}`}>
        <div className="modal-head">
          <div className="min-w-0">
            {sKicker && <p className="modal-kicker">{sKicker}</p>}
            <h2 className="modal-title">{sTitle}</h2>
          </div>
          <IconButton sIcon="close" sLabel={t('close')} onClick={onClose} />
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}
