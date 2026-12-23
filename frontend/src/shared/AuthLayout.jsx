// =========================
// KERANGKA LAYAR MASUK: ilustrasi di kiri, formulir di kanan (HP: formulir saja)
// =========================
import Logo from './Logo.jsx'
import { usePrefs } from './PrefsContext.jsx'
import SafeArt from './SafeArt.jsx'
import { LangToggle, ThemeToggle } from './Toggles.jsx'

export default function AuthLayout({ sTitle, bArt = false, children }) {
  const { t } = usePrefs()
  return (
    <div className="auth screen">
      <header className="nav-row w-full">
        <span className="nav-brand"><Logo /> MyVault</span>
        <span className="nav-right">
          <ThemeToggle />
          <LangToggle />
        </span>
      </header>
      <main className="auth-main">
        <div className="card auth-card">
          <div className="auth-side">
            <SafeArt />
            <p>{t('tagline')}</p>
          </div>
          <div className="auth-form">
            {bArt && <SafeArt className="auth-art-phone" />}
            <h1 className="title-page mb-6">{sTitle}</h1>
            <div className="space-y-5">{children}</div>
          </div>
        </div>
      </main>
    </div>
  )
}
