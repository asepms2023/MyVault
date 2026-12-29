// Satu tempat untuk memuat pdf.js, dipakai pembaca PDF dan pembuat watermark
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.min.mjs'
import sWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'

pdfjs.GlobalWorkerOptions.workerSrc = sWorker

export const openPdf = (pData) => pdfjs.getDocument({ data: pData, wasmUrl: '/pdfjs/', isEvalSupported: false, enableXfa: false })
export { pdfjs }
