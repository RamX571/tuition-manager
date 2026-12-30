# Tuition Manager

An installable, single-teacher fee book for GitHub Pages. The interface is in English and names and villages keep their original script. Records live in IndexedDB in the current browser. There is no server copy. Anyone with access to the unlocked browser can read them.

## Use the app

1. Open the site online. In Settings, check for **Ready offline** before going offline. Use the browser’s install option or Add to Home Screen where supported.
2. Tap **Add** and enter a name, village and admission date. Fees start at ₹100 a month. A January 31 admission has a February 28 or 29 due date, followed by March 31. All dates use Asia/Kolkata.
3. Choose **Collect Fees** on a profile. Record Cash or UPI already received. Review each covered due date. A ₹300 payment with ₹200 due covers the two oldest unpaid months and one advance month at the starting rate.
4. To correct a receipt, open Payment History and reverse it with a reason. The original allocation lines stay on file. A reversal does not move money.
5. Check the bell for in-app reminders. Delivery while the app is closed is not guaranteed. WhatsApp opens a draft. Check the message and choose the recipient yourself.
6. Export a backup weekly and before changing phones, browsers or site data. Verify that the JSON file was saved and store it privately. The file is readable without a password. Restore previews totals before replacing all records on this browser.

## Upgrade from the original app

Open the same Pages URL in the original browser. If an update is waiting, finish current entries and close all tabs for this app before reopening. Existing records are staged for review. Download the original file, verify the totals and confirm the upgrade. The old stores are cleared in the same transaction that verifies the upgraded records. A failed transaction leaves the old data intact.

- Previous students keep their IDs. Fill in their missing village from Edit. Missing stop dates for inactive students default to the upgrade date.
- Previous monthly prices continue for service periods already started through the upgrade day. Subsequent periods use the shared fee. Changes under Settings apply by service start and preserve earlier prepaid amounts.
- Old receipts keep their recorded amounts, numbers and period text. When a billing month is missing, the conversion assigns the recorded month count to the earliest open periods in entry order. Verify these assumptions before confirming. Invalid references or amounts that cannot be split into whole rupees stop the conversion.

## Development

Use Node 22.18+ or 24 and pnpm. Run `pnpm install --frozen-lockfile`, `pnpm test`, then `pnpm build`. Start the dev server with `pnpm dev`. For offline testing use `pnpm preview` and open the printed URL under `/tuition-manager/` on localhost. The production build creates a service worker and a versioned list of shell assets. The existing GitHub Actions workflow publishes the build from main.

Use a separate browser profile for testing. Check the dashboard and profile after a full payment, a reversal and an offline reload. Verify restored IDs, allocations and reminder stages against an export. Never commit backup files or private student records.
