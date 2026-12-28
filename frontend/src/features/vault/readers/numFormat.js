// =========================
// FORMAT ANGKA EXCEL -> teks (tanggal, persen, ribuan, mata uang)
// =========================
const vBUILTIN = { 1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 9: '0%', 10: '0.00%', 11: '0.00E+00', 14: 'dd/mm/yyyy', 15: 'd-mmm-yy', 16: 'd-mmm', 17: 'mmm-yy', 18: 'h:mm AM/PM', 19: 'h:mm:ss AM/PM', 20: 'h:mm', 21: 'h:mm:ss', 22: 'dd/mm/yyyy h:mm', 37: '#,##0;(#,##0)', 38: '#,##0;(#,##0)', 39: '#,##0.00;(#,##0.00)', 40: '#,##0.00;(#,##0.00)', 41: '#,##0;-#,##0;-', 42: '#,##0;-#,##0;-', 43: '#,##0.00;-#,##0.00;-', 44: '#,##0.00;-#,##0.00;-', 45: 'mm:ss', 46: '[h]:mm:ss', 47: 'mm:ss', 49: '@' }

export const formatOf = (pId, pCustom) => pCustom[pId] ?? vBUILTIN[pId] ?? ''

const isDate = (s) => /[ymdhs]/i.test(s.replace(/"[^"]*"|\\.|\[(?!h|m|s)[^\]]*\]/gi, '')) && !/^general$/i.test(s)

function dateText(pSerial, pFormat, pLocale, p1904) {
  const dAll = new Date(Math.round((pSerial + (p1904 ? 1462 : 0) - 25569) * 86400000))
  const name = (pStyle) => dAll.toLocaleDateString(pLocale, { ...pStyle, timeZone: 'UTC' })
  const two = (n) => String(n).padStart(2, '0')
  const bHalf = /am\/pm|a\/p/i.test(pFormat)
  const nHour = dAll.getUTCHours()
  let bClock = false // "m" setelah jam atau sebelum detik berarti menit
  const aParts = pFormat.match(/"[^"]*"|\\.|\[h+\]|am\/pm|a\/p|y+|m+|d+|h+|s+(\.0+)?|\[[^\]]*\]|./gi) ?? []
  return aParts.map((s, i) => {
    const c = s[0].toLowerCase()
    if (c === '"') return s.slice(1, -1)
    if (c === '\\') return s[1]
    if (/^\[h+\]$/i.test(s)) return (bClock = true) && Math.floor(pSerial * 24)
    if (c === '[' || c === '_' || c === '*') return ''
    if (/^a(m)?\/p(m)?$/i.test(s)) return nHour < 12 ? 'AM' : 'PM'
    if (c === 'y') return s.length <= 2 ? two(dAll.getUTCFullYear() % 100) : dAll.getUTCFullYear()
    if (c === 'd') return s.length === 1 ? dAll.getUTCDate() : s.length === 2 ? two(dAll.getUTCDate()) : name({ weekday: s.length === 3 ? 'short' : 'long' })
    if (c === 'h') {
      bClock = true
      const n = bHalf ? nHour % 12 || 12 : nHour
      return s.length > 1 ? two(n) : n
    }
    if (c === 's') return (bClock = false) || (s.length > 1 ? two(dAll.getUTCSeconds()) : dAll.getUTCSeconds())
    if (c === 'm') {
      if (s.length <= 2 && (bClock || /^:?s/i.test(aParts.slice(i + 1).join('')))) {
        bClock = false
        return s.length > 1 ? two(dAll.getUTCMinutes()) : dAll.getUTCMinutes()
      }
      return s.length === 1 ? dAll.getUTCMonth() + 1 : s.length === 2 ? two(dAll.getUTCMonth() + 1) : name({ month: s.length === 3 ? 'short' : 'long' })
    }
    return s
  }).join('').trim()
}

export default function numberText(pValue, pFormat, pLocale, p1904) {
  if (!pFormat || /^(general|@)$/i.test(pFormat)) return pValue.toLocaleString(pLocale, { maximumFractionDigits: 10, useGrouping: false })
  if (isDate(pFormat.split(';')[0])) return pValue < 0 ? String(pValue) : dateText(pValue, pFormat.split(';')[0], pLocale, p1904)
  const aParts = pFormat.split(';')
  const sPart = pValue < 0 && aParts[1] ? aParts[1] : pValue === 0 && aParts[2] ? aParts[2] : aParts[0]
  // Mata uang [$Rp-421] -> Rp; warna dan aturan [Red], [>100] dibuang; _x dan *x hanya pengatur jarak
  const sPlain = sPart.replace(/\[\$([^\]-]*)[^\]]*\]/g, '"$1"').replace(/\[[^\]]*\]/g, '').replace(/[_*]./g, '')
  const aLit = [] // teks tetap disimpan dulu sebagai satu huruf khusus, supaya angka di dalamnya tidak dibaca sebagai pola
  const sMask = sPlain.replace(/"([^"]*)"|\\(.)/g, (_, a, b) => String.fromCharCode(0xe000 + aLit.push(a ?? b) - 1))
  const vNum = /[#0?][#0?,]*(\.[#0?]+)?(E\+0+)?/i.exec(sMask)
  const back = (s) => s.replace(/[\ue000-\uf8ff]/g, (c) => aLit[c.charCodeAt(0) - 0xe000] ?? '')
  if (!vNum) return back(sMask).trim() // bagian tanpa angka, mis. "-" untuk nol
  const sDec = vNum[1] ?? ''
  const nValue = Math.abs(pValue) * (sMask.includes('%') ? 100 : 1) / (/,+$/.test(vNum[0].replace(sDec, '')) ? 1000 : 1)
  const sNum = vNum[2] ? nValue.toExponential(Math.max(sDec.length - 1, 0)).toUpperCase() : nValue.toLocaleString(pLocale, { minimumIntegerDigits: Math.max(1, Math.min(21, (vNum[0].split('.')[0].match(/0/g) ?? []).length)), minimumFractionDigits: (sDec.match(/0/g) ?? []).length, maximumFractionDigits: Math.max(sDec.length - 1, 0), useGrouping: vNum[0].includes(',') })
  const sText = back(sMask.slice(0, vNum.index)) + sNum + back(sMask.slice(vNum.index + vNum[0].length))
  return ((pValue < 0 && !aParts[1] ? '-' : '') + sText).trim()
}
