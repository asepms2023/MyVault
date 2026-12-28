// Alamat link dan pesan siap tempel untuk email atau WhatsApp
import { formatDate } from '../../shared/format.js'

// Alamat link baru diatur di server (PUBLIC_BASE_URL). Kosong = alamat yang sedang dibuka.
export const baseUrl = (pUser) => pUser?.BaseUrl || window.location.origin
export const shareLink = (pToken, pUser) => `${baseUrl(pUser)}/s/${pToken}`

export function shareMessage(pShare, t, pLang, pUser) {
  const vArgs = { company: pShare.Company, name: pShare.Name, link: shareLink(pShare.Token, pUser) }
  const sUntil = pShare.Expires ? t('msgUntil', { d: formatDate(pShare.Expires, pLang) }) : ''
  return [t(pShare.Type === 'JOB' ? 'msgJob' : 'msgOther', vArgs), vArgs.link, `${sUntil} ${t('msgNoAccount')}`.trim(), pShare.Name].join('\n\n')
}

export const daysLeft = (pShare) => (pShare.Expires ? Math.max(0, Math.ceil((new Date(pShare.Expires) - Date.now()) / 86400000)) : null)

// Sisa waktu, mis. "Berakhir 6 Jan 2027 (14 hari lagi)"
export function timeLeft(pShare, t, pLang) {
  if (!pShare.Expires) return t('noLimit')
  const nDays = Math.ceil((new Date(pShare.Expires) - Date.now()) / 86400000)
  if (pShare.State !== 'ACTIVE' || nDays <= 0) return t('endedOn', { d: formatDate(pShare.Expires, pLang) })
  return t('endsOn', { d: formatDate(pShare.Expires, pLang), n: nDays })
}
