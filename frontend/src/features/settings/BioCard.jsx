// Saklar sidik jari / Face ID / Windows Hello untuk perangkat ini. Hanya tampil bila perangkatnya mendukung.
import { useCallback, useEffect, useState } from 'react'
import { apiFetch } from '../../shared/api.service.js'
import Icon from '../../shared/Icon.jsx'
import Modal from '../../shared/Modal.jsx'
import { bioAvailable, bioCancelled, bioRegister, bioRemove, sBioIcon, sBioKind } from '../../shared/passkey.js'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { useErrorToast, useToast } from '../../shared/Toast.jsx'
import { CodeInput, Notice } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'

function TurnOn({ onDone, onClose }) {
  const { t } = usePrefs()
  const [sPin, setPin] = useState('')
  const [sError, setError] = useState('')
  const [bBusy, setBusy] = useState(false)
  async function full(pPin) {
    setBusy(true)
    setError('')
    try {
      await bioRegister(pPin)
      onDone()
    } catch (vErr) {
      setPin('')
      setError(bioCancelled(vErr) ? t('bioCancelled') : vErr.nHttp ? vErr.message : t('bioFailed'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal sTitle={t('bioAsk', { name: t(`bio${sBioKind}`) })} onClose={onClose}>
      <div className="space-y-5">
        <p className="text-muted">{t('bioAskHint')}</p>
        <CodeInput bSecret sLabel={t('pinLabel')} sValue={sPin} onChange={setPin} onFull={full} bBusy={bBusy} />
        <Notice>{sError}</Notice>
      </div>
    </Modal>
  )
}

export default function BioCard() {
  const { t } = usePrefs()
  const toast = useToast()
  const { bBusy, sError, run, runLoad } = useAction()
  const [vDevice, setDevice] = useState(null) // terisi hanya bila perangkat ini mendukung
  const [bAsk, setAsk] = useState(false)
  useErrorToast(sError)
  const load = useCallback(() => runLoad(async () => {
    if (await bioAvailable()) setDevice((await apiFetch('/account/devices')).find((v) => v.Current) ?? null)
  }), [runLoad])
  useEffect(() => {
    load()
  }, [load])
  if (!vDevice) return null
  const sName = t(`bio${sBioKind}`)
  const done = (pText) => (setAsk(false), toast.success(t(pText, { name: sName })), load())
  return (
    <div className="mb-5 rounded-[14px] border border-line p-4">
      <label className="flex items-center gap-4">
        <span className="store-icon"><Icon sName={sBioIcon} /></span>
        <span className="min-w-0 flex-1">
          <b className="block font-semibold">{t('bioTitle', { name: sName })}</b>
          <span className="text-sm text-muted">{t(vDevice.Trusted ? 'bioHint' : 'bioNeedTrust')}</span>
        </span>
        <input type="checkbox" role="switch" className="switch" checked={vDevice.Passkey} disabled={bBusy || !vDevice.Trusted} onChange={() => (vDevice.Passkey ? run(async () => (await bioRemove(), done('bioIsOff'))) : setAsk(true))} />
      </label>
      <p className="mt-3 text-sm text-muted">{t('bioShared')}</p>
      {bAsk && <TurnOn onClose={() => setAsk(false)} onDone={() => done('bioIsOn')} />}
    </div>
  )
}
