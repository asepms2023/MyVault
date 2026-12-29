// =========================
// DIALOG BAGIKAN: tujuan -> nama, waktu, file yang boleh dilihat -> link jadi
// File bertanda sensitif TIDAK dicentang secara bawaan.
// =========================
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiFetch, apiPost } from '../../shared/api.service.js'
import { useAuth } from '../../shared/AuthContext.jsx'
import { formatDate } from '../../shared/format.js'
import Icon from '../../shared/Icon.jsx'
import Modal from '../../shared/Modal.jsx'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { Button, Field, Notice } from '../../shared/ui.jsx'
import useAction from '../../shared/useAction.js'
import DaysPicker from './DaysPicker.jsx'
import FileChecks from './FileChecks.jsx'
import MarkBox from './MarkBox.jsx'
import { markText, runMarks } from './marks.js'
import ShareLink from './ShareLink.jsx'

function Choice({ sIcon, sLabel, sHint, sBadge, onClick }) {
  return (
    <button type="button" className="choice" onClick={onClick}>
      <span className="store-icon"><Icon sName={sIcon} /></span>
      <span className="min-w-0 flex-1">
        <b>{sLabel}</b>
        <small>{sHint}</small>
        {sBadge && <span className="pill">{sBadge}</span>}
      </span>
      <Icon sName="right" className="icon-sm text-muted" />
    </button>
  )
}

function Part({ sIcon, sTitle, children }) {
  return (
    <section className="space-y-4">
      <h3 className="part-title"><Icon sName={sIcon} /> {sTitle}</h3>
      {children}
    </section>
  )
}

