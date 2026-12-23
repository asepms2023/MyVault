import { apiPost } from '../../shared/api.service.js'

// Simpan data ke perangkat (unduh)
export function saveBlob(pBlob, pName) {
  const sUrl = URL.createObjectURL(pBlob)
  const vLink = document.createElement('a')
  vLink.href = sUrl
  vLink.download = pName
  document.body.appendChild(vLink)
  vLink.click()
  vLink.remove()
  setTimeout(() => URL.revokeObjectURL(sUrl), 60000)
}

export function download(pBlob, pFile) {
  saveBlob(pBlob, pFile.Name)
  apiPost(`/vault/files/${pFile.Id}/downloaded`).catch(() => {})
}
