// Teks label untuk satu filter yang aktif
import { formatDate } from '../format.js'

export function chipText(pCol, pF, t, pLang) {
  if (pF.aSel) return pF.aSel.map((v) => (pCol.fmt ? pCol.fmt(v) : String(v))).join(', ')
  if (pF.sText) return `"${pF.sText.trim()}"`
  const day = (s) => formatDate(`${s}T00:00`, pLang)
  if (pF.sSince && pF.sUntil) return `${day(pF.sSince)} - ${day(pF.sUntil)}`
  return pF.sSince ? t('from', { d: day(pF.sSince) }) : t('to', { d: day(pF.sUntil) })
}

export const sortNames = (pCol, t) => pCol.aSortNames ?? (pCol.sKind === 'date' ? [t('sortOld'), t('sortNew')] : [t('sortAZ'), t('sortZA')])
