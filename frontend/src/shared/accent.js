// =========================
// WARNA AKSEN PILIHAN PENGGUNA (tombol, tab aktif, link). Logo tidak ikut berubah.
// Tulisan putih di atasnya wajib terbaca: kontras minimal 4,5 : 1, sama dengan backend/services/auth/accent.py.
// =========================
export const sDEFAULT_ACCENT = '#2563EB'
export const nMIN_CONTRAST = 4.5
export const aPRESETS = ['#2563EB', '#047857', '#0F766E', '#7C3AED', '#BE185D', '#C2410C', '#475569']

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

const aWHITE = [255, 255, 255]
export const whiteContrast = (pHex) => (isHex(pHex) ? contrast(toRgb(pHex), aWHITE) : 0)
// Warna yang terlalu terang (mis. oranye bawaan versi lama) dianggap warna bawaan
export const safeAccent = (pHex) => (whiteContrast(pHex) >= nMIN_CONTRAST ? pHex.toUpperCase() : sDEFAULT_ACCENT)

// Geser warna sedikit demi sedikit sampai cukup kontras dengan latar
function ensure(pRgb, pBack, pToward, pMin) {
  for (let n = 0; n <= 20; n += 1) {
    const aMix = pRgb.map((v, i) => v + (pToward[i] - v) * (n / 20))
    if (contrast(aMix, pBack) >= pMin) return aMix
  }
  return pToward
}

const mix = (pA, pB, pPart) => pA.map((v, i) => v * pPart + pB[i] * (1 - pPart))

// Warna turunan dihitung di sini (bukan color-mix di CSS) agar tampil juga di browser HP lama
export function accentVars(pHex, pDark) {
  const aBase = toRgb(safeAccent(pHex))
  const aPanel = pDark ? [19, 27, 46] : aWHITE
  const aSoft = mix(aBase, aPanel, pDark ? 0.24 : 0.09)
  return {
    '--accent': toHex(aBase),
    '--onaccent': '#FFFFFF',
    '--accent-text': toHex(ensure(pDark ? mix(aBase, aWHITE, 0.55) : aBase, aSoft, pDark ? aWHITE : [0, 0, 0], 4.5)),
    '--accent-soft': toHex(aSoft),
    '--accent-mid': toHex(mix(aBase, aPanel, 0.45)),
  }
}
