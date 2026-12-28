// =========================
// PENGATURAN: menu di kiri, isi di kanan (HP: menunya ada di Lainnya)
// =========================
import { Navigate, useParams } from 'react-router-dom'
import { useMenuPlace } from '../../shared/menuMemory.js'
import { aSETTINGS_MENU } from '../../shared/menu.js'
import MenuList from '../../shared/MenuList.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import AppearanceSection from './AppearanceSection.jsx'
import DevicesSection from './DevicesSection.jsx'
import EmailSection from './EmailSection.jsx'
import NotifySection from './NotifySection.jsx'
import ProfileSection from './ProfileSection.jsx'
import SecuritySection from './SecuritySection.jsx'
import StorageSection from './StorageSection.jsx'

const vPAGES = {
  appearance: <AppearanceSection />,
  devices: <DevicesSection />,
  profile: <ProfileSection />,
  email: <EmailSection />,
  notifications: <NotifySection />,
  security: <SecuritySection />,
  storage: <StorageSection />,
}

export default function SettingsPage() {
  const { t } = usePrefs()
  const { sTab = 'appearance' } = useParams()
  useMenuPlace('/settings')
  if (!vPAGES[sTab]) return <Navigate to="/settings" replace />
  return (
    <>
      <h1 className="title-page">{t('settings')}</h1>
      <div className="settings">
        <nav aria-label={t('settings')} className="laptop-only">
          <MenuList aItems={aSETTINGS_MENU} />
        </nav>
        {vPAGES[sTab]}
      </div>
    </>
  )
}
