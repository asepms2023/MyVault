// =========================
// ANTREAN UNGGAH (2 file sekaligus) + panel kemajuan. Tetap berjalan saat pindah halaman.
// =========================
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { apiPost } from '../../shared/api.service.js'
import { useAuth } from '../../shared/AuthContext.jsx'
import Icon from '../../shared/Icon.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import IconButton from '../../shared/IconButton.jsx'
import { TextButton } from '../../shared/ui.jsx'
import { isLeaving, setUploads } from '../../shared/useLang.js'
import { useConflict } from './ConflictContext.jsx'
import { findSame, loadNames, nextName } from './sameName.js'
import { rejectReason, uploadOne } from './uploadFiles.js'

const nPARALLEL = 2
const nMAX_FILES = 300
const sSKIP = 'skip' // folder yang dipilih untuk dilewati, beserta isinya
const UploadContext = createContext(null)

export function UploadProvider({ children }) {
  const { t } = usePrefs()
  const { markActive } = useAuth()
  const startAsk = useConflict()
  const [aTasks, setTasks] = useState([])
  const [nVersion, setVersion] = useState(0) // bertambah setiap ada file selesai -> daftar dimuat ulang
  const aQueue = useRef([])
  const nRunning = useRef(0)
  const iNext = useRef(1)
  const vStop = useRef(null)
  vStop.current ??= new AbortController()

  // Aplikasi dikunci atau keluar: unggahan dihentikan
  useEffect(() => {
    vStop.current = new AbortController()
    return () => {
      aQueue.current = []
      vStop.current.abort()
    }
  }, [])

  const patch = useCallback((pId, pChange) => setTasks((a) => a.map((v) => (v.iId === pId ? { ...v, ...pChange } : v))), [])

  const pump = useCallback(() => {
    while (nRunning.current < nPARALLEL && aQueue.current.length) {
      const vTask = aQueue.current.shift()
      nRunning.current += 1
      patch(vTask.iId, { sState: 'work', nPct: 0, sError: '' })
      uploadOne(vTask.file, vTask.vTarget, vStop.current.signal, (n) => {
        markActive() // unggahan panjang tidak boleh mengunci layar
        patch(vTask.iId, { nPct: Math.round(n * 100) })
      })
        .then(
          () => (patch(vTask.iId, { sState: 'done', nPct: 100 }), setVersion((n) => n + 1)),
          (vErr) => patch(vTask.iId, { sState: 'error', sError: vErr.message }),
        )
        .finally(() => {
          nRunning.current -= 1
          pump()
        })
    }
  }, [patch, markActive])

  const upload = useCallback(
    async (pItems, pTarget) => {
      const ask = startAsk()
      const vDirs = new Map([['', pTarget.iFolder]]) // jalur -> id folder, atau sSKIP
      const vNames = new Map() // jalur -> nama yang sudah ada di sana
      const namesOf = async (pKey) => {
        if (!vNames.has(pKey)) vNames.set(pKey, await loadNames({ iFolder: vDirs.get(pKey), sSpace: pTarget.sSpace }))
        return vNames.get(pKey)
      }
      const folderFor = async (pPath) => {
        const sKey = pPath.join('/')
        if (!vDirs.has(sKey)) {
          const sName = pPath[pPath.length - 1]
          const iParent = await folderFor(pPath.slice(0, -1))
          if (iParent === sSKIP) return vDirs.set(sKey, sSKIP) && sSKIP
          const { Folders: aList } = await namesOf(pPath.slice(0, -1).join('/'))
          const vOld = findSame(aList, sName)
          const sChoice = vOld ? await ask({ sMode: 'upload', bFolder: true, vOld, vNew: {}, sKeepName: nextName(aList, sName, true), bMore: false }) : 'keep'
          if (sChoice === 'skip') return vDirs.set(sKey, sSKIP) && sSKIP
          if (sChoice === 'merge') vDirs.set(sKey, vOld.Id)
          else {
            const vNew = await apiPost('/vault/folders', { name: sName, parentId: iParent, space: pTarget.sSpace, keep: true })
            aList.push(vNew)
            vNames.set(sKey, { Folders: [], Files: [] })
            vDirs.set(sKey, vNew.Id)
            setVersion((n) => n + 1)
          }
        }
        return vDirs.get(sKey)
      }
      let nFiles = 0
      for (const [i, { file, aPath }] of pItems.entries()) {
        const iId = iNext.current++
        const sName = file?.name ?? aPath[aPath.length - 1]
        const fail = (pError) => setTasks((a) => [...a, { iId, sName, sState: 'error', sError: pError }])
        if (file && ++nFiles > nMAX_FILES) {
          fail('tooMany')
          break
        }
        const sReject = file && rejectReason(file)
        if (sReject) {
          fail(sReject)
          continue
        }
        try {
          const iFolder = await folderFor(aPath)
          if (!file || iFolder === sSKIP) continue
          const { Files: aList } = await namesOf(aPath.join('/'))
          const vOld = findSame(aList, sName)
          // Dua file bernama sama dalam satu unggahan: yang kedua langsung diberi angka
          const sConflict = vOld?.Id ? await ask({ sMode: 'upload', bFolder: false, vOld, vNew: { size: file.size, updated: file.lastModified }, sKeepName: nextName(aList, sName), bMore: i < pItems.length - 1 }) : 'keep'
          if (sConflict === 'skip') continue
          if (sConflict === 'replace') aList.splice(aList.indexOf(vOld), 1, { Name: sName })
          else aList.push({ Name: vOld ? nextName(aList, sName) : sName })
          const vTask = { iId, file, sName, vTarget: { iFolder, sSpace: pTarget.sSpace, sConflict } }
          setTasks((a) => [...a, { ...vTask, sState: 'wait', nPct: 0 }])
          aQueue.current.push(vTask)
          pump()
        } catch (vErr) {
          fail(vErr.message)
        }
      }
    },
    [pump, startAsk],
  )

  const nBusy = aTasks.filter((v) => v.sState === 'wait' || v.sState === 'work').length
  const nDone = aTasks.filter((v) => v.sState === 'done').length
  const nError = aTasks.filter((v) => v.sState === 'error').length

  useEffect(() => {
    if (nVersion) window.dispatchEvent(new Event('storage-changed'))
  }, [nVersion])

  useEffect(() => {
    setUploads(nBusy)
    if (!nBusy) return undefined
    const warn = (e) => !isLeaving() && e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => {
      setUploads(0)
      window.removeEventListener('beforeunload', warn)
    }
  }, [nBusy])

  // Semua berhasil: panel menutup sendiri supaya tidak menutupi halaman
  useEffect(() => {
    if (nBusy || nError || !nDone) return undefined
    const iTimer = setTimeout(() => setTasks([]), 5000)
    return () => clearTimeout(iTimer)
  }, [nBusy, nError, nDone])

  function retry(pTask) {
    patch(pTask.iId, { sState: 'wait' })
    aQueue.current.push(pTask)
    pump()
  }

  const vValue = useMemo(() => ({ upload, nVersion }), [upload, nVersion])
  return (
    <UploadContext.Provider value={vValue}>
      {children}
      {aTasks.length > 0 && (
        <section aria-live="polite" className="uploads">
          <div className="uploads-head">
            <b className="flex-1">
              {nBusy ? t('uploading', { n: nBusy }) : t('uploadDone', { n: nDone })}
              {nError > 0 && <span className="block text-sm font-normal text-danger">{t('uploadIssue', { n: nError })}</span>}
            </b>
            {!nBusy && <IconButton sIcon="close" sLabel={t('close')} onClick={() => setTasks([])} />}
          </div>
          <ul className="uploads-list">
            {aTasks.map((v) => (
              <li key={v.iId}>
                <span className="flex items-center gap-3">
                  <span className="min-w-0 flex-1 truncate">{v.sName}</span>
                  {v.sState === 'done' && <Icon sName="check" className="icon text-success" />}
                  {v.sState === 'wait' && <span className="text-sm text-muted">{t('waiting')}</span>}
                  {v.sState === 'work' && <span className="text-sm tabular-nums text-muted">{v.nPct}%</span>}
                  {v.sState === 'error' && v.file && <TextButton onClick={() => retry(v)}>{t('retry')}</TextButton>}
                </span>
                {v.sState === 'work' && <span className="bar"><span style={{ width: `${v.nPct}%` }} /></span>}
                {v.sState === 'error' && <span className="block text-sm text-danger">{t(v.sError, { ext: v.sName.includes('.') ? `.${v.sName.split('.').pop()}` : '' })}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </UploadContext.Provider>
  )
}

// eslint-disable-next-line react/only-export-components
export const useUpload = () => useContext(UploadContext)
