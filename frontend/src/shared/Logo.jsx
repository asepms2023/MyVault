import sLogo from '../assets/brand/logo.svg?raw'
import SvgImage from './SvgImage.jsx'

export default function Logo({ className = 'logo' }) {
  return <SvgImage sSvg={sLogo} className={className} />
}
