// =========================
// MEMBUKA FILE OFFICE (zip berisi XML) di browser. Isi file tidak dikirim ke mana pun.
// Ukuran setelah dibuka dibatasi, supaya zip bom tidak menghabiskan memori. DOMParser tidak memuat entitas dari luar.
// =========================
import { strFromU8, unzipSync } from 'fflate'

const nMAX_TOTAL = 120e6
const nMAX_XML = 40e6

export class TooBig extends Error {}

// Untuk pembaca lain yang tidak punya batas sendiri (Word): dihitung dari daftar isi, tanpa membuka apa pun
export async function checkZip(pBlob) {
  let nTotal = 0
  unzipSync(new Uint8Array(await pBlob.arrayBuffer()), { filter: (v) => ((nTotal += v.originalSize), false) })
  if (nTotal > nMAX_TOTAL) throw new TooBig('fileTooBig')
}

export async function openZip(pBlob, pWanted) {
  const aBytes = new Uint8Array(await pBlob.arrayBuffer())
  let nTotal = 0
  const vFiles = unzipSync(aBytes, {
    filter: (v) => {
      if (!pWanted.test(v.name)) return false
      nTotal += v.originalSize
      if (nTotal > nMAX_TOTAL || (/\.(xml|rels)$/.test(v.name) && v.originalSize > nMAX_XML)) throw new TooBig('fileTooBig')
      return true
    },
  })
  const xml = (pName) => {
    if (!vFiles[pName]) return null
    const vDoc = new DOMParser().parseFromString(strFromU8(vFiles[pName]), 'application/xml')
    if (vDoc.getElementsByTagName('parsererror').length) throw new Error('rusak')
    return vDoc
  }
  // Relasi: id -> alamat file di dalam zip
  const rels = (pName) => {
    const sDir = pName.slice(0, pName.lastIndexOf('/'))
    const vDoc = xml(`${sDir}/_rels/${pName.split('/').pop()}.rels`)
    const vOut = {}
    for (const v of vDoc?.getElementsByTagName('Relationship') ?? []) {
      if (v.getAttribute('TargetMode') === 'External') continue
      const sTarget = v.getAttribute('Target')
      const aPath = sTarget.startsWith('/') ? [] : sDir.split('/')
      for (const s of sTarget.replace(/^\//, '').split('/')) (s === '..' ? aPath.pop() : aPath.push(s))
      vOut[v.getAttribute('Id')] = { sPath: aPath.join('/'), sType: v.getAttribute('Type').split('/').pop() }
    }
    return vOut
  }
  return { vFiles, xml, rels }
}

// Anak langsung dengan nama tertentu (tanpa awalan namespace)
export const kids = (pNode, pName) => (pNode ? [...pNode.children].filter((v) => !pName || v.localName === pName) : [])
export const kid = (pNode, ...pNames) => pNames.reduce((v, s) => kids(v, s)[0] ?? null, pNode)
export const all = (pNode, pName) => (pNode ? [...pNode.getElementsByTagNameNS('*', pName)] : [])

// =========================
// WARNA TEMA: nama (dk1, lt1, accent1, ...) -> kode warna
// =========================
export function themeColors(pDoc) {
  const vOut = {}
  for (const v of kids(all(pDoc, 'clrScheme')[0])) {
    const vColor = v.firstElementChild
    vOut[v.localName] = `#${(vColor?.getAttribute('lastClr') ?? vColor?.getAttribute('val') ?? '000000').slice(-6)}`
  }
  return vOut
}

// pTint -1..1: lebih gelap / lebih terang
export function tint(pHex, pTint) {
  if (!pTint) return pHex
  const nTo = pTint < 0 ? 0 : 255
  return `#${[1, 3, 5].map((i) => Math.round(parseInt(pHex.slice(i, i + 2), 16) + (nTo - parseInt(pHex.slice(i, i + 2), 16)) * Math.abs(pTint)).toString(16).padStart(2, '0')).join('')}`
}
