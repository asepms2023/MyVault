// Hitung mundur 30 detik sebelum terkunci otomatis
import { useAuth } from './AuthContext.jsx'
import { usePrefs } from './PrefsContext.jsx'

export default function LockWarning() {
  const { t } = usePrefs()
  const { nWarn, markActive } = useAuth()
  if (nWarn <= 0) return null
  return (
    <div role="alert" className="lock-warning">
      <span className="tabular-nums">{t('lockingIn', { n: nWarn })}</span>
      <button type="button" onClick={() => markActive(true)} className="btn btn-primary">{t('stay')}</button>
    </div>
  )
}
