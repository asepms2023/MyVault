// =========================
// PERANGKAT SAYA: daftar, cabut, keluar
// =========================
import { useCallback, useEffect, useState } from 'react'
import { apiFetch, apiPost } from '../../shared/api.service.js'
import { useAuth } from '../../shared/AuthContext.jsx'
import { useConfirm } from '../../shared/Confirm.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { useToast } from '../../shared/Toast.jsx'
import { Button, Notice, TextButton } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import PasswordConfirm from './PasswordConfirm.jsx'
import Section from './Section.jsx'

export default function DevicesSection() {
  const { t, sLang } = usePrefs()
  const { logout } = useAuth()
  const { bBusy, sError, run, runLoad } = useAction()
  const [aDevices, setDevices] = useState(null)
  const [vTarget, setTarget] = useState(null) // perangkat yang akan dicabut
  const toast = useToast()
  const ask = useConfirm()

  const load = useCallback(() => runLoad(async () => setDevices(await apiFetch('/account/devices'))), [runLoad])
  useEffect(() => {
    load()
  }, [load])

  async function revoke(pPassword) {
    await apiPost(`/account/devices/${vTarget.DeviceId}/revoke`, { password: pPassword })
    setTarget(null)
    toast.success(t('revoked'))
    await load()
  }

  const outAll = async () => {
    if (await ask({ sTitle: t('outAllAsk'), sBody: `${t('outAllHint')}.`, sOk: t('outAll'), bDanger: true })) run(() => logout(true))
  }
  const when = (pDate) =>
    new Date(pDate).toLocaleString(sLang === 'EN' ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

  return (
    <Section sTitle={t('devices')}>
      <Notice>{sError}</Notice>
      <ul className="rows">
        {aDevices?.map((v) => (
          <li key={v.DeviceId}>
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="font-semibold">{v.Name}{v.Passkey && <span className="pill ok ml-2">{t('bioBadge')}</span>}</p>
                <p className="text-sm text-muted">
                  {t(v.Trusted ? 'trusted' : 'untrusted')}. {v.Current ? t('thisDevice') : t('lastUsed', { t: when(v.LastUsed) })}.
                </p>
              </div>
              {!v.Current && <TextButton onClick={() => setTarget(v)}>{t('revoke')}</TextButton>}
            </div>
            {vTarget?.DeviceId === v.DeviceId && (
              <div className="pt-3">
                <PasswordConfirm sTitle={t('revokeNamed', { name: v.Name })} sAction={t('revoke')} onConfirm={revoke} onCancel={() => setTarget(null)} />
              </div>
            )}
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button sKind="plain" bBusy={bBusy} onClick={() => run(() => logout(false))}>{t('outDevice')}</Button>
        <Button sKind="danger" bBusy={bBusy} onClick={outAll}>{t('outAll')}</Button>
      </div>
      <p className="text-sm text-muted">{t('outAllHint')}.</p>
    </Section>
  )
}
