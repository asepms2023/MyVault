// Pilihan tampilan berkas: daftar atau kotak. Diingat per perangkat (HP boleh kotak, laptop boleh daftar).
import Icon from '../../shared/Icon.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { readLocal, writeLocal } from '../../shared/storage.js'

const sKEY = 'MYV_VIEW'
const aVIEWS = [['GRID', 'grid', 'viewGrid'], ['LIST', 'menu', 'viewList']]

export const savedView = () => (readLocal(sKEY) === 'GRID' ? 'GRID' : 'LIST')

export default function ViewToggle({ sView, setView }) {
  const { t } = usePrefs()
  return (
    <div role="group" aria-label={t('viewAs')} className="seg view-toggle">
      {aVIEWS.map(([s, sIcon, sLabel]) => (
        <button key={s} type="button" aria-pressed={sView === s} aria-label={t(sLabel)} title={t(sLabel)} onClick={() => (writeLocal(sKEY, s), setView(s))}>
          <Icon sName={sIcon} />
        </button>
      ))}
    </div>
  )
}
