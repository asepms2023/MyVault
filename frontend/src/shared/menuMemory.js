// Tempat terakhir yang dibuka di tiap menu, mis. folder di Berkas. Menekan menu yang sedang aktif kembali ke halaman utamanya.
import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { readSticky, writeSticky } from './sticky.js'

const keyOf = (pRoot) => `menu:${pRoot}`

export function menuTarget(pRoot, pActive) {
  return pActive ? pRoot : readSticky(keyOf(pRoot), pRoot)
}

// Dipanggil halaman yang tahu ia milik menu mana. bLost = halamannya sudah tidak ada, jangan dibuka lagi.
export function useMenuPlace(pRoot, bLost = false) {
  const { pathname } = useLocation()
  useEffect(() => {
    if (pRoot) writeSticky(keyOf(pRoot), bLost ? null : pathname)
    if (pRoot) window.dispatchEvent(new CustomEvent('menu-place', { detail: pRoot }))
  }, [pRoot, bLost, pathname])
}

// Menu yang harus terlihat aktif untuk alamat ini
export function rootOf(pPath, pPlace) {
  if (/^\/(folder|file)\//.test(pPath)) return pPlace === '/shared' ? '/shared' : '/'
  if (pPath.startsWith('/settings')) return '/settings'
  return `/${pPath.split('/')[1]}`
}
