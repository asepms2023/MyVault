// Alamat link dan pesan siap tempel untuk email atau WhatsApp
import { formatDate } from '../../shared/format.js'

export const shareLink = (pToken) => `${window.location.origin}/s/${pToken}`

export function shareMessage(pShare, t, pLang) {
  const vArgs = { company: pShare.Company, name: pShare.Name, link: shareLink(pShare.Token) }
  const sUntil = pShare.Expires ? t('msgUntil', { d: formatDate(pShare.Expires, pLang) }) : ''
  return [t(pShare.Type === 'JOB' ? 'msgJob' : 'msgOther', vArgs), vArgs.link, `${sUntil} ${t('msgNoAccount')}`.trim(), pShare.Name].join('\n\n')
}

// Sisa waktu, mis. "Berakhir 6 Jan 2027 (14 hari lagi)"
export function timeLeft(pShare, t, pLang) {
  if (!pShare.Expires) return t('noLimit')
  const nDays = Math.ceil((new Date(pShare.Expires) - Date.now()) / 86400000)
  if (pShare.State !== 'ACTIVE' || nDays <= 0) return t('endedOn', { d: formatDate(pShare.Expires, pLang) })
  return t('endsOn', { d: formatDate(pShare.Expires, pLang), n: nDays })
}
