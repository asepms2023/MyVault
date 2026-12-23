// =========================
// NAMA SAMA DI SATU FOLDER (huruf besar dan kecil dianggap sama)
// =========================
import { apiFetch } from '../../shared/api.service.js'

const same = (a, b) => a.toLowerCase() === b.toLowerCase()
export const findSame = (pList, pName, pExceptId) => pList.find((v) => same(v.Name, pName) && v.Id !== pExceptId)

// "KTP.jpg" -> "KTP (1).jpg", memakai angka terkecil yang belum dipakai
export function nextName(pList, pName, pFolder) {
  const nDot = pFolder ? -1 : pName.lastIndexOf('.')
  const [sBase, sExt] = nDot < 0 ? [pName, ''] : [pName.slice(0, nDot), pName.slice(nDot)]
  let n = 1
  while (findSame(pList, `${sBase} (${n})${sExt}`)) n += 1
  return `${sBase} (${n})${sExt}`
}

export const loadNames = ({ iFolder, sSpace }) => apiFetch(`/vault/names?${iFolder ? `folder=${iFolder}` : `space=${sSpace}`}`)

// Dipakai sebelum menyalin atau memindahkan. Hasil: daftar berkas yang tetap diproses, beserta pilihannya
export async function settleNames(pRefs, pTarget, pCopy, pAsk) {
  const vNames = await loadNames(pTarget)
  const isHere = (v) => v.folderId === pTarget.iFolder && v.shared === (pTarget.sSpace === 'shared')
  const aOut = []
  for (const [i, vRef] of pRefs.entries()) {
    const bFolder = vRef.kind === 'FOLDER'
    const aList = vNames[bFolder ? 'Folders' : 'Files']
    const vOld = isHere(vRef) ? null : findSame(aList, vRef.name, vRef.id)
    const sChoice = vOld ? await pAsk({ sMode: pCopy ? 'copy' : 'move', bFolder, vOld, vNew: vRef, sKeepName: nextName(aList, vRef.name, bFolder), bMore: i < pRefs.length - 1 }) : 'keep'
    if (sChoice === 'skip') continue
    aOut.push({ ...vRef, conflict: sChoice === 'replace' ? 'replace' : 'keep' })
    aList.push({ Name: vOld && sChoice === 'keep' ? nextName(aList, vRef.name, bFolder) : vRef.name })
  }
  return aOut
}
