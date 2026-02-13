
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
- **Constraints & Filters:**
  - **Date Window:** Optional fuzzy matching within N days tolerance.
  - **Tracking Code:** Optional strict matching capability for reference numbers.
  - **Tolerance:** Handles floating-point discrepancies (epsilon tolerance).

## 2. User Interface & Experience
- **Layout:** Responsive dashboard with a collapsible settings sidebar and a main results area.
- **Visual Design:** Dark mode aesthetic (Navy/Slate background) with glassmorphism elements, particle effects, and animated transitions.
- **Data Grids (Transaction Tables):**
  - **Strict Content Fit (General):** Most columns (Date, Amount, Row) are set to `whitespace-nowrap` with no fixed width to auto-fit content.
  - **Fixed Description Column:** The 'Description' column is strictly set to `300px` width with `whitespace-normal` (text wrapping) enabled to handle long descriptions without breaking the table layout.
  - **Compact Padding:** Reduced padding (`p-2`) for a denser information display.
  - **Alignment:** All cells (headers, data, totals) are center-aligned for better readability.
  - **Filtering:** Per-column text/numeric filters.
  - **Grouping Modes:** Toggle between 'Monthly' and 'Daily' views for unmatched items.
  - **Month Filter:** Ability to filter results by specific Persian months.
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
  - **Full Report:** Detailed list of open items side-by-side.
  - **Standard Reconciliation Statement:** Financial summary starting from book balances, adding/deducting open items to reach adjusted balances.
  - **Customization:** User can define Company Name and Party Names for the report.

## 4. AI & Smart Features
- **AI Match Suggestions:** Integration with Google Gemini (via Netlify Edge Function) to suggest matches for unmatched items based on semantic description analysis and amount/date proximity.
- **Confidence Scoring:** Returns High/Medium/Low confidence with reasoning in Persian.

## 5. Input & Configuration
- **Balance Input:** Manual entry of initial/final ledger balances for generating the Standard Reconciliation Statement.
- **Column Mapping:** UI for mapping source file columns to internal schema (Date, Description, Debit, Credit, Tracking).

## 6. Security & Authentication
- **Clerk Authentication:** 
  - Login wall (`SignedOut` / `SignedIn`) protecting the main app.
  - **Custom UI:** Dark theme (#190F0F) login screen with custom welcome text.
  - **Notice Box:** Explicit notice on login screen regarding access restrictions and contact info for credentials.
  - **Plan Request:** "Subscription Plans" button opening a modal with plan details and a request form (Name, Mobile).
  - **Hidden Socials/SignUp:** Social login buttons (Google) and sign-up links are explicitly hidden via Clerk `appearance` props.
  - **User Profile:** `UserButton` integrated into the header for session management.
  - **Signature:** Developer signature visible on both login screen and main dashboard.

---
*Last Updated: 2024-05-28*
