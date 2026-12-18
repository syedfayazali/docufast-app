import { hideSplash } from '@/lib/splash'
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from '@/App.jsx'
import { useLang } from '@/lib/i18n'

// Redraw the whole app when the customer switches language.
function Root() {
  const { lang } = useLang()
  return <App key={lang} />
}
import '@/index.css'
// Telugu letters (downloaded only when Telugu text is on screen).
import '@fontsource/noto-sans-telugu/telugu-400.css'
import '@fontsource/noto-sans-telugu/telugu-600.css'
import '@fontsource/noto-sans-telugu/telugu-700.css'
import { consumeHandoff } from '@/lib/handoff'
import '@/lib/native'   // the DocuFast Android app's phone features (nothing in a browser)
import '@/lib/fileLaunch'   // Windows: "Open with DocuFast" on a PDF or photo (nothing elsewhere)

// Sign the customer in first when they arrive from the other address (payment hand-off).
consumeHandoff().finally(() => {
  ReactDOM.createRoot(document.getElementById('root')).render(
    <Root />
  )
})

// Lets the app be installed and shows an offline page (production only).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

// Never leave the splash up if something unexpected stops the app from starting.
setTimeout(hideSplash, 12000)
