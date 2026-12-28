// =========================
// PENJAGA HALAMAN
// Layar masuk/PIN ditampilkan DI ALAMAT YANG SAMA, sehingga link dari QR tetap terbuka setelah masuk.
// =========================
import { Outlet } from 'react-router-dom'
import LoginPage from '../features/auth/LoginPage.jsx'
import TrustPage from '../features/auth/TrustPage.jsx'
import UnlockPage from '../features/auth/UnlockPage.jsx'
import { useAuth } from './AuthContext.jsx'
import AuthLayout from './AuthLayout.jsx'
import { usePrefs } from './PrefsContext.jsx'
import { Button, Notice } from './ui.jsx'

export default function RequireAuth() {
  const { t } = usePrefs()
  const { vAuth, bAskTrust, refresh } = useAuth()
  if (!vAuth) return <div aria-busy="true" className="screen" />
  if (vAuth.State === 'ERROR')
    return (
      <AuthLayout sTitle="simpanaa">
        <Notice>{t('noServer')}</Notice>
        <Button onClick={refresh}>{t('retry')}</Button>
      </AuthLayout>
    )
  if (vAuth.State === 'LOCKED') return <UnlockPage />
  if (vAuth.State !== 'ACTIVE') return <LoginPage />
  return bAskTrust ? <TrustPage /> : <Outlet />
}
