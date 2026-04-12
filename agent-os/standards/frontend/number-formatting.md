---
TITLE: Number Formatting
AI_CONTEXT: Load when displaying numbers, currencies, or percentages in the UI.
DEPENDENCIES:
  - lib/utils/format-number.ts
TECH: [nextjs, react]
---

# Number Formatting

All user-visible numbers must use locale-aware formatting with comma thousands separators.

## Rules

1. **Plain numbers** use `formatNumber()` from `lib/utils/format-number.ts`. Example: `1234` displays as `1,234`.
2. **Currency** uses `formatCurrency()` from the same module. Example: `1234.5` displays as `$1,234.50`.
3. **Never** render raw `number.toString()` or template literals (`${count}`) for user-visible numbers that may exceed 999.
4. **Locale:** `en-US` (comma = thousands, period = decimal). If the project needs i18n, replace the hardcoded locale with one from user preferences.

## Where this applies

- Pagination summaries (total counts, "Showing X of Y")
- Dashboard metrics, KPIs, counters
- Table cell values (row counts, amounts, quantities)
- Form display values (read-only money fields)
- Toast/notification messages with counts

## Where this does NOT apply

- IDs, codes, phone numbers (formatting is domain-specific)
- Input fields (user types raw numbers; format on blur or display only)
- Internal logging (raw numbers are fine)

## Implementation

```ts
import { formatNumber, formatCurrency } from "@/lib/utils/format-number";

formatNumber(1234); // "1,234"
formatCurrency(1234.5); // "$1,234.50"
```

Both functions use `Intl.NumberFormat("en-US")` under the hood (singleton, no re-allocation per call).
