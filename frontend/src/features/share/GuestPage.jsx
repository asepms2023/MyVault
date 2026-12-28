// =========================
// HALAMAN PENERIMA (/s/token dan /s/token/kode), tanpa akun
// - Laptop : daftar di kiri, dokumen langsung tampil di kanan
// - HP     : daftar, lalu dokumen layar penuh. Satu file langsung ditampilkan.
// =========================
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { safeAccent } from '../../shared/accent.js'
import { apiFetch } from '../../shared/api.service.js'
import { formatBytes, formatDate } from '../../shared/format.js'
import Icon from '../../shared/Icon.jsx'
import Logo from '../../shared/Logo.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import StudioBadge from '../../shared/StudioBadge.jsx'
import { LangToggle, ThemeToggle } from '../../shared/Toggles.jsx'
import { Button, Notice } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import useWide from '../../shared/useWide.js'
import Thumb from '../vault/Thumb.jsx'
import GuestEnded from './GuestEnded.jsx'
import GuestFile from './GuestFile.jsx'
import { downloadAll } from './zipFiles.js'

const nMAX_ZIP = 200_000_000 // HP bisa kehabisan memori di atas ini

function FileList({ sToken, aFiles, sNow }) {
  const { sLang } = usePrefs()
  const aPaths = [...new Set(aFiles.map((v) => v.Path))]
  return aPaths.map((sPath) => (
    <section key={sPath} className="mt-4">
      {sPath && <h2 className="flex items-center gap-2 text-sm font-semibold text-muted"><Icon sName="folder" className="icon-sm" /> {sPath}</h2>}
      <ul className="card items">
        {aFiles.filter((v) => v.Path === sPath).map((v) => (
          <li key={v.Code} className={`item ${v.Code === sNow ? 'picked' : ''}`}>
            <Link to={`/s/${sToken}/${v.Code}`} aria-current={v.Code === sNow ? 'page' : undefined} className="share-row">
              <Thumb vItem={v} />
              <span className="min-w-0 flex-1"><span className="item-name">{v.Name}</span><span className="item-sub">{formatBytes(v.Size, sLang)}</span></span>
              <Icon sName="right" className="icon-sm text-muted" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  ))
}

export default function GuestPage() {
  const { t, sLang, setGuestAccent } = usePrefs()
  const { sToken, sCode } = useParams()
  const vNavigate = useNavigate()
  const bWide = useWide()
  const { sError, runLoad } = useAction()
  const { bBusy, sError: sZipError, run } = useAction()
  const [vData, setData] = useState(null)
  const [nStep, setStep] = useState(0)
  const load = useCallback(() => runLoad(async () => setData(await apiFetch(`/open/${encodeURIComponent(sToken)}`))), [runLoad, sToken])
  useEffect(() => {
    load()
  }, [load])
  // Memakai warna pengirim. Bila pengirim mematikannya: warna bawaan simpanaa.
  useEffect(() => {
    if (vData) setGuestAccent(safeAccent(vData.Accent))
    return () => setGuestAccent(null)
  }, [vData, setGuestAccent])
  useEffect(() => {
    document.title = vData?.Title ?? 'simpanaa'
    return () => {
      document.title = 'simpanaa'
    }
  }, [vData])

  const aFiles = vData?.Files ?? []
  const nBytes = aFiles.reduce((n, v) => n + v.Size, 0)
  const vNow = aFiles.find((v) => v.Code === sCode) ?? (bWide || aFiles.length === 1 ? aFiles[0] : null)
  const gone = () => {
    vNavigate(`/s/${sToken}`, { replace: true })
    load()
  }
  const zip = () => run(async () => {
    try {
      await downloadAll(sToken, aFiles, vData.Title, setStep)
    } catch (vErr) {
      if (vErr.nHttp === 404 || vErr.nHttp === 410) load()
      throw vErr
    } finally {
      setStep(0)
    }
  })

  // HP: dokumen memakai seluruh layar
  if (!bWide && vNow) return <GuestFile key={vNow.Code} sToken={sToken} vItem={vNow} sBack={aFiles.length > 1 ? `/s/${sToken}` : ''} onGone={gone} />

  const vInfo = vData?.State === 'ACTIVE' && (
    <>
      <h1 className="guest-title">{vData.Title}</h1>
      <p className="text-muted">{t('guestBy', { name: vData.By })} {vData.Expires && t('guestUntil', { d: formatDate(vData.Expires, sLang) })}</p>
    </>
  )
  return (
    <div className="screen guest-screen">
      <header className="nav"><div className={`nav-row ${vNow ? 'guest-nav' : ''}`}>
        <Logo />
        <span className="nav-right"><span className="phone-only"><LangToggle bCompact /></span><span className="laptop-only"><LangToggle /></span><ThemeToggle /></span>
      </div></header>
      <main className={`page ${vNow ? 'guest-split' : 'guest'}`}>
        {sError && !vData && (
          <div className="card empty">
            <h1 className="text-xl font-semibold">{sError}</h1>
            <p className="mt-1 max-w-sm text-muted">{t('guestMissing')}</p>
          </div>
        )}
        {vData?.State === 'ENDED' && <GuestEnded sToken={sToken} sAsk={vData.Ask} onAsked={load} />}
        {vInfo && (
          <div className="guest-side">
            {vInfo}
            {aFiles.length > 0 ? <FileList sToken={sToken} aFiles={aFiles} sNow={vNow?.Code} /> : <p className="py-8 text-muted">{t('guestNothing')}</p>}
            {aFiles.length > 1 && nBytes <= nMAX_ZIP && (
              <Button sKind="plain" disabled={bBusy} className="mt-4 flex w-full items-center justify-center gap-2" onClick={zip}>
                <Icon sName="download" /> {nStep ? t('zipStep', { n: nStep, m: aFiles.length }) : t('zipAll', { s: formatBytes(nBytes, sLang) })}
              </Button>
            )}
            <div className="mt-3"><Notice>{sZipError}</Notice></div>
          </div>
        )}
        {vNow && <div className="guest-doc"><GuestFile key={vNow.Code} sToken={sToken} vItem={vNow} onGone={gone} /></div>}
      </main>
      <footer className="guest-foot">
        <p className="guest-tag">{t('brandLine')}</p>
        <StudioBadge />
        {vData?.State === 'ACTIVE' && <p className="mt-2">{t('guestNote')}</p>}
      </footer>
    </div>
  )
}
