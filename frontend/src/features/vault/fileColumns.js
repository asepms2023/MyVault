// =========================
// KOLOM DAFTAR BERKAS & SAMPAH. Baris: { sKey, vItem, bFolder }
// =========================
import { keyOf } from './useSelection.js'

const vKIND = { pdf: 'PDF', doc: 'WORD', docx: 'WORD', xls: 'EXCEL', xlsx: 'EXCEL', csv: 'EXCEL', ppt: 'PPT', pptx: 'PPT', txt: 'TEXT', log: 'TEXT' }
export const kindOf = ({ vItem, bFolder }) => (bFolder ? (vItem.Type === 'SHARE' ? 'LINK' : vItem.Type === 'WARRANTY' ? 'WARRANTY' : 'FOLDER') : vKIND[vItem.Ext] ?? 'IMAGE')
const sizeOf = ({ vItem, bFolder }) => (bFolder ? 'NONE' : vItem.Size < 1e6 ? 'SMALL' : vItem.Size <= 1e7 ? 'MEDIUM' : 'LARGE')
const aKINDS = ['FOLDER', 'LINK', 'WARRANTY', 'PDF', 'WORD', 'EXCEL', 'PPT', 'IMAGE', 'TEXT']

export const groupFolders = (pRow) => (pRow.bFolder ? 0 : 1) // folder selalu di atas
export const toRows = (pFolders, pFiles) => [...pFolders.map((v) => ({ sKey: keyOf(v, true), vItem: v, bFolder: true })), ...pFiles.map((v) => ({ sKey: keyOf(v, false), vItem: v, bFolder: false }))]

export const colName = (t) => ({ sKey: 'name', sLabel: t('colName'), sKind: 'text', get: (r) => r.vItem.Name })
export const colKind = (t) => ({ sKey: 'kind', sLabel: t('colKind'), sKind: 'list', get: kindOf, fmt: (s) => t(`type${s}`), aOrder: aKINDS })
export const colSize = (t) => ({
  sKey: 'size', sLabel: t('size'), sKind: 'list', get: sizeOf, fmt: (s) => t(`size${s}`), aOrder: ['SMALL', 'MEDIUM', 'LARGE', 'NONE'],
  by: (r) => r.vItem.Size ?? r.vItem.Count ?? 0, aSortNames: [t('sortSizeSmall'), t('sortSize')],
})
export const colDate = (t, pLabel) => ({ sKey: 'date', sLabel: pLabel, sKind: 'date', get: (r) => r.vItem.Updated })
export const colSafety = (t) => ({ sKey: 'safety', sLabel: t('colSafety'), sKind: 'list', get: (r) => (r.vItem.Sensitive ? 'SENSITIVE' : 'NORMAL'), fmt: (s) => t(`safety${s}`), aOrder: ['SENSITIVE', 'NORMAL'] })
