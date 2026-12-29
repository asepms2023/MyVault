// =========================
// MEMBUAT SALINAN BER-WATERMARK, seluruhnya di browser pemilik
// - Foto jadi JPG baru: tandanya menyatu, dan data tersembunyi foto (lokasi, jenis HP) tidak ikut.
// - PDF digambar ulang per halaman menjadi gambar: tandanya tidak bisa dilepas seperti lapisan teks.
// =========================
import { nMAX_BYTES } from '../vault/uploadFiles.js'

const nPHOTO_PX = 2400
const aPDF_TIERS = [[2000, 0.82], [1500, 0.72], [1100, 0.6]] // sisi terpanjang & mutu; diturunkan bila hasilnya di atas 25 MB
const nTHUMB_PX = 480

export function drawMark(pCtx, pText, pWidth, pHeight) {
  const nFont = Math.max(9, Math.sqrt(pWidth * pHeight) / 34)
  pCtx.save()
  pCtx.font = `700 ${nFont}px Inter, system-ui, sans-serif`
  pCtx.textBaseline = 'middle'
  pCtx.fillStyle = 'rgba(176, 28, 40, 0.4)'
  pCtx.strokeStyle = 'rgba(255, 255, 255, 0.35)' // tetap terbaca di bagian gelap
  pCtx.lineWidth = nFont / 12
  pCtx.translate(pWidth / 2, pHeight / 2)
  pCtx.rotate((-28 * Math.PI) / 180)
  const nReach = Math.hypot(pWidth, pHeight) / 2
  const nStep = pCtx.measureText(pText).width + nFont * 2.6
  const nRow = nFont * 3.8
  for (let y = -Math.ceil(nReach / nRow) * nRow, i = 0; y <= nReach; y += nRow, i += 1) {
    for (let x = -nReach - nStep * (i % 2 ? 0.5 : 0); x < nReach; x += nStep) {
      pCtx.strokeText(pText, x, y)
      pCtx.fillText(pText, x, y)
    }
  }
  pCtx.restore()
}

export function newCanvas(pWidth, pHeight) {
  const vCanvas = document.createElement('canvas')
  vCanvas.width = Math.max(1, Math.round(pWidth))
  vCanvas.height = Math.max(1, Math.round(pHeight))
  const vCtx = vCanvas.getContext('2d')
  vCtx.fillStyle = '#fff'
  vCtx.fillRect(0, 0, vCanvas.width, vCanvas.height)
  return [vCanvas, vCtx]
}

const toJpeg = (pCanvas, pQuality) => new Promise((ok, no) => pCanvas.toBlob((v) => (v ? ok(v) : no(new Error('markFailed'))), 'image/jpeg', pQuality))

export async function loadImage(pBlob) {
  const sUrl = URL.createObjectURL(pBlob)
  try {
    const vImg = new Image()
    vImg.src = sUrl
    await vImg.decode()
    return vImg
  } finally {
    URL.revokeObjectURL(sUrl)
  }
}

async function stampPhoto(pBlob, pText) {
  let vImg
  try {
    vImg = await loadImage(pBlob)
  } catch {
    throw new Error('markUnreadable') // mis. HEIC di Chrome
  }
  const nScale = Math.min(1, nPHOTO_PX / Math.max(vImg.naturalWidth, vImg.naturalHeight))
  const [vCanvas, vCtx] = newCanvas(vImg.naturalWidth * nScale, vImg.naturalHeight * nScale)
  vCtx.drawImage(vImg, 0, 0, vCanvas.width, vCanvas.height)
  drawMark(vCtx, pText, vCanvas.width, vCanvas.height)
  const nSmall = Math.min(1, nTHUMB_PX / Math.max(vCanvas.width, vCanvas.height))
  const [vThumb, vThumbCtx] = newCanvas(vCanvas.width * nSmall, vCanvas.height * nSmall)
  vThumbCtx.drawImage(vCanvas, 0, 0, vThumb.width, vThumb.height)
  return { bFile: await toJpeg(vCanvas, 0.88), bThumb: await toJpeg(vThumb, 0.75) }
}

