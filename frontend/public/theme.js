try {
  document.documentElement.dataset.theme = localStorage.getItem('MYV_THEME') === 'DARK' ? 'dark' : 'light'
} catch {
  document.documentElement.dataset.theme = 'light'
}
