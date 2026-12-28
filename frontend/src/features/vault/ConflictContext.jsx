// =========================
// PERTANYAAN SAAT NAMA SUDAH ADA: ganti, simpan keduanya, atau lewati
// startAsk() dipanggil sekali per pekerjaan; "terapkan ke semua" hanya berlaku di pekerjaan itu.
// =========================
import { createContext, useCallback, useContext, useRef, useState } from 'react'
import { formatBytes, formatDate } from '../../shared/format.js'
import Icon from '../../shared/Icon.jsx'
import Modal from '../../shared/Modal.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'

const ConflictContext = createContext(null)

// Menutup dialog = berhenti: sisa berkas pada pekerjaan ini dilewati
function ConflictDialog({ vAsk, onPick, onClose }) {
  const { t, sLang } = usePrefs()
  const [bAll, setAll] = useState(false)
  const { sMode, bFolder, vOld, vNew, sKeepName, bMore } = vAsk
  const info = (v) => [v.size !== undefined && !bFolder && formatBytes(v.size, sLang), v.updated && formatDate(v.updated, sLang, true)].filter(Boolean).join(', ')
  const aChoices = [
    // Folder tidak bisa diganti: unggahan digabung, salin & pindah disimpan terpisah
    !bFolder && ['replace', 'replace', t(sMode === 'move' ? 'replaceMoveHint' : 'replaceHint'), 'restore', vOld.Links > 0 && t('replaceLinks', { n: vOld.Links })],
    bFolder && sMode === 'upload' && ['merge', 'merge', t('mergeHint'), 'folder'],
    ['keep', 'keepBoth', t('keepBothHint', { name: sKeepName }), 'copy'],
    ['skip', 'skip', t(sMode === 'upload' ? 'skipUpload' : 'skipOther'), 'close'],
  ].filter(Boolean)
  return (
    <Modal sTitle={t(bFolder ? 'sameFolder' : 'sameFile')} onClose={onClose}>
      <p className="break-words">{t('sameText', { name: vOld.Name })}</p>
      {!bFolder && (
        <dl className="compare">
          <div><dt>{t('oldOne')}</dt><dd>{info({ size: vOld.Size, updated: vOld.Updated })}</dd></div>
          <div><dt>{t('newOne')}</dt><dd>{info(vNew)}</dd></div>
        </dl>
      )}
      <div className="choices">
        {aChoices.map(([sKey, sLabel, sHint, sIcon, sWarn]) => (
          <button key={sKey} type="button" className="out-item" onClick={() => onPick(sKey, bAll)}>
            <Icon sName={sIcon} />
            <span className="min-w-0 break-words"><b>{t(sLabel)}</b><small>{sHint}</small>{sWarn && <small className="font-medium text-warn!">{sWarn}</small>}</span>
          </button>
        ))}
      </div>
      {bMore && (
        <label className="check-row mt-2">
          <input type="checkbox" checked={bAll} onChange={(e) => setAll(e.target.checked)} />
          {t(bFolder ? 'sameAllFolders' : 'sameAllFiles')}
        </label>
      )}
    </Modal>
  )
}

export function ConflictProvider({ children }) {
  const [vAsk, setAsk] = useState(null)
  const vLine = useRef(Promise.resolve()) // dua pekerjaan bersamaan bertanya bergantian
  const iAsk = useRef(0)

  const startAsk = useCallback(() => {
    const vAll = {}
    let bStop = false
    let bTold = false
    return (pAsk) => {
      const sKind = pAsk.bFolder ? 'folder' : 'file'
      const next = async () => {
        if (bStop) return 'skip'
        // "Ganti semua" tidak diam-diam mengganti file yang sedang dibagikan bila itu belum pernah diberitahukan
        if (vAll[sKind] && !(vAll[sKind] === 'replace' && pAsk.vOld.Links > 0 && !bTold)) return vAll[sKind]
        const [sChoice, bAll, bClosed] = await new Promise((ok) => setAsk({ ...pAsk, iId: ++iAsk.current, ok }))
        setAsk(null)
        if (bClosed) bStop = true
        else if (bAll) {
          vAll[sKind] = sChoice
          bTold = pAsk.vOld.Links > 0
        }
        return sChoice
      }
      vLine.current = vLine.current.then(next, next)
      return vLine.current
    }
  }, [])

  return (
    <ConflictContext.Provider value={startAsk}>
      {children}
      {vAsk && <ConflictDialog key={vAsk.iId} vAsk={vAsk} onPick={(pChoice, pAll) => vAsk.ok([pChoice, pAll])} onClose={() => vAsk.ok(['skip', false, true])} />}
    </ConflictContext.Provider>
  )
}

// eslint-disable-next-line react/only-export-components
export const useConflict = () => useContext(ConflictContext)
