// =========================
// PULIHKAN CADANGAN: 1) apa akibatnya  2) PIN atau kode email, lalu tombol konfirmasi  3) hasil
// Kode yang sudah lengkap TIDAK langsung dijalankan; tombol Ya, pulihkan tetap harus ditekan.
// =========================
import { useEffect, useState } from 'react'
import { apiFetch, apiPost } from '../../shared/api.service.js'
import { useAuth } from '../../shared/AuthContext.jsx'
import { formatDay, timeAgo } from '../../shared/format.js'
import Modal from '../../shared/Modal.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Button, CodeInput, Notice, Segmented, TextButton } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import useCountdown from '../../shared/useCountdown.js'

function Effects({ vPlan, bNothing }) {
  const { t } = usePrefs()
  const more = (v) => v.Names.join(', ') + (v.Count > v.Names.length ? `, ${t('andMore', { n: v.Count - v.Names.length })}` : '')
  return (
    <ul className="effects">
      {[['Back', 'good'], ['Changed', 'good'], ['Lost', 'bad']].filter(([s]) => vPlan[s].Count > 0).map(([s, sTone]) => (
        <li key={s} className={sTone}><span>{t(`restore${s}`, { n: vPlan[s].Count })}<small>{more(vPlan[s])}</small></span></li>
      ))}
      {vPlan.Newer > 0 && <li><span>{t('restoreNewer', { n: vPlan.Newer })}</span></li>}
      {bNothing ? <li><span>{t('restoreWhyLost')}</span></li> : <><li><span>{t('restoreScope')}</span></li><li><span>{t('restoreSafe')}</span></li></>}
    </ul>
  )
}

export default function RestoreDialog({ vItem, bCanPin, onClose, onDone }) {
  const { t, sLang } = usePrefs()
  const { vUser } = useAuth()
  const { bBusy, sError, setError, run, runLoad } = useAction()
  const [vPlan, setPlan] = useState(null)
  const [sStep, setStep] = useState('effects') // effects | verify | done
  const [sMethod, setMethod] = useState(bCanPin ? 'pin' : 'email')
  const [bSent, setSent] = useState(false)
  const [sCode, setCode] = useState('')
  const [vResult, setResult] = useState(null)
  const [nResend, setResend] = useCountdown()
  const sDay = formatDay(vItem.At, sLang)

  useEffect(() => {
    runLoad(async () => setPlan(await apiFetch(`/backups/${vItem.Name}/preview`)))
  }, [vItem, runLoad])

  const send = () => run(async () => {
    setCode('')
    setResend((await apiPost('/backups/code')).ResendSeconds)
    setSent(true)
  }, (vErr) => {
    if (vErr.aData?.RetryAfter) setResend(vErr.aData.RetryAfter)
  })
  const pick = (s) => (setMethod(s), setCode(''), setError(''))
  const restore = () => run(async () => {
    setResult(await apiPost(`/backups/${vItem.Name}/restore`, { method: sMethod, code: sCode }))
    setStep('done')
    onDone()
  }, () => setCode(''))

  const bNothing = vPlan && !vPlan.Back.Count && !vPlan.Changed.Count
  return (
    <Modal sKicker={sStep === 'done' || bNothing ? null : t('stepOf', { n: sStep === 'effects' ? 1 : 2, m: 2 })} sTitle={sStep === 'done' ? t('restoreDone') : t('restoreAskBackup')} onClose={bBusy ? () => {} : onClose}>
      <p className="backup-pick"><b className="font-semibold">{sDay}</b><small>{timeAgo(vItem.At, sLang)} · {t('backupHas', { a: vItem.Files, b: vItem.Folders, c: vItem.Shares })}</small></p>
      {sStep === 'effects' && (
        <>
          {!vPlan && !sError && <p className="mt-4 text-muted">{t('restoreChecking')}</p>}
          {vPlan && bNothing && <p className="mt-4 font-semibold">{t(vPlan.Lost.Count ? 'restoreCannot' : 'restoreSame')}</p>}
          {vPlan && (!bNothing || vPlan.Lost.Count > 0) && <Effects vPlan={vPlan} bNothing={bNothing} />}
          <Notice>{sError}</Notice>
          <div className="mt-5 flex flex-wrap justify-end gap-3">
            <Button sKind="plain" onClick={onClose}>{t(bNothing ? 'close' : 'cancel')}</Button>
            {vPlan && !bNothing && <Button onClick={() => setStep('verify')}>{t('continue')}</Button>}
          </div>
        </>
      )}
      {sStep === 'verify' && (
        <form className="mt-4 space-y-4" onSubmit={(e) => (e.preventDefault(), sCode.length === 6 && restore())}>
          {bCanPin && <Segmented sLabel={t('verifyWith')} aOptions={[['pin', 'PIN'], ['email', t('emailCode')]]} sValue={sMethod} onChange={pick} />}
          {sMethod === 'email' && !bSent
            ? <><p>{t('restoreSend', { email: vUser.EmailPrimary })}</p><Button className="w-full" bBusy={bBusy} disabled={nResend > 0} onClick={send}>{nResend > 0 ? t('resendIn', { n: nResend }) : t('sendCode')}</Button></>
            : <>
                {sMethod === 'email' && <p>{t('codeSent', { email: vUser.EmailPrimary })}</p>}
                <CodeInput key={sMethod} bSecret={sMethod === 'pin'} sLabel={t(sMethod === 'pin' ? 'pinLabel' : 'codeLabel')} sValue={sCode} onChange={setCode} bBusy={bBusy} />
                {sMethod === 'email' && <TextButton disabled={nResend > 0 || bBusy} onClick={send}>{nResend > 0 ? t('resendIn', { n: nResend }) : t('resend')}</TextButton>}
              </>}
          <Notice>{sError}</Notice>
          <div className="flex flex-wrap justify-end gap-3">
            <Button sKind="plain" disabled={bBusy} onClick={() => (setStep('effects'), setCode(''), setError(''))}>{t('back')}</Button>
            <Button type="submit" sKind="danger" bBusy={bBusy} disabled={sCode.length !== 6}>{t('restoreYes')}</Button>
          </div>
        </form>
      )}
      {sStep === 'done' && (
        <>
          <p className="mt-4">{t('restoreResult', { a: vResult.Back, b: vResult.Changed })}{vResult.Lost > 0 && ` ${t('restoreLost', { n: vResult.Lost })}`}</p>
          <p className="mt-2 text-sm text-muted">{t('restoreUndo')}</p>
          <div className="mt-5 flex justify-end"><Button onClick={onClose}>{t('close')}</Button></div>
        </>
      )}
    </Modal>
  )
}
