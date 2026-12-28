// File sendiri di tab baru (/view/nomor)
import { useParams } from 'react-router-dom'
import LockWarning from '../../shared/LockWarning.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import useAction from '../../shared/useAction.js'
import { download } from './saveBlob.js'
import useFile from './useFile.js'
import Viewer from './Viewer.jsx'

export default function ViewerPage() {
  const { t } = usePrefs()
  const { iFile } = useParams()
  const { sError, runLoad } = useAction()
  const { vFile, vBlob, bFailed } = useFile(iFile, runLoad)
  return (
    <>
      <LockWarning />
      <Viewer vFile={vFile} vBlob={vBlob} sBack={vFile?.WarrantyId ? `/warranty/${vFile.WarrantyId}` : `/file/${iFile}`} sError={sError || (bFailed ? t('openFailed') : '')} onDownload={() => download(vBlob, vFile)} />
    </>
  )
}
