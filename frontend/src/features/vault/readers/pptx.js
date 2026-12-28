// =========================
// POWERPOINT (.pptx) -> slide berisi kotak teks, gambar, dan tabel di posisi aslinya
// Ukuran dalam EMU (914.400 per inci). Animasi, grafik, dan bentuk rumit tidak dibaca.
// =========================
import { all, kid, kids, openZip, themeColors, tint } from './zip.js'

const vMIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp' }
const nMAX_SLIDES = 300
const num = (v, s, nElse = 0) => Number(v?.getAttribute(s) ?? nElse)

function box(pXfrm) {
  const vOff = kid(pXfrm, 'off')
  const vExt = kid(pXfrm, 'ext')
  return vOff && vExt ? { x: num(vOff, 'x'), y: num(vOff, 'y'), w: num(vExt, 'cx'), h: num(vExt, 'cy'), nTurn: num(pXfrm, 'rot') / 60000 } : null
}

export default async function readPptx(pBlob) {
  const vZip = await openZip(pBlob, /^ppt\/(presentation\.xml|_rels\/presentation\.xml\.rels|theme\/theme\d+\.xml|(slides|slideLayouts|slideMasters)\/([^/]+\.xml|_rels\/[^/]+\.rels)|media\/[^/]+\.(png|jpe?g|gif|bmp|webp))$/i)
  const vPres = vZip.xml('ppt/presentation.xml')
  if (!vPres) throw new Error('bukan pptx')
  const vRels = vZip.rels('ppt/presentation.xml')
  const vSize = all(vPres, 'sldSz')[0]
  const vCache = {}
  const vUrls = {}

  // Tata letak dan master: posisi, warna, dan ukuran huruf bawaan
  function base(pPath) {
    if (!pPath) return null
    if (vCache[pPath]) return vCache[pPath]
    const vDoc = vZip.xml(pPath)
    const vMine = vZip.rels(pPath)
    const to = (s) => Object.values(vMine).find((v) => v.sType === s)?.sPath
    const vParent = pPath.includes('slideLayouts') ? base(to('slideMaster')) : null
    const vMap = all(vDoc, 'clrMap')[0]
    const vTheme = vParent?.vTheme ?? themeColors(vZip.xml(to('theme') ?? ''))
    const alias = (s) => vMap?.getAttribute(s) ?? vParent?.alias(s) ?? s
    return (vCache[pPath] = { vDoc, vRels: vMine, vParent, vTheme, alias })
  }

  function colorOf(pFill, pBase) {
    const v = pFill?.firstElementChild
    if (!v) return undefined
    const sHex = v.localName === 'srgbClr' ? `#${v.getAttribute('val')}` : v.localName === 'sysClr' ? `#${v.getAttribute('lastClr') ?? '000000'}` : v.localName === 'schemeClr' ? pBase?.vTheme[pBase.alias(v.getAttribute('val'))] : undefined
    if (!sHex) return undefined
    const nMod = num(kid(v, 'lumMod'), 'val', 100000) / 100000
    const nOff = num(kid(v, 'lumOff'), 'val') / 100000
    return tint(nMod < 1 ? tint(sHex, nMod - 1) : sHex, nOff)
  }

  function background(pBase, pDoc) {
    const vProps = all(pDoc, 'bgPr')[0]
    if (vProps) return colorOf(kid(vProps, 'solidFill'), pBase)
    const vRef = all(pDoc, 'bgRef')[0]
    return vRef ? colorOf(vRef, pBase) : undefined
  }

  const holder = (pShape) => all(pShape, 'ph')[0]
  // Kotak bawaan: cari kotak dengan nomor atau jenis yang sama di tata letak, lalu di master
  function inherit(pPh, pBase) {
    for (let v = pBase; v; v = v.vParent) {
      const aSame = all(v.vDoc, 'sp').filter(holder)
      const sType = pPh.getAttribute('type') ?? 'body'
      const bTitle = /title/i.test(sType)
      const vHit = aSame.find((x) => pPh.getAttribute('idx') && holder(x).getAttribute('idx') === pPh.getAttribute('idx') && (holder(x).getAttribute('type') ?? 'body') === sType)
        ?? aSame.find((x) => (bTitle ? /title/i.test(holder(x).getAttribute('type') ?? '') : (holder(x).getAttribute('type') ?? 'body') === sType))
      const vXfrm = vHit && kid(vHit, 'spPr', 'xfrm')
      if (vXfrm) return { vBox: box(vXfrm), vShape: vHit }
    }
    return {}
  }

  function sizeOf(pType, pLevel, pBase, pShape) {
    const sStyle = /title/i.test(pType) ? 'titleStyle' : pType === 'other' ? 'otherStyle' : 'bodyStyle'
    const vRoot = pBase?.vParent ?? pBase
    const aFrom = [kid(pShape, 'txBody', 'lstStyle'), all(vRoot?.vDoc, sStyle)[0]]
    for (const v of aFrom) {
      const n = num(kid(v, `lvl${pLevel + 1}pPr`, 'defRPr'), 'sz')
      if (n) return n / 100
    }
    return pType === 'other' ? 18 : /title/i.test(pType) ? 40 : 24
  }

  function textOf(pBody, pBase, pType, pShape) {
    const vProps = kid(pBody, 'bodyPr')
    const nShrink = num(kid(vProps, 'normAutofit'), 'fontScale', 100000) / 100000
    const sTitle = colorOf(kid(all((pBase?.vParent ?? pBase)?.vDoc, /title/i.test(pType) ? 'titleStyle' : 'bodyStyle')[0], 'lvl1pPr', 'defRPr', 'solidFill'), pBase)
    return {
      sAnchor: { ctr: 'center', b: 'flex-end' }[vProps?.getAttribute('anchor') ?? kid(pShape, 'txBody', 'bodyPr')?.getAttribute('anchor')] ?? 'flex-start',
      aLines: kids(pBody, 'p').map((p) => {
        const vP = kid(p, 'pPr')
        const nLevel = num(vP, 'lvl')
        const nBase = sizeOf(pType, nLevel, pBase, pShape)
        const sBullet = kid(vP, 'buNone') ? '' : kid(vP, 'buChar')?.getAttribute('char') ?? (pType === 'body' ? '•' : '')
        return {
          nLevel, sAlign: { ctr: 'center', r: 'right', just: 'justify' }[vP?.getAttribute('algn')] ?? (/ctrTitle|subTitle/i.test(pType) ? 'center' : 'left'), nBase: nBase * nShrink,
          sBullet: /[\uF000-\uF0FF]/.test(sBullet) ? '•' : sBullet,
          aRuns: kids(p).filter((v) => ['r', 'br', 'fld'].includes(v.localName)).map((v) => {
            const vR = kid(v, 'rPr')
            return { s: v.localName === 'br' ? '\n' : kid(v, 't')?.textContent ?? '', nSize: (num(vR, 'sz') / 100 || nBase) * nShrink, bBold: vR?.getAttribute('b') === '1', bItalic: vR?.getAttribute('i') === '1', bLine: (vR?.getAttribute('u') ?? 'none') !== 'none', sColor: colorOf(kid(vR, 'solidFill'), pBase) ?? sTitle }
          }),
        }
      }),
    }
  }

  function picture(pId, pRels) {
    const sPath = pRels[pId]?.sPath
    const aBytes = vZip.vFiles[sPath]
    if (!aBytes) return null
    return (vUrls[sPath] ??= URL.createObjectURL(new Blob([aBytes], { type: vMIME[sPath.split('.').pop().toLowerCase()] })))
  }

  function shapes(pTree, pBase, pRels, fnMove, bOnlyArt) {
    const aOut = []
    const put = (pBox, pMore) => pBox && aOut.push({ ...fnMove(pBox), ...pMore })
    for (const v of kids(pTree)) {
      if (v.localName === 'grpSp') {
        const vX = kid(v, 'grpSpPr', 'xfrm')
        const vBox = box(vX)
        const [vFrom, vWide] = [kid(vX, 'chOff'), kid(vX, 'chExt')]
        const [kx, ky] = vBox && vWide ? [vBox.w / (num(vWide, 'cx') || 1), vBox.h / (num(vWide, 'cy') || 1)] : [1, 1]
        aOut.push(...shapes(v, pBase, pRels, vBox && vFrom ? (b) => fnMove({ ...b, x: vBox.x + (b.x - num(vFrom, 'x')) * kx, y: vBox.y + (b.y - num(vFrom, 'y')) * ky, w: b.w * kx, h: b.h * ky }) : fnMove, bOnlyArt))
      } else if (v.localName === 'pic') {
        const vBlip = all(v, 'blip')[0]
        const sUrl = picture(vBlip?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed'), pRels)
        const vPh = holder(v)
        if (sUrl) put(box(kid(v, 'spPr', 'xfrm')) ?? (vPh && inherit(vPh, pBase).vBox), { sUrl, sAlt: all(v, 'cNvPr')[0]?.getAttribute('descr') ?? '' })
      } else if (v.localName === 'sp') {
        const vPh = holder(v)
        if (bOnlyArt && vPh) continue // teks petunjuk di tata letak tidak ditampilkan
        const { vBox: vOld, vShape } = vPh ? inherit(vPh, pBase) : {}
        const vProps = kid(v, 'spPr')
        const sShape = kid(vProps, 'prstGeom')?.getAttribute('prst')
        const sFill = kid(vProps, 'noFill') ? undefined : colorOf(kid(vProps, 'solidFill') ?? (vPh ? null : kid(v, 'style', 'fillRef')), pBase)
        const vLine = kid(vProps, 'ln')
        const vText = kid(v, 'txBody') && textOf(kid(v, 'txBody'), pBase, vPh ? vPh.getAttribute('type') ?? 'body' : 'other', vShape)
        const bWords = vText?.aLines.some((x) => x.aRuns.some((r) => r.s.trim()))
        if (bWords || sFill || kid(vLine, 'solidFill')) put(box(kid(vProps, 'xfrm')) ?? vOld, { sFill, sLine: colorOf(kid(vLine, 'solidFill'), pBase), sRound: sShape === 'ellipse' ? '50%' : sShape === 'roundRect' ? '8px' : '', vText: bWords ? vText : null, sInk: vPh ? undefined : colorOf(kid(v, 'style', 'fontRef'), pBase) })
      } else if (v.localName === 'graphicFrame') {
        const vTable = all(v, 'tbl')[0]
        if (vTable) put(box(kid(v, 'xfrm')), { aTable: kids(vTable, 'tr').map((r) => kids(r, 'tc').filter((c) => !c.getAttribute('hMerge') && !c.getAttribute('vMerge')).map((c) => ({ nCol: num(c, 'gridSpan', 1), nRow: num(c, 'rowSpan', 1), sFill: colorOf(kid(c, 'tcPr', 'solidFill'), pBase), vText: textOf(kid(c, 'txBody'), pBase, 'other') }))) })
      }
    }
    return aOut
  }

  const aIds = all(vPres, 'sldId').slice(0, nMAX_SLIDES)
  const aSlides = aIds.map((v) => {
    const sPath = vRels[v.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')]?.sPath
    const vDoc = sPath && vZip.xml(sPath)
    if (!vDoc || vDoc.documentElement.getAttribute('show') === '0') return null
    const vMine = vZip.rels(sPath)
    const vBase = base(Object.values(vMine).find((x) => x.sType === 'slideLayout')?.sPath)
    const same = (b) => b
    const aArt = vDoc.documentElement.getAttribute('showMasterSp') === '0' ? [] : [vBase?.vParent, vBase].filter(Boolean).flatMap((x) => shapes(all(x.vDoc, 'spTree')[0], x, x.vRels, same, true))
    return {
      sBack: background(vBase, vDoc) ?? background(vBase, vBase?.vDoc) ?? background(vBase, vBase?.vParent?.vDoc) ?? '#ffffff',
      sInk: vBase ? vBase.vTheme[vBase.alias('tx1')] ?? '#000000' : '#000000',
      aShapes: [...aArt, ...shapes(all(vDoc, 'spTree')[0], vBase, vMine, same, false)],
    }
  }).filter(Boolean)
  return { nWide: num(vSize, 'cx', 12192000), nHigh: num(vSize, 'cy', 6858000), aSlides, close: () => Object.values(vUrls).forEach((s) => URL.revokeObjectURL(s)) }
}
