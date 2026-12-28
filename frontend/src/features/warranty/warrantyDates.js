// =========================
// TANGGAL GARANSI. "2027-01-05" = tanggal lengkap, "2027-01" = bulan & tahun saja (pengingat dihitung dari tanggal 1).
// Aturannya sama dengan backend/services/warranty/rules.py; di sini hanya untuk penjelasan di layar.
// =========================
export const aDATE_SLOTS = ['M3', 'M2', 'M1', 'H7', 'H1', 'H0']
export const aMONTH_SLOTS = ['M3', 'M2', 'M1', 'H0']

export const aDOC_TYPES = ['RECEIPT', 'CARD', 'BOX', 'MANUAL', 'OTHER'] // urutan tampil file barang

export const isMonth = (pEnd) => pEnd.length === 7
export const slotsFor = (pMonth) => (pMonth ? aMONTH_SLOTS : aDATE_SLOTS)
export const slotLabel = (pSlot, t, pMonth) => (pSlot === 'H0' ? t(pMonth ? 'slotLastMonth' : 'slotDay') : `${pSlot[0]}-${pSlot.slice(1)}`)

const toText = (pDate) => `${pDate.getFullYear()}-${String(pDate.getMonth() + 1).padStart(2, '0')}-${String(pDate.getDate()).padStart(2, '0')}`
const toDate = (pText) => new Date(`${isMonth(pText) ? `${pText}-01` : pText}T00:00`)
export const todayText = () => toText(new Date())

// 31 Jan + 1 bulan = 28 Feb, bukan 3 Mar
export function addMonths(pText, pMonths) {
  const d = toDate(pText)
  const nLast = new Date(d.getFullYear(), d.getMonth() + pMonths + 1, 0).getDate()
  return toText(new Date(d.getFullYear(), d.getMonth() + pMonths, Math.min(d.getDate(), nLast)))
}

export function slotDay(pEnd, pSlot) {
  const n = Number(pSlot.slice(1))
  if (pSlot[0] === 'M') return addMonths(pEnd, -n)
  const d = toDate(pEnd)
  d.setDate(d.getDate() - n)
  return toText(d)
}

export function isValidEnd(pEnd) {
  if (!/^(19|20|21)\d\d-\d\d(-\d\d)?$/.test(pEnd)) return false
  const n = Number(pEnd.slice(0, 4))
  return n >= 1990 && n <= 2100 && !Number.isNaN(toDate(pEnd).getTime())
}

const localeOf = (pLang) => (pLang === 'EN' ? 'en-GB' : 'id-ID')
export function formatEnd(pEnd, pLang) {
  return toDate(pEnd).toLocaleDateString(localeOf(pLang), { ...(!isMonth(pEnd) && { day: 'numeric' }), month: 'short', year: 'numeric' })
}
export const monthNames = (pLang) => Array.from({ length: 12 }, (_, i) => new Date(2026, i, 1).toLocaleDateString(localeOf(pLang), { month: 'long' }))

// "7 hari lagi", "Bulan ini", "8 bulan lagi", "Habis"
export function leftText(pCover, t) {
  if (pCover.State === 'ENDED') return t('stateENDED')
  if (isMonth(pCover.End)) {
    const dNow = new Date()
    const nMonths = Number(pCover.End.slice(0, 4)) * 12 + Number(pCover.End.slice(5)) - 1 - (dNow.getFullYear() * 12 + dNow.getMonth())
    if (nMonths <= 0) return t('endsThisMonth')
    if (nMonths === 1) return t('endsNextMonth')
    return nMonths < 24 ? t('monthsLeft', { n: nMonths }) : t('yearsLeft', { n: Math.floor(nMonths / 12) })
  }
  const n = pCover.DaysLeft
  if (n === 0) return t('endsToday')
  if (n <= 60) return t('daysLeft', { n })
  return n < 730 ? t('monthsLeft', { n: Math.floor(n / 30.44) }) : t('yearsLeft', { n: Math.floor(n / 365.25) })
}
export const toneOf = (pCover) => ({ ENDED: 'bad', SOON: 'warn', ACTIVE: 'ok' })[pCover.State]
