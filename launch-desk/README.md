# Baran Dashboard

Private web app and installable PWA for Baran Software.

Phase 1 is the shell. Phase 2 is the partner directory, with private 1Password item links and no stored passwords. Phase 3 records income and expenses, including a receipt photo or PDF. Phase 4 shows cash-basis month and year totals, category totals, a ledger, and a CSV export. Phase 5 logs feature requests with the product, source, and status. Phase 6 checks whether each partner site answers and flags a renewal that is due within 30 days or overdue. A saved expense, income entry, or feature request can be corrected or removed. An expense records whether it was paid with a saved credit card, Zelle, or ACH / wire. Card numbers are not stored. Reminders can be added to iPhone Calendar, including the Florida annual report due May 1. Passwords stay in 1Password.

## Run

```bash
npm install
npm run dev
```

Open [http://127.0.0.1:43147](http://127.0.0.1:43147).

On iPhone: open in Safari, tap Share, then Add to Home Screen.
