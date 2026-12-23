// Langkah "Masukkan kode" yang dipakai bersama oleh daftar, lupa password, dan email kedua
import { useEffect, useState } from 'react'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Button, CodeInput, Notice, TextButton } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import useCountdown, { formatMmSs } from '../../shared/useCountdown.js'

export default function OtpStep({ sInfo, vTiming, onVerify, onResend }) {
  const { t } = usePrefs()
  const { bBusy, sError, run } = useAction()
  const [sOtp, setOtp] = useState('')
  const [nValid, setValid] = useCountdown()
  const [nResend, setResend] = useCountdown()

  useEffect(() => {
    setValid(vTiming.ValidSeconds)
    setResend(vTiming.ResendSeconds)
  }, [vTiming, setValid, setResend])

  const verify = (pOtp) => run(() => onVerify(pOtp), () => setOtp(''))

  return (
    <form onSubmit={(e) => (e.preventDefault(), verify(sOtp))} className="space-y-5">
      <p>{sInfo}</p>
      <CodeInput sLabel={t('codeLabel')} sValue={sOtp} onChange={setOtp} onFull={verify} bBusy={bBusy} />
      <p className="text-sm tabular-nums text-muted">{nValid > 0 ? t('codeExpires', { t: formatMmSs(nValid) }) : t('codeExpired')}</p>
      <Notice>{sError}</Notice>
      <Button type="submit" bBusy={bBusy} disabled={sOtp.length !== 6 || nValid <= 0} className="w-full">
        {t('continue')}
      </Button>
      <TextButton
        disabled={nResend > 0 || bBusy}
        onClick={() => run(async () => (setOtp(''), await onResend()), (vErr) => vErr.aData?.RetryAfter && setResend(vErr.aData.RetryAfter))}
      >
        {nResend > 0 ? t('resendIn', { n: nResend }) : t('resend')}
      </TextButton>
    </form>
  )
}
