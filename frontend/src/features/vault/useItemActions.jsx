// Dialog & tindakan untuk satu berkas; dipakai halaman daftar dan halaman file
import { useState } from 'react'
import { EditDialog, MoveDialog } from './ItemDialogs.jsx'
import QrDialog from './QrDialog.jsx'

export default function useItemActions({ onTrash, onChanged }) {
  const [vOpen, setOpen] = useState(null)
  const close = () => setOpen(null)
  const done = (pResult) => (close(), onChanged(pResult))
  const { sName, vItem, bFolder } = vOpen ?? {}
  return {
    act: (pName, pItem, pFolder) => (pName === 'trash' ? onTrash(pItem, pFolder) : setOpen({ sName: pName, vItem: pItem, bFolder: pFolder })),
    vDialog: (
      <>
        {sName === 'qr' && <QrDialog vItem={vItem} onClose={close} />}
        {sName === 'edit' && <EditDialog vItem={vItem} bFolder={bFolder} onClose={close} onDone={() => done()} />}
        {sName === 'move' && <MoveDialog aRows={[{ vItem, bFolder }]} onClose={close} onDone={done} />}
      </>
    ),
  }
}
