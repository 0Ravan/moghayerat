
# Features Registry & Standard Operating Procedure

This file serves as the single source of truth for the application's capabilities.
**CRITICAL RULE:** Any modification to the codebase must preserve these features unless explicitly instructed otherwise.

## 1. Core Business Logic (Reconciliation Engine)
- **Dual File Processing:** Ingests two separate Excel/CSV files (Party A and Party B).
- **Intelligent Parsing:**
  - Auto-detects headers or allows manual column mapping via `FileUpload` component.
  - **Reliable Date Conversion:** Converts Jalali (Persian) dates to Gregorian for internal logic while displaying them as Jalali. Supports various formats (YYYYMMDD, YYYY/MM/DD, Excel Serial).
  - **Financial Cleaning:** Cleans amounts (removes commas, converts Persian digits, handles parentheses for negative numbers).
- **Matching Algorithms:**
  - **One-to-One:** Matches single transactions based on Amount.
  - **Matching Modes:**
    - *Cross Match (Standard):* Debit in A matches Credit in B (and vice versa).
    - *Direct Match:* Debit matches Debit, Credit matches Credit.
  - **Advanced Sum Matching:** Recursively finds groups of transactions (One-to-Many, Many-to-One, Many-to-Many) that sum up to a target transaction.
  - **Calculation Exclusion:** Users can select transactions to exclude from all calculations (Totals, Reconciliation, Print). Excluded items are visually dimmed and strikethrough.
  - **Advanced Cross-Check Modal:** Double-clicking a transaction's date opens a modal showing transactions from the *opposing* file within a customizable date range (default 3 days). This modal lists *all* transactions (no amount filtering) to spot typos. Users can toggle exclusion status directly from this modal, immediately updating the dashboard.
- **Constraints & Filters:**
  - **Date Window:** Optional fuzzy matching within N days tolerance.
  - **Tracking Code:** Optional strict matching capability for reference numbers.
  - **Tolerance:** Handles floating-point discrepancies (epsilon tolerance).

## 2. User Interface & Experience
- **Layout:** Responsive dashboard with a collapsible settings sidebar and a main results area.
- **Visual Design:** Dark mode aesthetic (Navy/Slate background) with glassmorphism elements, particle effects, and animated transitions.
- **Data Grids (Transaction Tables):**
  - **Unified Mirror View:** 
    - Implemented a "Unified Row" architecture for the side-by-side comparison.
    - Both Account A and Account B rows are rendered within a single `<tr>` element, guaranteeing perfect vertical alignment regardless of content height.
    - Includes a central divider border.
    - Supports bucketed grouping by date ranges when "Daily" mode is active.
  - **Compact Inline Dashboard:** Replaced previous dashboards with a highly compact, 2-row layout.
    - Each row displays corresponding financial flows (Debit A vs Credit B, Credit A vs Debit B) in a single flex container.
    - **Smart Difference Badges:** Discrepancy amounts are displayed as **large, extra-bold pulsing badges** directly next to the larger amount, providing immediate visual context on which side has the excess.
    - **Smart Discrepancy Range:** Displays the exact date range (Start to End) where discrepancies occur based on daily aggregations.
    - Eliminates the central difference column to save space.
  - **Smart Month Filters with Breakdown Tooltips:** Monthly filter buttons are reactive to exclusion changes. Hovering reveals a detailed tooltip breaking down discrepancies into Debits vs Credits using dynamic account names defined by the user (no hardcoded "Bank" or "Ledger").
  - **Enhanced Daily Grouping:** In 'Daily' view, each day header shows an exact discrepancy badge. It compares the sum of filtered transactions for that day against the corresponding transactions in the other file.
    - **Green Badge:** Balanced (Zero Discrepancy).
    - **Red Pulsing Badge:** Discrepancy amount displayed.
  - **Multi-Select & Exclusion:** Checkboxes on rows allow selecting multiple items. A floating action bar appears to Toggle "Exclude from Calculations".
  - **Dynamic Column Widths (Auto-Fit):** Columns (Date, Amount, Row, Tracking) are set to `whitespace-nowrap` within a `table-auto` layout to perfectly fit their content without extra spacing.
  - **Fluid Description Column:** The 'Description' column header is set to `w-full` to occupy all remaining table space, while the cell content retains truncation rules.
  - **Fixed Description Column (Cell):** The 'Description' data cell is strictly set to `250px-300px` width, right-aligned, and truncated with an ellipsis (`...`). Users can see the full text by hovering over the cell (tooltip).
  - **Compact Padding:** Reduced padding (`p-2`) for a denser information display.
  - **Alignment:** All cells (headers, data, totals) are center-aligned for better readability (except Description which is right-aligned).
  - **Filtering:** Per-column text/numeric filters.
  - **Grouping Modes:** Toggle between 'Monthly' (Normal List) and 'Daily' (Grouped Blocks) views for unmatched items. Mirror View defaults to Normal List unless specifically grouped.
  - **Mirror View:** Side-by-side comparison of unmatched items from both files in a single view.
  - **Expandable Rows:** Grouped matches expand to show constituent transactions.
