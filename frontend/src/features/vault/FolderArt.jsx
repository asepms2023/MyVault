// Folder hijau dari logo. Warnanya tetap, tidak mengikuti warna aksen.
import sFolder from '../../assets/illustrations/folder.svg'

export default function FolderArt({ className = 'folder-art' }) {
  return <img src={sFolder} alt="" draggable={false} className={className} />
}
