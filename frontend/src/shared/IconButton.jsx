import Icon from './Icon.jsx'

export default function IconButton({ sIcon, sLabel, ...vProps }) {
  return (
    <button type="button" aria-label={sLabel} title={sLabel} {...vProps} className={`icon-btn ${vProps.className ?? ''}`}>
      <Icon sName={sIcon} />
    </button>
  )
}
