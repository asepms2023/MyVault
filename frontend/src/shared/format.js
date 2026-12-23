// Ukuran file & tanggal
export function formatBytes(pBytes, pLang) {
  const aUnits = ['B', 'KB', 'MB', 'GB']
  let n = pBytes
  let i = 0
  while (n >= 1000 && i < 3) {
    n /= 1000
    i += 1
  }
  return `${n.toLocaleString(pLang === 'EN' ? 'en-GB' : 'id-ID', { maximumFractionDigits: n < 10 && i ? 1 : 0 })} ${aUnits[i]}`
}

export function formatDate(pDate, pLang, pTime = false) {
  const vTime = pTime ? { hour: '2-digit', minute: '2-digit' } : {}
  return new Date(pDate).toLocaleString(pLang === 'EN' ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'short', year: 'numeric', ...vTime })
}

// "Rabu, 23 Des 2026, 02.00"
export function formatDay(pDate, pLang) {
  return new Date(pDate).toLocaleString(pLang === 'EN' ? 'en-GB' : 'id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

// "5 menit yang lalu"; lebih dari seminggu memakai tanggal
export function timeAgo(pDate, pLang) {
  const nMin = Math.round((Date.now() - new Date(pDate)) / 60000)
  if (nMin >= 7 * 1440) return formatDate(pDate, pLang)
  const vText = new Intl.RelativeTimeFormat(pLang === 'EN' ? 'en-GB' : 'id-ID', { numeric: 'auto' })
  if (nMin < 1) return vText.format(0, 'second')
  if (nMin < 60) return vText.format(-nMin, 'minute')
  return nMin < 1440 ? vText.format(-Math.round(nMin / 60), 'hour') : vText.format(-Math.round(nMin / 1440), 'day')
}
