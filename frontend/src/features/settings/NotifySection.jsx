// =========================
// PENGATURAN > NOTIFIKASI (per akun): matrix seperti myfinaa
// - Email utama mati = tidak ada email, kecuali kode verifikasi dan password diganti
// - Tiap jenis: saklar Aktif + lonceng (aplikasi) dan amplop (email) untuk tiap waktu
// - Laptop: tabel. HP: kartu per jenis, karena 6 kolom tidak muat.
// =========================
import { Fragment, useEffect, useState } from 'react'
import { apiFetch, apiPut } from '../../shared/api.service.js'
import { useAuth } from '../../shared/AuthContext.jsx'
import Icon from '../../shared/Icon.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { useToast } from '../../shared/Toast.jsx'
import { Button, Notice } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import { aDATE_SLOTS, slotLabel } from '../warranty/warrantyDates.js'

const aGROUPS = ['WARRANTY', 'SHARE', 'SYSTEM']
const vWAYS = { App: ['bell', 'viaApp'], Email: ['mail', 'viaEmail'] }

function Switch({ bOn, sLabel, onChange }) {
  return <input type="checkbox" role="switch" className="switch" aria-label={sLabel} checked={bOn} onChange={(e) => onChange(e.target.checked)} />
}

function Way({ sWay, bOn, sLabel, bDisabled, onPick, children }) {
  return (
    <button type="button" aria-pressed={bOn} aria-label={sLabel} title={sLabel} disabled={bDisabled} onClick={onPick} className={`way ${children ? 'wide' : ''}`}>
      {children ?? <Icon sName={vWAYS[sWay][0]} className="icon-xs" />}
    </button>
  )
}