- **Feedback:** Loading spinners, success indicators, and interactive guide overlays.

## 3. Reporting & Export
- **Excel Export:** Generates a multi-sheet Excel file containing:
  - Matched items.
  - Unmatched items for A and B.
  - Mirror View (Side-by-side unmatched).
  - Support for Daily/Monthly grouping in export.
- **Printable Reports (`PrintModal` & `PrintLayout`):**
  - **Dynamic Account Names:** All reports use the user-defined account names instead of hardcoded "Bank" or "Ledger".
  - **Fixed data fields alignment and table layout in Print view:**
    - Uses `table-fixed` for precise column control.
    - Specific widths: Row (`w-8`), Tracking (`w-20`), Date (`w-16`), Debit/Credit (`w-20`).
    - Description column set to `w-auto` with `break-words` to handle long text.
    - Optimized font size (`text-[10px]`) and `break-inside-avoid` for rows.
  - **Full Report:** Detailed list of open items side-by-side (Excludes excluded items).
  - **Standard Reconciliation Statement:** Financial summary starting from book balances, adding/deducting open items to reach adjusted balances (Calculations ignore excluded items).
  - **Customization:** User can define Company Name and Party Names for the report.
  - **Section-Specific Printing:** Users can print just the currently active table (Mirror view, Unmatched list, etc.) directly from the dashboard using the "Print Section" button. This mode uses an ink-saving black/white theme.

## 4. AI & Smart Features
- **AI Match Suggestions:** Integration with Google Gemini (via Netlify Edge Function) to suggest matches for unmatched items based on semantic description analysis and amount/date proximity.
- **Confidence Scoring:** Returns High/Medium/Low confidence with reasoning in Persian.

## 5. Input & Configuration
- **Balance Input:** Manual entry of initial/final ledger balances for generating the Standard Reconciliation Statement.
- **Column Mapping:** UI for mapping source file columns to internal schema (Date, Description, Debit, Credit, Tracking).

## 6. Security & Authentication
- **Clerk Authentication:** 
  - Login wall (`SignedOut` / `SignedIn`) protecting the main app.
  - **Custom Single-Step Login:** Replaced default Clerk `SignIn` with a custom form using `useSignIn` hook.
    - Single-page email/password entry.
    - Custom dark theme styling (`#251A1A` card, `#190F0F` inputs).
    - No sign-up or social login buttons.
  - **Notice Box:** Explicit warning regarding access restrictions and contact info for credentials.
  - **User Profile:** `UserButton` integrated into the header for session management.
  - **Signature:** Developer signature visible on both login screen and main dashboard.

---
*Last Updated: Refactored Mirror Table to Unified Structure, Fixed Print, and Smart Date Logic*
