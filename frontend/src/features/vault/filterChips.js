// Label filter yang sedang aktif, masing-masing bisa dihapus sendiri
import { formatDate } from '../../shared/format.js'
import { activeFilters } from './browseRules.js'

export function dateLabel({ since, until }, t, pLang) {
  const day = (s) => formatDate(`${s}T00:00`, pLang)
  if (since && until) return `${day(since)} - ${day(until)}`
  return since ? t('from', { d: day(since) }) : t('to', { d: day(until) })
}

export default function filterChips(pFilter, setFilter, t, pLang) {
  const vLabels = {
    name: () => `"${pFilter.name.trim()}"`,
    kind: () => t(`kind${pFilter.kind}`),
    date: () => dateLabel(pFilter, t, pLang),
    size: () => t(`size${pFilter.size}`),
    sensitive: () => t('sensitive'),
    all: () => t('allFolders'),
  }
  return activeFilters(pFilter).map((v) => ({ sKey: v.sKey, sLabel: vLabels[v.sKey](), onRemove: () => setFilter(v.vReset) }))
}
