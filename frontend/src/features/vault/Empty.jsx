// Keadaan kosong: ikon folder dari logo + penjelasan singkat
import FolderArt from './FolderArt.jsx'

export default function Empty({ sTitle, sNote, children }) {
  return (
    <div className="card empty">
      <FolderArt />
      <p className="mt-5 text-lg font-semibold">{sTitle}</p>
      {sNote && <p className="mt-1 max-w-sm text-muted">{sNote}</p>}
      {children}
    </div>
  )
}
