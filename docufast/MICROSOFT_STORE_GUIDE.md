# DocuFast on the Microsoft Store (Windows)

The customer app (app.docufastindia.com) is a PWA, so it goes to the Microsoft Store as an
MSIX package made by PWABuilder. The package only opens the website, so every Vercel update shows
in the Windows app at once. You only send a new package when the manifest changes (name, icons,
shortcuts, file handlers, share target).

## Ready in the code (branch `microsoft-store-prep`)
| Item | File |
|---|---|
| 1024 px app icon on a white disc (reads on light and dark taskbars) | `public/icons/icon-any-1024.png`, `icon-any-512.png` |
| "Print a document" jump-list shortcut (right-click the taskbar icon) | `public/manifest.json` |
| "Open with DocuFast" for PDF, JPG, PNG and Word files (File Explorer right-click) | `file_handlers` in the manifest, `src/lib/fileLaunch.js` |
| Edge sidebar size | `edge_side_panel` |
| Store tile 300 x 300 | `store-assets/microsoft/store-tile-300.png` |
| Store hero art 1920 x 1080 | `store-assets/microsoft/super-hero-1920x1080.png` |

"Open with DocuFast" reuses the Share -> DocuFast flow: files stay on the PC until the customer
picks a shop and orders. Phones and normal browsers are not affected.

## Steps (only you can do these)
1. Microsoft account: use a personal one (not work/school).
2. Developer account: start at storedeveloper.microsoft.com (the new flow has no fee).
   - Individual: government ID + selfie on your phone.
   - Company: Udyam certificate or other business document, and an email on @docufastindia.com.
3. Partner Center > Apps and games > New product > MSIX or PWA app > reserve "DocuFast".
4. Product management > Product identity: copy Package ID, Publisher ID, Publisher display name.
5. pwabuilder.com > enter https://app.docufastindia.com > Package for stores > Windows >
   paste the three values, version 1.0.0 > Download. The zip has a .msixbundle and a
   .classic.appxbundle.
6. Partner Center submission: pricing Free, all markets (or India only), age rating questionnaire,
   privacy policy https://app.docufastindia.com/privacy, upload both packages, store listing,
   screenshots (PNG, 1366 x 768 or larger, at least 4), note Razorpay as the third-party payment
   provider, submit. Review usually takes 24 to 48 hours.

## Before submitting
- Merge this branch so the live manifest has the new icons and file handlers, then run PWABuilder.
- Take screenshots on a Windows PC from the installed app, with no real customer data.
