// Gambar kecil (dibuka di browser) atau ikon jenis file
import { useEffect, useState } from 'react'
import Icon from '../../shared/Icon.jsx'
import { fetchDecrypted } from './vaultCrypto.js'

const vTONES = { pdf: 'red', doc: 'blue', docx: 'blue', xls: 'green', xlsx: 'green', csv: 'green', ppt: 'gold', pptx: 'gold' }

export default function Thumb({ vItem, bFolder }) {
  const [sUrl, setUrl] = useState('')
  const { Url: sSource, Key: sKey } = vItem.Thumb ?? {}
  const sObject = sSource?.split('?')[0] // tanda tangan berubah tiap dimuat ulang, gambarnya tetap sama
  useEffect(() => {
    if (!sSource) return undefined
    let bGone = false
    let sBlob = ''
    fetchDecrypted(sSource, sKey, 'image/jpeg').then(
      (vBlob) => {
        if (bGone) return
        sBlob = URL.createObjectURL(vBlob)
        setUrl(sBlob)
      },
      () => {},
    )
    return () => {
      bGone = true
      URL.revokeObjectURL(sBlob)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sObject])
  if (sUrl) return <img src={sUrl} alt="" draggable={false} className="thumb" />
  return (
    <span aria-hidden="true" className={`thumb ${bFolder ? 'thumb-folder' : `thumb-${vTONES[vItem.Ext] ?? 'plain'}`}`}>
      <Icon sName={bFolder ? (vItem.Type === 'SHARE' ? 'share' : vItem.Shared ? 'users' : 'folder') : 'file'} className="thumb-icon" />
      {!bFolder && <span className="thumb-ext">{vItem.Ext}</span>}
    </span>
  )
}