// =========================
// PDF berisi satu gambar JPG per halaman
// =========================
function joinPdf(pPages) {
  const vText = new TextEncoder()
  const aParts = []
  const aOffsets = []
  let nAt = 0
  const add = (v) => {
    const b = typeof v === 'string' ? vText.encode(v) : v
    aParts.push(b)
    nAt += b.length ?? b.size
  }
  const object = (pId, ...pBody) => {
    aOffsets[pId] = nAt
    add(`${pId} 0 obj\n`)
    pBody.forEach(add)
    add('\nendobj\n')
  }
  add('%PDF-1.4\n')
  object(1, '<</Type/Catalog/Pages 2 0 R>>')
  object(2, `<</Type/Pages/Count ${pPages.length}/Kids[${pPages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]>>`)
  pPages.forEach(({ bJpeg, nPxW, nPxH, nW, nH }, i) => {
    const iPage = 3 + i * 3
    const sDraw = `q ${nW.toFixed(2)} 0 0 ${nH.toFixed(2)} 0 0 cm /I Do Q`
    object(iPage, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${nW.toFixed(2)} ${nH.toFixed(2)}]/Resources<</XObject<</I ${iPage + 1} 0 R>>>>/Contents ${iPage + 2} 0 R>>`)
    object(iPage + 1, `<</Type/XObject/Subtype/Image/Width ${nPxW}/Height ${nPxH}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${bJpeg.size}>>\nstream\n`, bJpeg, '\nendstream')
    object(iPage + 2, `<</Length ${sDraw.length}>>\nstream\n${sDraw}\nendstream`)
  })
  const nXref = nAt
  add(`xref\n0 ${aOffsets.length}\n0000000000 65535 f \n${aOffsets.slice(1).map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}`)
  add(`trailer\n<</Size ${aOffsets.length}/Root 1 0 R>>\nstartxref\n${nXref}\n%%EOF`)
  return new Blob(aParts, { type: 'application/pdf' })
}

async function stampPdf(pBlob, pText) {
  const { openPdf } = await import('../vault/pdfLib.js')
  const vTask = openPdf(await pBlob.arrayBuffer())
  try {
    let vDoc
    try {
      vDoc = await vTask.promise
    } catch {
      throw new Error('markUnreadable') // rusak atau memakai password
    }
    for (const [nSide, nQuality] of aPDF_TIERS) {
      const aPages = []
      let nBytes = 0
      for (let n = 1; n <= vDoc.numPages && nBytes < nMAX_BYTES * 0.98; n += 1) {
        const vPage = await vDoc.getPage(n)
        const { width: nW, height: nH } = vPage.getViewport({ scale: 1 })
        const vView = vPage.getViewport({ scale: nSide / Math.max(nW, nH) })
        const [vCanvas, vCtx] = newCanvas(vView.width, vView.height)
        await vPage.render({ canvas: vCanvas, canvasContext: vCtx, viewport: vView }).promise
        drawMark(vCtx, pText, vCanvas.width, vCanvas.height)
        const bJpeg = await toJpeg(vCanvas, nQuality)
        aPages.push({ bJpeg, nPxW: vCanvas.width, nPxH: vCanvas.height, nW, nH })
        nBytes += bJpeg.size + 600
        vPage.cleanup()
        vCanvas.width = 0 // iPhone baru melepas memori canvas setelah ukurannya nol
      }
      if (aPages.length === vDoc.numPages && nBytes < nMAX_BYTES * 0.98) return { bFile: joinPdf(aPages), bThumb: null }
    }
    throw new Error('markBig')
  } finally {
    vTask.destroy()
  }
}

export const stamp = (pBlob, pKind, pText) => (pKind === 'PDF' ? stampPdf : stampPhoto)(pBlob, pText)
