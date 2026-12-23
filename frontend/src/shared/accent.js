// =========================
// WARNA AKSEN PILIHAN PENGGUNA
// Warna apa pun boleh dipilih; teks dan tombol disesuaikan otomatis agar tetap terbaca.
// =========================
export const sDEFAULT_ACCENT = '#FF4F00'
export const aPRESETS = ['#FF4F00', '#E53935', '#D81B60', '#8E24AA', '#3B5BDB', '#0288D1', '#00897B', '#43A047', '#F9A825']

export const toRgb = (pHex) => [1, 3, 5].map((i) => parseInt(pHex.slice(i, i + 2), 16))
export const toHex = (pRgb) => `#${pRgb.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`.toUpperCase()
export const isHex = (pHex) => /^#[0-9A-Fa-f]{6}$/.test(pHex ?? '')

function luminance(pRgb) {
  const [r, g, b] = pRgb.map((n) => (n / 255 <= 0.04045 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrast(pA, pB) {
  const [nHigh, nLow] = [luminance(pA), luminance(pB)].sort((a, b) => b - a)
  return (nHigh + 0.05) / (nLow + 0.05)
}

// Geser warna sedikit demi sedikit ke hitam/putih sampai cukup kontras dengan latar
function ensure(pRgb, pBack, pToward, pMin) {
  for (let n = 0; n <= 20; n += 1) {
    const aMix = pRgb.map((v, i) => v + (pToward[i] - v) * (n / 20))
    if (contrast(aMix, pBack) >= pMin) return aMix
  }
  return pToward
}

const mix = (pA, pB, pPart) => pA.map((v, i) => v * pPart + pB[i] * (1 - pPart))

export function accentVars(pHex, pDark) {
  const aBase = toRgb(isHex(pHex) ? pHex : sDEFAULT_ACCENT)
  const aInk = pDark ? [255, 255, 255] : [0, 0, 0]
  const aFill = ensure(aBase, pDark ? [29, 31, 36] : [255, 255, 255], aInk, 1.6)
  const aPanel = pDark ? [29, 31, 36] : [255, 255, 255]
  const aDarkText = [22, 24, 29]
  return {
    '--accent': toHex(aFill),
    '--onaccent': contrast(aFill, [255, 255, 255]) >= 4.5 ? '#FFFFFF' : toHex(contrast(aFill, aDarkText) >= 4.5 ? aDarkText : [0, 0, 0]),
    '--accent-text': toHex(ensure(aBase, mix(aFill, aPanel, 0.14), aInk, 4.5)),
    // Warna turunan dihitung di sini (bukan color-mix di CSS) agar tampil juga di browser HP lama
    '--accent-soft': toHex(mix(aFill, aPanel, 0.14)),
    '--accent-mid': toHex(mix(aFill, aPanel, 0.45)),
  }
}
