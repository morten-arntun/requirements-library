// Applies the saved colour theme before the app loads, so a dark theme does not flash light.
// Same logic as src/ui/settings/theme.ts. External file because the CSP forbids inline scripts.
;(function () {
  try {
    var pref = localStorage.getItem('reqlib.theme')
    var dark = pref === 'dark' || (pref !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches)
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  } catch (e) {
    document.documentElement.dataset.theme = 'light'
  }
})()
