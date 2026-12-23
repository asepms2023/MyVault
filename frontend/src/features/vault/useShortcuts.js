// =========================
// PINTASAN KEYBOARD: Ctrl+A, Ctrl+C, Ctrl+X, Ctrl+V, Delete, Esc (Mac: Cmd)
// Tidak aktif saat mengetik di kolom isian, saat ada dialog, atau saat ada teks yang sedang disorot.
// Ctrl+V juga menerima file dari File Explorer dan tangkapan layar.
// =========================
import { useEffect, useRef } from 'react'

const isTyping = (pTarget) => pTarget instanceof Element && Boolean(pTarget.closest('input:not([type=checkbox]), textarea, select, [contenteditable]'))
const isBlocked = (e) => isTyping(e.target) || Boolean(document.querySelector('.modal, .drawer.open, .pop-menu, .col-pop'))
const hasText = () => String(window.getSelection() ?? '').length > 0

export default function useShortcuts(pActions) {
  const vNow = useRef(pActions)
  useEffect(() => {
    vNow.current = pActions
  })
  useEffect(() => {
    const key = (e) => {
      if (isBlocked(e)) return
      const v = vNow.current
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'a') {
        e.preventDefault()
        v.selectAll()
      } else if (e.key === 'Delete' || (e.key === 'Backspace' && e.metaKey)) v.remove()
      else if (e.key === 'Escape') v.clear()
    }
    // Memakai kejadian copy/cut/paste bawaan browser: papan klip komputer ikut terisi nama berkas,
    // sehingga file yang disalin sebelumnya dari File Explorer tidak ikut tertempel.
    const copy = (e) => {
      if (isBlocked(e) || hasText()) return
      const sNames = vNow.current.take(e.type === 'cut')
      if (!sNames) return
      e.preventDefault()
      e.clipboardData.setData('text/plain', sNames)
    }
    const paste = (e) => {
      if (isBlocked(e)) return
      const aFiles = [...(e.clipboardData?.files ?? [])]
      e.preventDefault()
      if (aFiles.length) vNow.current.pasteFiles(aFiles)
      else vNow.current.paste()
    }
    const aEvents = [['keydown', key], ['copy', copy], ['cut', copy], ['paste', paste]]
    aEvents.forEach(([s, fn]) => document.addEventListener(s, fn))
    return () => aEvents.forEach(([s, fn]) => document.removeEventListener(s, fn))
  }, [])
}
