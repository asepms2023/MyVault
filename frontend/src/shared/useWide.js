// Layar laptop (cukup lebar untuk daftar dan dokumen berdampingan)?
import { useEffect, useState } from 'react'

const sWIDE = '(min-width: 1024px)'

export default function useWide() {
  const [bWide, setWide] = useState(() => window.matchMedia(sWIDE).matches)
  useEffect(() => {
    const vMedia = window.matchMedia(sWIDE)
    const change = () => setWide(vMedia.matches)
    vMedia.addEventListener('change', change)
    return () => vMedia.removeEventListener('change', change)
  }, [])
  return bWide
}
