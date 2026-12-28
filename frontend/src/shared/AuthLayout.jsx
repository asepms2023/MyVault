// =========================
// KERANGKA LAYAR MASUK: logo di panel kiri, formulir di kanan (HP: logo di atas formulir)
// bArt = langkah pertama: di HP logonya besar. Langkah berikutnya memakai logo kecil supaya isian langsung terlihat.
// =========================
import Logo from './Logo.jsx'
import StudioBadge from './StudioBadge.jsx'
import { LangToggle, ThemeToggle } from './Toggles.jsx'

export default function AuthLayout({ sTitle, sHint, bArt = false, children }) {
  return (
    <div className="auth">
      <div className="auth-side laptop-only"><Logo sKind="full" bDark /><StudioBadge className="on-dark" /></div>
      <div className="auth-form">
        <header className="auth-top"><ThemeToggle /><LangToggle /></header>
        <main className="auth-main">
          <div className="phone-only auth-logo"><Logo sKind={bArt ? 'full' : 'row'} /></div>
          <h1 className="title-page">{sTitle}</h1>
          {sHint && <p className="mt-1 text-muted">{sHint}</p>}
          <div className="mt-6 space-y-5">{children}</div>
        </main>
        <footer className="phone-only page-foot"><StudioBadge /></footer>
      </div>
    </div>
  )
}
