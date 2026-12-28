// =========================
// TAMPILAN: tema dan warna aksen (terlihat langsung, tersimpan setelah menekan Simpan), bahasa, warna halaman penerima
// Warna yang membuat tulisan putih sulit dibaca tidak bisa disimpan.
// =========================
import { useEffect, useRef, useState } from 'react'
import { apiPut } from '../../shared/api.service.js'
import { isHex, sDEFAULT_ACCENT, whiteContrast, nMIN_CONTRAST } from '../../shared/accent.js'
import { useAuth } from '../../shared/AuthContext.jsx'
import Icon from '../../shared/Icon.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { useToast } from '../../shared/Toast.jsx'
import { LangToggle } from '../../shared/Toggles.jsx'
import { Button, Notice } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import AccentPicker from './AccentPicker.jsx'
import Section from './Section.jsx'

export default function AppearanceSection() {
  const { t, sLang, sTheme, sAccent, applyPrefs } = usePrefs()
  const { vUser, setUser } = useAuth()
  const toast = useToast()
  const { bBusy, sError, run } = useAction()
  const [sHex, setHex] = useState(sAccent)
  const vSaved = { theme: vUser.Theme, accent: vUser.Accent }
  const bGood = isHex(sHex) && whiteContrast(sHex) >= nMIN_CONTRAST
  const bChanged = sTheme !== vSaved.theme || sHex.toUpperCase() !== vSaved.accent

  // Dicoba langsung di layar; dikembalikan bila halaman ditinggalkan tanpa menyimpan
  const vBack = useRef(null)
  vBack.current = () => applyPrefs({ ...vSaved, lang: sLang })
  useEffect(() => () => vBack.current(), [])
  const show = (pChange) => applyPrefs({ theme: sTheme, lang: sLang, accent: bGood ? sHex : sAccent, ...pChange })
  const color = (pHex) => {
    setHex(pHex)
    if (whiteContrast(pHex) >= nMIN_CONTRAST) show({ accent: pHex })
  }
  const save = () => run(async () => {
    setUser(await apiPut('/account/preferences', { theme: sTheme, lang: sLang, accent: sHex }))
    toast.success(t('saved'))
  })
  const cancel = () => {
    setHex(vSaved.accent)
    vBack.current()
  }
  return (
    <Section sTitle={t('appearance')} sHint={t('appearanceHint')}>
      <fieldset>
        <legend className="font-medium">{t('theme')}</legend>
        <div className="theme-pick">
          {[['LIGHT', 'light', 'sun'], ['DARK', 'dark', 'moon']].map(([s, sKey, sIcon]) => <button key={s} type="button" aria-pressed={sTheme === s} onClick={() => show({ theme: s })}><Icon sName={sIcon} /> {t(sKey)}</button>)}
        </div>
      </fieldset>
      <div>
        <p className="mb-1.5 font-medium">{t('language')}</p>
        <LangToggle />
      </div>
      <AccentPicker sHex={sHex} onChange={color} />
      <Notice>{sError}</Notice>
      <div className="flex flex-wrap gap-2.5">
        <Button bBusy={bBusy} disabled={!bChanged || !bGood} onClick={save}>{t('save')}</Button>
        <Button sKind="plain" disabled={!bChanged} onClick={cancel}>{t('cancel')}</Button>
        <Button sKind="plain" className="btn-icon sm:ml-auto" disabled={sHex.toUpperCase() === sDEFAULT_ACCENT} onClick={() => color(sDEFAULT_ACCENT)}><Icon sName="restore" /> {t('resetColor')}</Button>
      </div>
      <label className="switch-row border-t border-line pt-5">
        <span className="min-w-0">
          <b className="font-semibold">{t('shareColor')}</b>
          <span className="block text-sm text-muted">{t('shareColorHint')}</span>
        </span>
        <input type="checkbox" role="switch" className="switch" checked={vUser.ShareColor} disabled={bBusy} onChange={(e) => run(async () => (setUser(await apiPut('/account/share-color', { on: e.target.checked })), toast.success(t('saved'))))} />
      </label>
    </Section>
  )
}
