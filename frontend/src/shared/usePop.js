// Kotak kecil yang terbuka di bawah tombol: menutup saat klik di luar atau tombol Esc
import { useEffect, useRef, useState } from 'react'

export default function usePop() {
  const [bOpen, setOpen] = useState(false)
  const vBox = useRef(null)
  useEffect(() => {
    if (!bOpen) return undefined
    const away = (e) => !vBox.current?.contains(e.target) && setOpen(false)
    const key = (e) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      vBox.current?.querySelector('button')?.focus()
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', key)
    }
  }, [bOpen])
  return { bOpen, setOpen, vBox }
}
