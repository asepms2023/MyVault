// Angka lonceng dan menu Dibagikan. Dicek saat pindah halaman, saat tab dibuka lagi, dan tiap menit selama dipakai.
import { useCallback, useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { apiFetch } from '../../shared/api.service.js'
import { readLocal } from '../../shared/storage.js'

const nEVERY_MS = 60 * 1000

export default function useCounts() {
  const { pathname } = useLocation()
  const [vCounts, setCounts] = useState({ Unread: 0, Requests: 0 })
  const load = useCallback(() => apiFetch('/notices/count').then(setCounts, () => {}), [])
  useEffect(() => {
    load()
  }, [load, pathname])
  useEffect(() => {
    // Layar yang ditinggal tidak ikut mengecek, supaya sesi di server tetap habis pada waktunya
    const used = () => Date.now() - Number(readLocal('MYV_ACTIVE_AT') || 0) < nEVERY_MS
    const tick = () => document.visibilityState === 'visible' && used() && load()
    const iTimer = setInterval(tick, nEVERY_MS)
    window.addEventListener('focus', tick)
    window.addEventListener('notices-changed', load) // notifikasi dipulihkan atau dihapus lewat Sampah
    return () => {
      clearInterval(iTimer)
      window.removeEventListener('focus', tick)
      window.removeEventListener('notices-changed', load)
    }
  }, [load])
  return { ...vCounts, load }
}
