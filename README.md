# Tuition Manager

A local, single-teacher fee ledger for the existing GitHub Pages path `/tuition-manager/`. Use a recent Node 22.18+ or 24 release and pnpm.

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm build
pnpm preview
```

Use the preview URL with the repository path appended. The service worker only registers in production builds. Open online once and check **Settings → Offline access** before disconnecting. After a new version has finished installing, save any work and use **Update ready** or close all application tabs.

## Records and privacy

The app starts empty. IndexedDB is specific to this browser profile and origin. Other people using the same unlocked browser may read the records. Keep backups private. Go to **Settings → Backup and restore** before changing phones, clearing storage or upgrading. Check the JSON file is saved. The restore preview compares records at the same date. Confirming the replacement overwrites all current records in one transaction.

The database upgrade keeps existing IDs and receipts and removes the old name-based purge. Fill missing villages from the student profiles. Existing service periods retain historical student rates. From migration onward new periods use the shared ₹100 rate or a scheduled rate. Legacy payments without a billing month use receipt entry order, allocating complete months oldest first. Receipts with ambiguous amounts remain in cash totals and appear for manual review without clearing cycles. Check these against the original records before making corrections.

## Fee rules

- Fees mature on monthly anniversaries in Asia/Kolkata. A short month never changes the original admission day.
- Cash is grouped by payment date. Monthly coverage includes prepaid cycles, and outstanding balances include inactive students’ unpaid debt.
- Cash and UPI label existing payments. The app never moves funds. A reversal reopens only the dates covered by that receipt.
- Reminders refresh when open. Closed-app alerts are not guaranteed. A WhatsApp draft goes to the share screen only when requested. Check the conversation yourself before sending.

## Manual checks with fictional records

1. Use a fresh browser profile. Admit a student on 1 January with the test clock set to 31 January. Mark the upcoming reminder read. On 1 February the new unread fee is ₹100.
2. Enter ₹50. Check that no receipt is created. With the clock on 1 March, record ₹300. Confirm ₹200 debt settled, ₹100 advance and 1 May as the next unpaid date. Reverse it and check the two matured months reopen.
3. Review the same payment in two tabs. Confirm in one, then the other. The second tab must ask for review and persist no duplicate.
4. Export and restore into another browser profile. Compare IDs, receipt dates and totals. Check a file with a missing student reference is rejected without replacing anything.
5. After the app reports ready, go offline, reload a profile URL, add a student, close the tab and reopen the site. Check the saved record and reconnect.
