// Seluruh halaman menerima file & folder yang diseret dari komputer
import { useEffect, useRef, useState } from 'react'

export default function useDropZone(pOnDrop) {
  const [bOver, setOver] = useState(false)
  const fnDrop = useRef(pOnDrop)
  fnDrop.current = pOnDrop
  useEffect(() => {
    let nDepth = 0
    const isFiles = (e) => e.dataTransfer?.types.includes('Files')
    const enter = (e) => {
      if (!isFiles(e)) return
      nDepth += 1
      setOver(true)
    }
    const leave = (e) => {
      if (!isFiles(e)) return
      nDepth -= 1
      if (nDepth <= 0) setOver(false)
    }
    const over = (e) => isFiles(e) && e.preventDefault()
    const drop = (e) => {
      if (!isFiles(e)) return
      e.preventDefault() // tanpa ini browser membuka file tersebut dan meninggalkan simpanaa
      nDepth = 0
      setOver(false)
      if (!document.querySelector('.modal')) fnDrop.current(e.dataTransfer)
    }
    const aEvents = [['dragenter', enter], ['dragleave', leave], ['dragover', over], ['drop', drop]]
    aEvents.forEach(([s, fn]) => window.addEventListener(s, fn))
    return () => aEvents.forEach(([s, fn]) => window.removeEventListener(s, fn))
  }, [])
  return bOver
}
