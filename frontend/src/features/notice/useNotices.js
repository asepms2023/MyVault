// Daftar notifikasi per halaman, dipakai lonceng (3 baris) dan halaman Notifikasi
import { useCallback, useState } from 'react'
import { apiFetch, apiPost } from '../../shared/api.service.js'
import { usePrefs } from '../../shared/PrefsContext.jsx'
import { useToast } from '../../shared/Toast.jsx'
import useAction from '../../shared/useAction.js'

export default function useNotices(nSize, onChanged) {
  const { t } = usePrefs()
  const toast = useToast()
  const { bBusy, sError, run, runLoad } = useAction()
  const [vData, setData] = useState(null) // { Items, Page, Pages, Counts }
  const [sTab, setTab] = useState('all') // all | new | read

  const load = useCallback(
    (pTab, pPage) => runLoad(async () => {
      setTab(pTab)
      setData(await apiFetch(`/notices?tab=${pTab}&page=${pPage}&size=${nSize}`))
    }),
    [runLoad, nSize],
  )
  const change = (pPath, pBody) => run(async () => {
    await apiPost(`/notices/${pPath}`, pBody)
    onChanged?.()
    await load(sTab, vData.Page)
  })
  return {
    vData, sTab, bBusy, sError, load,
    mark: (pIds, pRead = true) => change('mark', { ids: pIds, read: pRead }),
    // Masuk Sampah; bisa dibatalkan langsung dari pesannya
    remove: (pBody) => run(async () => {
      const { Done: nDone, Id: iBatch } = await apiPost('/notices/remove', pBody)
      const again = async () => (onChanged?.(), await load(sTab, vData.Page))
      await again()
      if (nDone) toast.success(t('trashed', { name: t('nNoticesOf', { n: nDone }) }), { sLabel: t('undo'), onPick: () => run(async () => (await apiPost('/vault/trash/restore', { kind: 'NOTICE', id: iBatch }), await again())) })
    }),
  }
}
