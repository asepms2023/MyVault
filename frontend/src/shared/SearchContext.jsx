// Pencarian di semua folder: diketik di bar atas (laptop) atau di halaman Berkas (HP), hasilnya di halaman Berkas
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import Icon from './Icon.jsx'
import { usePrefs } from './PrefsContext.jsx'

const SearchContext = createContext(null)
const isFiles = (s) => s === '/' || s === '/shared' || s.startsWith('/folder/')

export function SearchProvider({ children }) {
  const { pathname } = useLocation()
  const [sText, setText] = useState('')
  useEffect(() => {
    if (!isFiles(pathname)) setText('')
  }, [pathname])
  const vValue = useMemo(() => ({ sText, setText }), [sText])
  return <SearchContext.Provider value={vValue}>{children}</SearchContext.Provider>
}

// eslint-disable-next-line react/only-export-components
export const useSearch = () => useContext(SearchContext)

export function TopSearch() {
  const { t } = usePrefs()
  const { sText, setText } = useSearch()
  const { pathname } = useLocation()
  const vNavigate = useNavigate()
  const vInput = useRef(null)
  useEffect(() => {
    const key = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'k' || document.querySelector('.modal')) return
      e.preventDefault()
      vInput.current?.focus()
      vInput.current?.select()
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [])
  const change = (e) => {
    if (!isFiles(pathname)) vNavigate('/')
    setText(e.target.value)
  }
  return (
    <div className="search top-search laptop-only">
      <Icon sName="search" />
      <input ref={vInput} type="search" className="field-input" aria-label={t('searchHint')} placeholder={t('searchHint')} value={sText} onChange={change} />
      {!sText && <kbd>Ctrl K</kbd>}
    </div>
  )
}
