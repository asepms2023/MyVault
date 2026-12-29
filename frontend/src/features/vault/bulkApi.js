// =========================
// MENGIRIM TINDAKAN UNTUK BANYAK BERKAS: dibagi per bagian supaya server tidak kehabisan waktu
// =========================
import { needMarks } from '../share/marks.js'
import { apiPost } from '../../shared/api.service.js'

const vPART = { purge: 15 } // hapus permanen menghubungi B2 satu per satu, jadi bagiannya kecil

// Tambahan pesan bila yang dihapus sedang dibagikan
export const leftLinks = (pLinks, t) => (pLinks?.length ? t('leftLinks', { n: pLinks.length }) : '')

export async function bulkSend(pAction, pRefs, pTarget = {}) {
  const nPart = vPART[pAction] ?? 100
  const vTotal = { Done: 0, Errors: [], Links: [] }
  for (let i = 0; i < pRefs.length; i += nPart) {
    const items = pRefs.slice(i, i + nPart).map(({ kind, id, conflict = 'keep' }) => ({ kind, id, conflict }))
    try {
      const vPart = await apiPost(`/vault/bulk/${pAction}`, { items, ...pTarget })
      vTotal.Done += vPart.Done
      vTotal.Errors.push(...vPart.Errors)
      vTotal.Links.push(...(vPart.Links ?? []))
    } catch (vErr) {
      if (pRefs.length <= nPart) throw vErr
      vTotal.Errors.push(vErr.message)
    }
  }
  if (['copy', 'move', 'restore'].includes(pAction)) needMarks() // bisa mengganti atau mengembalikan file yang dibagikan
  if (pAction === 'purge') window.dispatchEvent(new Event('storage-changed'))
  return { ...vTotal, Errors: [...new Set(vTotal.Errors)], Links: [...new Set(vTotal.Links)] }
}
