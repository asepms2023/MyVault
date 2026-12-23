// =========================
// EMAIL PEMBERITAHUAN: mana yang dikirim, mana yang dimatikan
// =========================
import { apiFetch } from '../../shared/api.service.js'
import { useAuth } from '../../shared/AuthContext.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Notice } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import Section from './Section.jsx'

const aROWS = [['SHAREREQ', 'mailAsk'], ['SHAREEND', 'mailEnd'], ['SHARELONG', 'mailLong'], ['DEVICE', 'mailDevice'], ['STORAGE', 'mailStorage'], ['BACKUP', 'mailBackup']]
const aALWAYS = ['mailCode', 'mailReset'] // tidak bisa dimatikan

export default function MailSection() {
  const { t } = usePrefs()
  const { vUser, setUser } = useAuth()
  const { bBusy, sError, run } = useAction()
  const save = (pMail, pOn) => run(async () => setUser(await apiFetch('/account/mails', { sMethod: 'PUT', vBody: { mail: pMail, on: pOn } })))
  return (
    <Section sTitle={t('mails')}>
      <p className="text-muted">{t('mailsHint', { email: vUser.EmailPrimary })}</p>
      <ul className="rows">
        {aROWS.map(([sMail, sKey]) => (
          <li key={sMail}>
            <label className="switch-row">
              <span className="min-w-0">
                <b className="font-semibold">{t(sKey)}</b>
                <span className="block text-sm text-muted">{t(`${sKey}Hint`)}</span>
              </span>
              <input type="checkbox" role="switch" className="switch" checked={vUser.Mails[sMail]} disabled={bBusy} onChange={(e) => save(sMail, e.target.checked)} />
            </label>
          </li>
        ))}
        {aALWAYS.map((sKey) => (
          <li key={sKey} className="switch-row">
            <span className="min-w-0">
              <b className="font-semibold">{t(sKey)}</b>
              <span className="block text-sm text-muted">{t(`${sKey}Hint`)}</span>
            </span>
            <span className="shrink-0 text-sm text-muted">{t('always')}</span>
          </li>
        ))}
      </ul>
      <Notice>{sError}</Notice>
    </Section>
  )
}
