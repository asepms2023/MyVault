// Ikon tab browser mengikuti warna aksen (ikon di Home Screen HP tetap memakai file di folder public)
import sLogo from '../assets/brand/logo.svg?raw'

export function paintFavicon(pVars) {
  const sSvg = sLogo.replace(/var\((--[\w-]+)[^)]*\)/g, (_, sName) => pVars[sName])
  document.querySelector('link[rel="icon"]')?.setAttribute('href', `data:image/svg+xml,${encodeURIComponent(sSvg)}`)
}
