// Link siap dikirim: salin link, salin pesan, lihat sebagai penerima
import { useState } from 'react'
import Icon from '../../shared/Icon.jsx'
import { copyText } from '../../shared/copyText.js'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Button, Notice } from '../../shared/ui.jsx'
import { shareLink, shareMessage, timeLeft } from './shareText.js'

const bLOCAL = /^(localhost|127\.|192\.168\.|10\.)/.test(window.location.hostname)

export default function ShareLink({ vShare, bNoTime }) {
  const { t, sLang } = usePrefs()
  const [sCopied, setCopied] = useState('')
  const sLink = shareLink(vShare.Token)
  const copy = async (pKey, pText) => {
    await copyText(pText)
    setCopied(pKey)
  }
  return (
    <div>
      {!bNoTime && <p><span className={`pill ${vShare.Expires ? '' : 'warn'}`}><Icon sName="clock" className="icon-sm" />{timeLeft(vShare, t, sLang)}</span></p>}
      <p className="link-box">{sLink}</p>
      <div className="copy-row">
        <Button className="copy" onClick={() => copy('link', sLink)}>{t(sCopied === 'link' ? 'copied' : 'copyLink')}</Button>
        <Button sKind="plain" onClick={() => copy('text', shareMessage(vShare, t, sLang))}>{t(sCopied === 'text' ? 'copied' : 'copyMessage')}</Button>
      </div>
      <a href={`/s/${vShare.Token}`} target="_blank" rel="noopener" className="link inline-flex items-center gap-2"><Icon sName="external" /> {t('seeAsGuest')}</a>
      {bLOCAL && <div className="mt-3"><Notice sType="info">{t('localLink')}</Notice></div>}
    </div>
  )
}
