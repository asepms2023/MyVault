// =========================
// PAPAN KLIP BERKAS (salin / potong). Tetap ada saat pindah folder, hilang saat aplikasi dikunci.
// =========================
import { createContext, useContext, useMemo, useState } from 'react'

const ClipboardContext = createContext(null)

export function ClipboardProvider({ children }) {
  const [vClip, setClip] = useState(null) // { bCut, aRefs: [{ kind, id }], aItems: [kunci baris], bPrivate }
  const vValue = useMemo(() => ({ vClip, setClip }), [vClip])
  return <ClipboardContext.Provider value={vValue}>{children}</ClipboardContext.Provider>
}

// eslint-disable-next-line react/only-export-components
export const useClipboard = () => useContext(ClipboardContext)