export default function NotifySection() {
  const { t } = usePrefs()
  const { vUser } = useAuth()
  const toast = useToast()
  const { bBusy, sError, run, runLoad } = useAction()
  const [vData, setData] = useState(null)
  const [vSaved, setSaved] = useState(null)
  useEffect(() => {
    runLoad(async () => {
      const v = await apiFetch('/account/notify')
      setData(v)
      setSaved(v)
    })
  }, [runLoad])
  if (!vData) return <section className="card section"><p className="text-muted">{sError || t('opening')}</p></section>

  const bDirty = JSON.stringify(vData) !== JSON.stringify(vSaved)
  const change = (pKind, fn) => setData((d) => ({ ...d, Kinds: d.Kinds.map((k) => (k.Kind === pKind ? fn(k) : k)) }))
  const flip = (k, s, sWay) => change(k.Kind, (o) => ({ ...o, Slots: { ...o.Slots, [s]: { ...o.Slots[s], [sWay]: !o.Slots[s][sWay] } } }))
  const save = () => run(async () => {
    const vNew = await apiPut('/account/notify', { email: vData.Email, kinds: Object.fromEntries(vData.Kinds.map((k) => [k.Kind, { on: k.On, slots: Object.fromEntries(Object.entries(k.Slots).map(([s, v]) => [s, { app: v.App, email: v.Email }])) }])) })
    setData(vNew)
    setSaved(vNew)
    toast.success(t('saved'))
  })

  const slotName = (k, s) => (s === 'NOW' ? t('whenHappens') : slotLabel(s, t, k.Kind === 'WMONTH'))
  const way = (k, s, sWay, bText) => (
    <Way key={sWay} sWay={sWay} bOn={k.Slots[s][sWay] && (sWay === 'App' || vData.Email)} bDisabled={sWay === 'Email' && !vData.Email} sLabel={`${t(`kind${k.Kind}`)}, ${slotName(k, s)}, ${t(vWAYS[sWay][1])}`} onPick={() => flip(k, s, sWay)}>
      {bText ? (s === 'H0' && k.Kind === 'WMONTH' ? t('slotDay') : slotName(k, s)) : undefined}
    </Way>
  )
  const pair = (k, s) => <span className="ways">{k.Ways.map((sWay) => way(k, s, sWay))}</span>
  const toggle = (k) => <Switch bOn={k.On} sLabel={`${t(`kind${k.Kind}`)}, ${t('active')}`} onChange={(b) => change(k.Kind, (o) => ({ ...o, On: b }))} />
  const aRows = aGROUPS.map((g) => [g, vData.Kinds.filter((k) => k.Group === g)])
  const vAlways = ['mailCode', 'mailReset']

  return (
    <div className="min-w-0 space-y-3.5">
      <label className="card switch-row px-4 py-3">
        <span className="min-w-0"><b className="font-semibold">{t('mails')}</b><span className="block text-sm text-muted">{t('mailMaster', { email: vUser.EmailPrimary })}</span></span>
        <Switch bOn={vData.Email} sLabel={t('mails')} onChange={(b) => setData({ ...vData, Email: b })} />
      </label>
      <p className="legend">
        <span><Icon sName="bell" className="icon-xs" /> {t('viaApp')}</span><span><Icon sName="mail" className="icon-xs" /> {t('viaEmail')}</span><span>{t('tapToTurn')}</span>
      </p>

      <div className="card matrix-box laptop-only-block">
        <table className="matrix">
          <thead><tr><th>{t('colKind')}</th><th>{t('active')}</th>{aDATE_SLOTS.map((s) => <th key={s}>{slotLabel(s, t)}</th>)}</tr></thead>
          <tbody>
            {aRows.map(([g, aKinds]) => (
              <Fragment key={g}>
                <tr className="group"><th colSpan={8} scope="rowgroup">{t(`group${g}`)}</th></tr>
                {aKinds.map((k) => (
                  <tr key={k.Kind}>
                    <td><b className="font-semibold">{t(`kind${k.Kind}`)}</b><small>{t(`kind${k.Kind}Hint`)}</small></td>
                    <td>{toggle(k)}</td>
                    {!k.On ? <td colSpan={6} className="text-muted">{t('turnedOff')}</td>
                      : k.Slots.NOW ? <><td colSpan={3} className="text-muted">{t('noDate')}</td><td colSpan={3} className="end"><span className="text-muted">{t('whenHappens')}</span> {pair(k, 'NOW')}</td></>
                        : aDATE_SLOTS.map((s) => <td key={s}>{k.Slots[s] ? pair(k, s) : <span className="text-muted">–</span>}</td>)}
                  </tr>
                ))}
              </Fragment>
            ))}
            {vAlways.map((s) => (
              <tr key={s}><td><b className="font-semibold">{t(s)}</b><small>{t(`${s}Hint`)}</small></td><td><Icon sName="lock" className="icon-sm mx-auto text-muted" /></td><td colSpan={6} className="text-muted">{t('always')}</td></tr>
            ))}
          </tbody>
        </table>
      </div>

      {aRows.map(([g, aKinds]) => (
        <section key={g} className="card kind-card phone-block-only">
          <h2 className="kind-group">{t(`group${g}`)}</h2>
          {aKinds.map((k) => (
            <div key={k.Kind} className="kind">
              <div className="flex items-start justify-between gap-3">
                <span className="min-w-0"><b className="font-semibold">{t(`kind${k.Kind}`)}</b><small>{t(`kind${k.Kind}Hint`)}</small></span>
                {toggle(k)}
              </div>
              {k.On && (k.Slots.NOW ? <div className="mt-2 flex items-center gap-2.5 text-sm text-muted">{t('whenHappens')} {pair(k, 'NOW')}</div> : k.Ways.map((sWay) => (
                <div key={sWay} className="kind-line"><Icon sName={vWAYS[sWay][0]} className="icon-sm text-muted" /><span>{Object.keys(k.Slots).map((s) => <Fragment key={s}>{way(k, s, sWay, true)}</Fragment>)}</span></div>
              )))}
            </div>
          ))}
        </section>
      ))}
      <p className="text-sm text-muted">{t('notifyFoot')} <span className="phone-inline-only">{t('mailAlwaysPhone')}</span></p>
      <Notice>{sError}</Notice>
      <div className="flex gap-3">
        <Button bBusy={bBusy} disabled={!bDirty} onClick={save}>{t('save')}</Button>
        <Button sKind="plain" disabled={!bDirty || bBusy} onClick={() => setData(vSaved)}>{t('cancel')}</Button>
      </div>
    </div>
  )
}
