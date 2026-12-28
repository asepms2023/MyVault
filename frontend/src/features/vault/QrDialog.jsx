// =========================
// QR & LINK PRIBADI. Link hanya penunjuk: membukanya tetap butuh PIN atau password akun yang berhak.
// =========================
import QRCode from 'qrcode'
import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../../shared/AuthContext.jsx'
import { copyText } from '../../shared/copyText.js'
import Modal from '../../shared/Modal.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Button, Notice } from '../../shared/ui.jsx'
import { baseUrl } from '../share/shareText.js'
import { saveBlob } from './saveBlob.js'

const isLocal = (pUrl) => /^https?:\/\/(localhost|127\.|192\.168\.|10\.)/.test(pUrl)

export default function QrDialog({ vItem, onClose }) {
  const { t } = usePrefs()
  const vCanvas = useRef(null)
  const [bCopied, setCopied] = useState(false)
  const sBase = baseUrl(useAuth().vUser)
  const sLink = `${sBase}/o/${vItem.Link}`

  useEffect(() => {
    // Nama ditulis di bawah QR supaya jelas saat ditempel di barang
    const vDraw = vCanvas.current
    QRCode.toCanvas(document.createElement('canvas'), sLink, { width: 640, margin: 2, errorCorrectionLevel: 'M' }).then((vQr) => {
      vDraw.width = 640
      vDraw.height = 710
      const vCtx = vDraw.getContext('2d')
      vCtx.fillStyle = '#fff'
      vCtx.fillRect(0, 0, 640, 710)
      vCtx.drawImage(vQr, 0, 0, 640, 640)
      vCtx.fillStyle = '#0f172a'
      vCtx.font = '600 30px system-ui, sans-serif'
      vCtx.textAlign = 'center'
      let sName = vItem.Name
      while (vCtx.measureText(sName).width > 580) sName = `${sName.replace(/…$/, '').slice(0, -1)}…`
      vCtx.fillText(sName, 320, 668)
    })
  }, [sLink, vItem.Name])

  async function copy() {
    await copyText(sLink)
    setCopied(true)
  }

  return (
    <Modal sTitle={t('qrLink')} onClose={onClose}>
      <canvas ref={vCanvas} aria-label={`QR ${vItem.Name}`} role="img" className="qr" />
      <p className="qr-link">{sLink}</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Button onClick={copy}>{t(bCopied ? 'copied' : 'copyLink')}</Button>
        <Button sKind="plain" onClick={() => vCanvas.current.toBlob((b) => saveBlob(b, `QR ${vItem.Name}.png`))}>{t('saveQr')}</Button>
      </div>
      <p className="mt-4 text-sm text-muted">{t('qrHint')}</p>
      {isLocal(sBase) && <div className="mt-3"><Notice sType="info">{t('qrTemp')}</Notice></div>}
    </Modal>
  )
}
