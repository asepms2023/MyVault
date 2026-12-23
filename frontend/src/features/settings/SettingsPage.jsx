// =========================
// PENGATURAN: menu di kiri, isi di kanan (HP: menunya ada di laci)
// =========================
import { Navigate, useParams } from 'react-router-dom'
import { apiPut } from '../../shared/api.service.js'
import { useAuth } from '../../shared/AuthContext.jsx'
import { aSETTINGS_MENU } from '../../shared/menu.js'
import MenuList from '../../shared/MenuList.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Notice, Segmented } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import useSavePrefs from '../../shared/useSavePrefs.js'
import AccentPicker from './AccentPicker.jsx'
import DevicesSection from './DevicesSection.jsx'
import EmailSection from './EmailSection.jsx'
import MailSection from './MailSection.jsx'
import ProfileSection from './ProfileSection.jsx'
import SecuritySection from './SecuritySection.jsx'
import StorageSection from './StorageSection.jsx'
import Section from './Section.jsx'

function AppearanceSection() {
  const { t, sLang, sTheme } = usePrefs()
  const { save, sError } = useSavePrefs()
  const { vUser, setUser } = useAuth()
  const { bBusy, sError: sColorError, run } = useAction()
  return (
    <Section sTitle={t('appearance')}>
      <Segmented sLabel={t('theme')} aOptions={[['LIGHT', t('light')], ['DARK', t('dark')]]} sValue={sTheme} onChange={(s) => save({ theme: s })} />
      <Segmented sLabel={t('language')} aOptions={[['ID', 'Indonesia'], ['EN', 'English']]} sValue={sLang} onChange={(s) => save({ lang: s })} />
      <AccentPicker onSave={save} />
      <label className="switch-row">
        <span className="min-w-0">
          <b className="font-semibold">{t('shareColor')}</b>
          <span className="block text-sm text-muted">{t('shareColorHint')}</span>
        </span>
        <input type="checkbox" role="switch" className="switch" checked={vUser.ShareColor} disabled={bBusy} onChange={(e) => run(async () => setUser(await apiPut('/account/share-color', { on: e.target.checked })))} />
      </label>
      <Notice>{sError || sColorError}</Notice>
    </Section>
  )
}

const vPAGES = {
  appearance: <AppearanceSection />,
  devices: <DevicesSection />,
  profile: <ProfileSection />,
  email: <EmailSection />,
  notifications: <MailSection />,
  security: <SecuritySection />,
  storage: <StorageSection />,
}

export default function SettingsPage() {
  const { t } = usePrefs()
  const { sTab = 'appearance' } = useParams()
  if (!vPAGES[sTab]) return <Navigate to="/settings" replace />
  return (
    <>
      <h1 className="title-page laptop-only">{t('settings')}</h1>
      <div className="settings">
        <nav aria-label={t('settings')} className="laptop-only">
          <MenuList aItems={aSETTINGS_MENU} />
        </nav>
        {vPAGES[sTab]}
      </div>
    </>
  )
}
