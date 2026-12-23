import { NavLink } from 'react-router-dom'
import Icon from './Icon.jsx'
import { usePrefs } from './PrefsContext.jsx'

export default function MenuList({ aItems, vBadges = {} }) {
  const { t } = usePrefs()
  return aItems.map((v) => (
    <NavLink key={v.sPath} to={v.sPath} end className="menu-item">
      <Icon sName={v.sIcon} />
      {t(v.sLabel)}
      {vBadges[v.sPath] > 0 && <span className="badge ml-auto">{vBadges[v.sPath]}</span>}
    </NavLink>
  ))
}
