// =========================
// KONFIRMASI sebelum tindakan berisiko, di tengah layar. Tombol merah untuk yang berbahaya.
// const ask = useConfirm(); if (!(await ask({ sTitle, sBody, sOk, bDanger, aNames }))) return
// =========================
import { createContext, useCallback, useContext, useState } from 'react'
import Modal from './Modal.jsx'
import { usePrefs } from './PrefsContext.jsx'
import { Button } from './ui.jsx'

const ConfirmContext = createContext(null)
const nNAMES = 5

export function ConfirmProvider({ children }) {
  const { t } = usePrefs()
  const [vAsk, setAsk] = useState(null)
  const ask = useCallback((pOptions) => new Promise((fnDone) => setAsk({ ...pOptions, fnDone })), [])
  const answer = (pYes) => (vAsk.fnDone(pYes), setAsk(null))
  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      {vAsk && (
        <Modal sTitle={vAsk.sTitle} sClass="ask" onClose={() => answer(false)}>
          {vAsk.sBody && <p className="text-muted">{vAsk.sBody}</p>}
          {vAsk.aNames?.length > 0 && (
            <ul className="ask-list">
              {vAsk.aNames.slice(0, nNAMES).map((s, i) => <li key={i} className="truncate">{s}</li>)}
              {vAsk.aNames.length > nNAMES && <li className="text-muted">{t('andMore', { n: vAsk.aNames.length - nNAMES })}</li>}
            </ul>
          )}
          <div className="ask-foot">
            <Button sKind="plain" onClick={() => answer(false)}>{t('cancel')}</Button>
            <Button autoFocus sKind={vAsk.bDanger ? 'danger-full' : 'primary'} onClick={() => answer(true)}>{vAsk.sOk}</Button>
          </div>
        </Modal>
      )}
    </ConfirmContext.Provider>
  )
}

// eslint-disable-next-line react/only-export-components
export const useConfirm = () => useContext(ConfirmContext)
