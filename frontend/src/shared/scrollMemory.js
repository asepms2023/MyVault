// Posisi gulir diingat per alamat. Isi halaman dimuat belakangan, jadi dicoba beberapa kali sampai tingginya cukup (maks. 3 detik).
import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { readSticky, writeSticky } from './sticky.js'

export default function useScrollMemory() {
  const { pathname } = useLocation()
  useEffect(() => {
    const sKey = `scroll:${pathname}`
    const nTop = readSticky(sKey, 0)
    let iSave = 0
    let iTry = 0
    let nTry = 0
    let bReady = !nTop
    const tick = () => {
      if (document.documentElement.scrollHeight - window.innerHeight >= nTop - 4 || ++nTry >= 30) {
        window.scrollTo(0, nTop)
        bReady = true
      } else iTry = setTimeout(tick, 100)
    }
    const save = () => {
      if (!bReady) return
      clearTimeout(iSave)
      iSave = setTimeout(() => writeSticky(sKey, Math.round(window.scrollY)), 150)
    }
    // Pengguna sudah menggulir sendiri: jangan ditarik kembali
    const stop = () => {
      clearTimeout(iTry)
      bReady = true
    }
    if (nTop) iTry = setTimeout(tick, 30)
    else window.scrollTo(0, 0)
    window.addEventListener('scroll', save, { passive: true })
    window.addEventListener('wheel', stop, { passive: true })
    window.addEventListener('touchmove', stop, { passive: true })
    return () => {
      clearTimeout(iSave)
      clearTimeout(iTry)
      window.removeEventListener('scroll', save)
      window.removeEventListener('wheel', stop)
      window.removeEventListener('touchmove', stop)
    }
  }, [pathname])
}
