// Daftar notifikasi per halaman, dipakai lonceng (3 baris) dan halaman Notifikasi
import { useCallback, useState } from 'react'
import { apiFetch, apiPost } from '../../shared/api.service.js'
import useAction from '../../shared/useAction.js'

export default function useNotices(nSize, onChanged) {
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
    remove: (pBody) => change('remove', pBody),
  }
}
