// "Anti Febrianti" -> AF, "Anti" -> An
export function initials(pName) {
  const aWords = (pName ?? '').trim().split(/\s+/).filter(Boolean)
  if (!aWords.length) return '?'
  return aWords.length === 1 ? aWords[0].slice(0, 2) : (aWords[0][0] + aWords[aWords.length - 1][0]).toUpperCase()
}
