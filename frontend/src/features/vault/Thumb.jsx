// Gambar kecil (dibuka di browser) atau ikon jenis file
import { useEffect, useState } from 'react'
import Icon from '../../shared/Icon.jsx'
import FolderArt from './FolderArt.jsx'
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
  const sSpecial = { SHARE: 'share', WARRANTY: 'warranty', NOTICE: 'bell', ACTIVITY: 'activity' }[vItem.Type]
  if (bFolder && !sSpecial) return <span className="thumb thumb-folder"><FolderArt className="w-9" />{vItem.Shared && <span className="thumb-both"><Icon sName="users" className="icon-xs" /></span>}</span>
  if (sUrl) return <img src={sUrl} alt="" draggable={false} className="thumb" />
  return (
    <span aria-hidden="true" className={`thumb thumb-${bFolder ? 'plain' : (vTONES[vItem.Ext] ?? 'plain')}`}>
      <Icon sName={sSpecial ?? 'file'} className="thumb-icon" />
      {!bFolder && <span className="thumb-ext">{vItem.Ext}</span>}
    </span>
  )
}
