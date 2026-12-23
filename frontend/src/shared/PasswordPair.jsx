// Password baru + ulangi, dengan daftar syarat yang berubah saat diketik
import Icon from './Icon.jsx'
import { usePrefs } from './PrefsContext.jsx'
import { passwordChecks } from './passwordPolicy.js'
import { Field } from './ui.jsx'

export default function PasswordPair({ sLabel, sNew, setNew, sRepeat, setRepeat }) {
  const { t } = usePrefs()
  return (
    <>
      <div>
        <Field sLabel={sLabel} type="password" autoComplete="new-password" value={sNew} onChange={(e) => setNew(e.target.value)} required />
        <ul className="mt-1 text-sm">
          {Object.entries(passwordChecks(sNew)).map(([sKey, bOk]) => (
            <li key={sKey} className={`flex items-center gap-2 py-0.5 ${bOk ? 'text-success' : 'text-muted'}`}>
              {bOk ? <Icon sName="check" className="icon-sm" /> : <span className="mx-1.5 h-1 w-1 shrink-0 rounded-full bg-muted" />}
              {t(sKey)}
            </li>
          ))}
        </ul>
      </div>
      <Field
        sLabel={t('confirmPassword')}
        type="password"
        autoComplete="new-password"
        value={sRepeat}
        onChange={(e) => setRepeat(e.target.value)}
        sHint={sRepeat && sRepeat !== sNew ? t('notMatch') : ''}
        required
      />
    </>
  )
}