export default function ShareDialog({ aRefs, onClose }) {
  const { t, sLang } = usePrefs()
  const { vUser } = useAuth()
  const vNavigate = useNavigate()
  const { bBusy, sError, run, runLoad } = useAction()
  const [sStep, setStep] = useState('type') // type | form | add | done
  const [sType, setType] = useState('JOB')
  const [aFiles, setFiles] = useState(null)
  const [aLive, setLive] = useState([]) // link yang masih aktif, untuk "tambahkan ke link yang ada"
  const [aShown, setShown] = useState([])
  const [sName, setName] = useState(vUser.DisplayName)
  const [sCompany, setCompany] = useState('')
  const [nDays, setDays] = useState(14)
  const [vShare, setShare] = useState(null)
  const [bMark, setMark] = useState(true)
  const [sMark, setMarkText] = useState(null) // null = mengikuti tujuan link
  const [vStep, setMarkStep] = useState(null)
  const [aFailed, setFailed] = useState([])
  const aItems = useMemo(() => aRefs.map(({ kind, id }) => ({ kind, id })), [aRefs])

  useEffect(() => {
    runLoad(async () => {
      const [aNew, aShares] = await Promise.all([apiPost('/shares/preview', { items: aItems }), apiFetch('/shares')])
      setFiles(aNew)
      setShown(aNew.filter((v) => !v.Sensitive).map((v) => v.Id))
      setLive(aShares.filter((v) => v.State === 'ACTIVE'))
    })
  }, [aItems, runLoad])

  const pickType = (pType) => {
    setType(pType)
    setDays(pType === 'JOB' ? 14 : 7)
    setStep('form')
  }
  const hidden = () => aFiles.filter((v) => !aShown.includes(v.Id)).map((v) => v.Id)
  const autoText = (v) => markText(v, t, formatDate(new Date(), sLang))
  // File sensitif yang belum dicentang ikut diberi tanda, supaya tetap aman saat dicentang belakangan
  const marks = (pText) => (bMark ? { marks: aFiles.filter((v) => v.Sensitive && v.CanMark).map((v) => v.Id), mark: pText } : {})
  const finish = async (pShare) => {
    setShare(pShare)
    if (pShare.Files.some((v) => v.Mark && !v.MarkReady)) {
      setFailed(await runMarks({ iShare: pShare.Id, bRetry: true, onStep: (n, m) => setMarkStep({ n, m }) }))
      setMarkStep(null)
    }
    setStep('done')
  }
  const sAutoMark = autoText({ Type: sType, Company: sCompany, Name: sName })
  const create = () => run(async () => finish(vShare ?? await apiPost('/shares', { type: sType, name: sName, company: sCompany, days: nDays, items: aItems, hidden: hidden(), ...marks(sMark ?? sAutoMark) })))
  const addTo = (pShare) => run(async () => finish(await apiPost(`/shares/${pShare.Id}/files`, { items: aItems, hidden: hidden(), ...marks(autoText(pShare)) })))

  const bJob = sType === 'JOB'
  const sWhat = aRefs.length === 1 && aRefs[0].name ? `"${aRefs[0].name}"` : t('nItems', { n: aRefs.length })
  const aSensitive = aFiles?.filter((v) => v.Sensitive && aShown.includes(v.Id)) ?? []
  const vChecks = aFiles && (
    <div className="space-y-3">
      <FileChecks aFiles={aFiles} aShown={aShown} setShown={setShown} bMark={bMark && aSensitive.some((v) => v.CanMark)} />
      {aSensitive.length > 0 && <MarkBox aFiles={aSensitive} bOn={bMark} setOn={setMark} sText={sMark ?? sAutoMark} setText={setMarkText} bAuto={sStep === 'add'} />}
      {vStep && <p role="status" className="text-sm text-muted">{t('marking', vStep)}</p>}
    </div>
  )
  const vTitles = { type: 'shareWhat', form: 'shareSetup', add: 'shareAddTo', done: 'shareReady' }
  const sKicker = sStep === 'type' ? t('stepOf', { n: 1, m: 2 }) : sStep === 'form' ? t('stepOf', { n: 2, m: 2 }) : ''
  return (
    <Modal sTitle={t(vTitles[sStep], { name: sWhat })} sKicker={sKicker} sClass={sStep === 'form' || sStep === 'add' ? 'wide' : ''} onClose={onClose}>
      {!aFiles && !sError && <p className="text-muted">{t('opening')}</p>}
      {!aFiles && <Notice>{sError}</Notice>}
      {aFiles && sStep === 'type' && (
        <div className="space-y-3">
          <Choice sIcon="briefcase" sLabel={t('forJob')} sHint={t('forJobHint')} sBadge={t('validFor', { n: 14 })} onClick={() => pickType('JOB')} />
          <Choice sIcon="share" sLabel={t('forOther')} sHint={t('forOtherHint')} sBadge={t('validFor', { n: 7 })} onClick={() => pickType('OTHER')} />
          {aLive.length > 0 && <Choice sIcon="plus" sLabel={t('shareAddTo')} sHint={t('shareAddHint')} onClick={() => setStep('add')} />}
        </div>
      )}
      {aFiles && sStep === 'form' && (
        <form onSubmit={(e) => (e.preventDefault(), create())}>
          <div className="space-y-7">
            <Part sIcon="users" sTitle={t('partPeople')}>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field sLabel={t(bJob ? 'companyName' : 'purpose')} sHint={bJob ? undefined : t('optional')} autoFocus maxLength={80} value={sCompany} onChange={(e) => setCompany(e.target.value)} required={bJob} />
                <Field sLabel={t('yourName')} maxLength={80} value={sName} onChange={(e) => setName(e.target.value)} required />
              </div>
            </Part>
            <Part sIcon="clock" sTitle={t('partTime')}><DaysPicker nDays={nDays} onChange={setDays} /></Part>
            <Part sIcon="file" sTitle={t('partFiles')}>{vChecks}</Part>
          </div>
          <div className="modal-foot">
            <Notice>{sError}</Notice>
            <div className="flex flex-wrap gap-3">
              <Button type="submit" bBusy={bBusy} disabled={Number.isNaN(nDays) || !aShown.length || (bMark && aSensitive.some((v) => v.CanMark) && !(sMark ?? sAutoMark).trim())}>{t('makeLink')}</Button>
              <Button sKind="plain" onClick={() => setStep('type')}>{t('back')}</Button>
            </div>
          </div>
        </form>
      )}
      {aFiles && sStep === 'add' && (
        <div className="space-y-5">
          <p className="text-muted">{t('shareAddNote')}</p>
          {vChecks}
          <div className="space-y-2">
            {aLive.map((v) => (
              <button key={v.Id} type="button" disabled={bBusy} onClick={() => addTo(v)} className="choice"><span className="store-icon"><Icon sName="share" /></span><b className="min-w-0 flex-1 truncate">{v.Title}</b><Icon sName="plus" /></button>
            ))}
          </div>
          <Notice>{sError}</Notice>
          <Button sKind="plain" onClick={() => setStep('type')}>{t('back')}</Button>
        </div>
      )}
      {sStep === 'done' && vShare && (
        <>
          <p className="mb-3 font-semibold break-words">{vShare.Title}</p>
          {aFailed.length > 0 && <div className="mb-4"><Notice>{t('markFailedList', { names: aFailed.join(', ') })}</Notice></div>}
          <ShareLink vShare={vShare} />
          <div className="modal-foot">
            <button type="button" className="link flex w-full items-center justify-between" onClick={() => vNavigate(`/shares/${vShare.Id}`)}>{t('manageLink')} <Icon sName="right" className="icon-sm" /></button>
          </div>
        </>
      )}
    </Modal>
  )
}
