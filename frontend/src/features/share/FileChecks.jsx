// Centang file yang boleh dilihat penerima
import { formatBytes } from '../../shared/format.js'
import Icon from '../../shared/Icon.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Notice } from '../../shared/ui.jsx'
import Thumb from '../vault/Thumb.jsx'

export default function FileChecks({ aFiles, aShown, setShown, bMark }) {
  const { t, sLang } = usePrefs()
  const aSensitive = aFiles.filter((v) => v.Sensitive && aShown.includes(v.Id))
  const toggle = (pId) => setShown((a) => (a.includes(pId) ? a.filter((n) => n !== pId) : [...a, pId]))
  return (
    <fieldset>
      <legend className="font-medium">{t('whatVisible', { n: aShown.length, m: aFiles.length })}</legend>
      <p className="text-sm text-muted">{t('whatVisibleHint')}</p>
      <ul className="checks">
        {aFiles.map((v) => {
          const bShown = aShown.includes(v.Id)
          return (
            <li key={v.Id}>
              <label>
                <input type="checkbox" className="big-check" checked={bShown} onChange={() => toggle(v.Id)} />
                <Thumb vItem={v} />
                <span className="min-w-0 flex-1 break-words">
                  {v.Name}
                  <small className="block text-muted">{v.Path && `${v.Path}, `}{formatBytes(v.Size, sLang)}</small>
                </span>
                {v.Sensitive && <span className={`pill ${bShown ? 'warn' : ''}`}><Icon sName="shield" className="icon-sm" />{t(bShown ? 'sensitive' : 'sensitiveHidden')}</span>}
              </label>
            </li>
          )
        })}
      </ul>
      {!bMark && aSensitive.length > 0 && <div className="mt-3"><Notice>{t('sensitiveWarn', { names: aSensitive.map((v) => v.Name).join(', ') })}</Notice></div>}
    </fieldset>
  )
}
