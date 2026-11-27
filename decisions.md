# Decision Log

## Current State Summary (Updated: 2026-11-24)
- **Active Decision:** Deliver client documentation as a plain-language PDF
- **Status:** 🟢 Approved by user
- **Latest Decision:** Explain each page with its purpose, common actions, and a sentence clients can reuse when describing it; explain the codebase by responsibility rather than source files.
- **Open Questions:** Hosted SQL and browser acceptance remain pending for Product Issues and Diagnostics.

---

## 2026-11-24 — Task #040: Client Guide Format and Scope
**Decision:** Create a branded A4 PDF for nontechnical readers, covering every current page, roles, common store journeys, end-of-day control, plain-language system architecture, glossary, and known operating boundaries.
**Why:** The client needs to understand and explain the system, not maintain programming code. The user specifically requested PDF output.
**Decision:** Correct the older Staff Accounts guide to match its actual create, role-change, and activation controls.
**Why:** Leaving a contradictory description beside the client PDF would cause confusion.

---

## 2026-11-07 — Task #039: Private Diagnostics Design
**Decision:** Add a dedicated failure table instead of reusing business audit logs. Capture returned database errors in core operations and uncaught Next.js server errors; list them newest first with bounded operation search.
**Why:** Business audit history and diagnostic failures differ in access, retention, and detail. Existing console output was not durable or searchable from the application.
**Decision:** Enforce access in the route, data action, and database RLS using both active administrator role and the exact current Auth email `admin@gmail.com`.
**Why:** UI hiding cannot secure a direct URL or database request; another administrator must also be excluded.
**Decision:** Redact common credential formats, exclude raw request content, and fall back to server logs if diagnostic storage fails.
**Tradeoff:** Free-text exceptions can contain unfamiliar secret formats; producers should avoid putting confidential values in error text. A database outage cannot be stored in the same database.

---

## 2026-11-07 — Task #038: Product Issues Design
**Decision:** Use one product per issue report with Damaged, Other issue, or a named Custom flag.
**Why:** Each report has one clear quantity, batch allocation, status, and resolution; custom labels need no schema migration.
**Decision:** Submission immediately decrements source batches and records adjustments. Management confirms the loss or restores the same batch allocations if product and batch eligibility still hold.
**Why:** Known suspect stock must not remain sellable while review waits. Database locks and transaction rollback protect concurrent sales and failed restorations.
**Decision:** All active staff can submit and read the shared issue list; only administrators and managers can resolve. Pending reports sort first, with paginated history.
**Alternative rejected:** Report-only intake until manager approval leaves suspect units sellable; permanent write-off on submission makes mistaken reports difficult to reverse.

---

## 2026-11-07 — Task #037: Cashier Remittance Design
**Decision:** Use one remittance per business day and cashier rather than separate cashier business days.
**Why:** It preserves the existing sale, return, and store verification model while allowing each cashier to finish independently.
**Decision:** Enforce ownership and transitions in PostgreSQL functions and a sale insert trigger, with role checks repeated in Server Actions.
**Why:** Hiding other cashiers in the UI alone would not protect direct requests. The business-day row lock serializes sale, remittance, reopen, and store submission operations.
**Decision:** Remittance records the system-calculated sales total; it does not collect a physical cash count. Administrators alone may reopen a cashier record while the store day is open.
**Decision:** Create the cashier's remittance row at their first sale and retain it through later role changes; block role/status changes while an open day remains unremitted.
**Why:** Current staff roles can change, but past remittance ownership must remain stable and an inactive account cannot submit its own missing remittance.
**Alternative rejected:** Let cashiers use the existing store-wide Submit for review function; it would close every cashier's sales.
**User follow-up:** The cashier submission flow was confirmed working on 2026-11-07. No change to the cashier-versus-manager verification boundary was requested after the UI location was explained.

---

## 2026-10-01 — Task #036: PDF Documentation via MCP
**Decision:** Add the server as `mcp.servers.document-generator` in a new project-level `opencode.json`, per the v2 docs (server names nest under `servers`, not directly under `mcp`).
**Why:** User chose project scope over `--global`; it keeps the config in the repo, scoped to project11, and reviewable in git.
**Risk flagged:** MCP servers connect at startup, so the tool was expected to be unavailable until the config was reloaded — it connected without a restart, verified via `opencode mcp list`.
**Decision:** Override the server's documented npx cache arg (`--cache /tmp/.npx-cache`) with a Windows temp path (`%LOCALAPPDATA%\Temp\opencode\npx-cache`).
**Why:** `/tmp` does not exist on native Windows; using it risks an npx cache failure or the documented "use strict: not found" stale-cache error.
**Alternatives rejected:** Global config (not what the user wanted); hand-writing a PDF (defeats the requested MCP workflow).
**Decision:** Compose the document from first-party repo sources with a permissions matrix, schema table, server-action/RPC inventory, rate-limit table, and setup steps.
**Why:** User selected "Full project documentation"; free-form generation would risk inventing details, and the working rules require grounding in actual code.
**Alternatives rejected:** End-user manual, developer-only guide, setup-only guide (user picked full documentation; the other scopes remain available later).

---

## 2026-09-30 — Task #035: Print Panel as Modal
**Decision:** Render `.barcode-print-sheet` as a sibling **outside** the Radix `Dialog`, while the controls live inside `DialogContent` marked `no-print`.
**Why:** In `@media print` the sheet uses `position: absolute; inset: 0`. Today its nearest containing block is the initial containing block (`.panel` has no `position`), so it fills the page. Inside `DialogContent` — which is `position: fixed` — that same `inset: 0` would resolve against the dialog box and clip the printed labels to the modal dimensions.
**Precedent followed:** `ReceiptModal` (`history-view.tsx:67-83`) already does exactly this: `DialogContent` gets `no-print`, and `SaleReceiptPrintSheet` is rendered as a sibling at line 63. Printing from inside an open Dialog is therefore a shipped, documented path.
**Alternatives considered/rejected:**
- *Portal the print sheet to `document.body`* — works, but adds a portal for a problem the existing pattern already solves more simply.
- *Change `inset: 0` to `fixed` in the print rules* — would alter global print CSS used by both barcode and receipt sheets, risking a regression in working receipt printing.
- *Move the controls inline into a custom overlay* — would bypass Radix focus trapping, Escape handling, and `aria-modal`, losing accessibility for no gain.
**Scope:** `BarcodePrintPanel` only. `BarcodeGenerationPreview` in the add-product form is a separate export and was deliberately left untouched. No `@media print` CSS changed.
**Risk:** Printing is the fragile part and is unverified in a live browser this session; if labels clip or the modal prints, the cause is the containing block and the fix is the sheet's placement, which is now outside the dialog.
---

## 2026-09-30 — Task #034: Table Header Alignment Fix
**Decision:** Add `.data-table th.text-right { text-align: right; }` to `globals.css` as an explicit unlayered override.
**Why:** The `Access` `<th>` already declared `className="text-right"`, but it never rendered. Two independent reasons: `.data-table th` has specificity 0-1-1 vs `.text-right`'s 0-1-0, and unlayered CSS beats `@layer utilities` regardless of specificity. Both had to be satisfied, so only an explicit higher-specificity unlayered rule works.
**Alternatives considered/rejected:**
- *`:where(th)` on the base rule* — dropping the base to 0-1-0 still leaves it unlayered, so it keeps beating the layered utility. Does not fix it.
- *Inline `style={{ textAlign: "right" }}` on the `<th>`* — would work, but puts presentation in markup and does not fix the dead-utility class for any future table.
- *Left-align the `Deactivate` buttons instead* — rejected. Every other table (Product Management, Archive, Receipts) right-aligns its action column; left-aligning here would break that convention and push actions away from the table edge.
**Scope:** Exactly one `<th>` in the codebase carries a class, so the rule matches only this cell. The other 10+ tables use bare `<th>` and keep left alignment.
**Risk:** Cosmetic-only CSS. If wrong, the header stays visibly misaligned — immediately detectable.

---

## 2026-09-30 — Task #033: Staff Account Management
**Decision:** Add employee accounts and role/status changes to the Staff Accounts page, administrator only.
**Why:** Account creation was possible only from the Supabase dashboard, so access control was a manual database task outside the application.
**Authorization:** Both actions require `users:manage`, which only `administrator` holds. The permission check lives in the server action and again inside the database function, because the service role key bypasses row-level security entirely.
**Role changes:** Applied through a new `update_staff_account` security-definer function rather than the existing `profiles_update` policy, so every change writes an audit log row and passes the lockout guards. The direct `update` grant on `profiles` was revoked and the policy dropped, because leaving them in place would let those guards be bypassed with a direct API call. No application code depended on that grant.
**Lockout guards:** An administrator cannot change their own role or status, and the last active administrator cannot be demoted or deactivated. Both are enforced server-side, not by hiding controls. The administrator's own row is read-only in the interface as a convenience only.
**Account creation:** Uses the Supabase Admin API, which requires a new server-only `SUPABASE_SERVICE_ROLE_KEY`. Inserting into `auth.users` from SQL was rejected because it depends on GoTrue internals and bypasses confirmation handling.
**Password handling:** The administrator types the employee's starting password, which must be at least 8 characters. Chosen over a generated password and over an email invite; the invite option was rejected because it needs working SMTP, and Supabase's built-in email service is rate-limited and often undeliverable. A forced change at first sign-in was deferred as a follow-up.
**Failure handling:** If the role cannot be applied after the auth user is created, the new auth user is deleted so no half-configured account is left behind.
**UI shape:** Rejected promote/demote buttons. With four roles a two-button model cannot express manager versus inventory staff, and "demote" has no defined target. A role select per row with an inline save step is used instead, and deactivate/reactivate reuses the existing `account_status` column which previously had no interface at all.
**Rate limiting:** Added a `staff_write` scope at 20 requests per hour. Account creation consumes it twice, once in the action and once inside the function, which caps real account creation at roughly ten per hour.
**Audit trail:** Role and status changes record the previous and new values. Account creation records a `staff.created` entry, and the function only accepts that flag for a profile created in the last five minutes so an old account cannot be relabelled as new.
**Failure isolation:** `getInventorySnapshot` originally failed as a unit. Adding `profiles.email` meant a pending migration could blank products and transactions across the whole app over a column only the staff page needs. The catalog and activity RPCs now decide the snapshot error on their own, while a profiles failure is logged separately and surfaced as `usersError` on the Staff Accounts page. A future schema drift in any one read model now degrades one page instead of the application. An empty-state message that is really a load failure is misleading, so the error is shown rather than a blank table.

---

## 2026-09-30 — Task #032: Barcode Scanning on Product Registration
**Decision:** Let the product form fill its Barcode field from two capture routes, gated on the "Enter barcode" option being selected.
**Why:** The admin had to click the Barcode field before every scan, which is slower than typing. Capture is only meaningful when the product already carries a manufacturer barcode, so "Generate INV code" mode deliberately ignores scans.
**Route 1:** Mount the existing global hook while the form is open. This covers a scan when no field has focus, and gives F9-prefix support from any field.
**Route 2:** Add `advanceFieldScannerCapture` for the Barcode input itself, so scanning works while that field holds focus and keeps it there.
**Rejected — routing Enter-terminated bursts to the barcode field from other inputs.** It would let the admin skip F9 entirely, but a description written at speed and ended with Enter within 80ms would be silently replaced by the barcode, and paste-then-Enter can fall in the same window. Restricting it to number and date fields was also rejected: it would behave inconsistently depending on which field the admin stopped in, which is worse than one documented rule.
**Focus after capture:** Keep focus in the Barcode field with its contents selected, so the next scan replaces the previous code and the admin clicks once per form rather than once per scan. Auto-advancing to Selling price was rejected because the product name is usually typed first.
**Duplicate handling:** Warn client-side against the loaded product list but never block, because the list can be cached and the server also rejects barcodes reserved as inactive aliases. The product being edited is excluded from its own check.
**Transport characters:** Sanitize captured values with the same AIM/GS1 stripping already used for barcode matching. Without it, a GS1-128 scan carrying a `]C…` prefix or a `\x1D` separator fails the printable-ASCII rule on save.
**Scope:** Hardware scanner only. The camera scanner stays on the Sales screen.

---

## 2026-09-21 — Task #031: Receipt-Level Dashboard Activity
**Decision:** Group only the dashboard’s Recent activity by the parent sale or receiving receipt.
**Why:** Cashiers and managers need to recognize complete customer transactions at a glance; one row per product makes a single receipt look like many unrelated activities.
**Data rule:** The protected activity read model supplies a stable parent ID and readable reference. Sale lines sharing a sale ID are combined; each receiving batch remains its own receiving receipt.
**Audit boundary:** Inventory activity history stays item-level so product movements remain traceable.
**Fallback:** Legacy cached sale rows may be grouped by matching timestamp, actor, type, and notes until fresh migrated records are loaded.

---

## 2026-09-21 — Task #030: Concise Operational Copy
**Decision:** Remove interface text that merely repeats a heading, label, or visible control, but retain text that explains risk, consequence, eligibility, recovery, or a non-obvious state.
**Why:** The application is used repeatedly under operational time pressure; persistent training copy slows scanning after the workflow is learned.
**Scanner state:** Keep a short `Ready to scan` indicator because readiness is a live system state, not instructional prose.

---

## 2026-09-21 — Task #029: Barcode Identity and Cashier Quantity Entry
**Decision:** Treat manufacturer barcodes as trimmed, case-insensitive printable-ASCII identifiers throughout registration, Sales, and Stock In.
**Why:** Real scanners may emit numeric, alphabetic, punctuation-bearing, or case-varied Code 39/Code 128 values. Lookup and validation must share one rule.
**Quantity interaction:** `*` targets the last scanned cart product, accepts a replacement whole-number quantity, and applies it on Enter without bypassing available-stock limits.
**Manual entry:** Hide the manual barcode input until requested; hardware scanning remains available without exposing each scanned value in a persistent field.

---

## 2026-09-21 — Task #028: Stock Alert Attention
**Decision:** Increase the visual prominence of unresolved stock alerts and animate only a newly increased alert count.
**Why:** A small icon and number were easy to miss, while continuous animation would create distraction in a frequently used checkout interface.
**Accessibility:** Pair color with text and count, announce changes, preserve keyboard focus, and disable motion under reduced-motion preferences.

---

## 2026-09-21 — Task #027: Development Reset Boundary
**Decision:** Provide a separate manually executed reset script instead of encoding test cleanup as an application feature or normal migration.
**Why:** A fresh testing database is useful, but wholesale deletion is too destructive for routine product behavior and must never run automatically in production.
**Preserved records:** Authentication users and profiles remain so existing accounts and roles can continue testing after operational data is cleared.

---

## 2026-09-21 — Task #026: Archive Versus Permanent Deletion
**Decision:** Allow administrators and managers to archive stock-bearing products after explicit write-off acknowledgement, but restrict permanent deletion of archived products to administrators.
**Why:** Archive is an operational lifecycle action and must preserve traceability. Permanent purge exists only for deliberate test-data cleanup and therefore requires stronger permission and typed product-code confirmation.
**Integrity:** Archiving writes remaining stock to zero with adjustments. Permanent purge removes dependent product history atomically and recalculates or removes affected sales receipts.
**Production default:** Keep products archived instead of permanently deleting them when historical records should remain readable.

---

## 2026-09-20 — Task #024: Product Pagination Strategy
**Decision:** Paginate active and archived product tables on the client after applying search and category filters.
**Why:** The inventory provider already loads the complete active catalog for fast barcode operations, so server pagination would add complexity without reducing the current initial query. Client pagination immediately improves table readability and rendering density.
**Behavior:** Default to 25 rows with 10, 25, 50, and 100-row options. Reset to page 1 when the result context changes and clamp out-of-range pages after catalog mutations.
**Future boundary:** Move catalog browsing to database pagination only when real catalog size makes full-catalog loading or filtering measurably expensive; barcode lookup must remain immediate.

---

## 2026-09-20 — Task #023: Price Checking Inside Sales
**Decision:** Add Price Check as a mode within the Sales scanner rather than creating a separate customer-facing page.
**Why:** The cashier is the intended operator when a customer asks for a price, so the existing scanner is the fastest and least redundant location. The current receipt remains visible to preserve checkout context.
**Safety:** Price mode uses the same active-product catalog lookup but never calls cart mutation or database write logic. A visible mode notice, distinct result state, explicit completion action, and 15-second reset reduce accidental scans in the wrong mode.
**Displayed data:** Show selling price, product name, unit, optional description, and Available or Out of stock. Do not reveal purchase cost or exact inventory quantity.
**Alternative rejected:** A separate public kiosk page, because the confirmed use case is cashier-assisted price checking inside Sales.

---

## 2026-09-19 — Task #022: Return Entry as a Modal
**Decision:** Selecting a recent sale or finding one by sale number opens the same return-entry modal instead of rendering the form below the page.
**Why:** The return form requires focused review of quantities and conditions, and its previous position below the sales list was easy to miss. A modal keeps the originating list stable and makes the next action immediately visible.
**Interaction:** Long item lists scroll inside the dialog while its title and actions remain available. Submission errors stay within the focused workflow, and successful submission closes the modal and updates the sale status.
**Boundary:** The underlying return request, approval, and inventory behavior remain unchanged.

---

## 2026-09-19 — Task #021: Returns Workflow Layout
**Decision:** On wide screens, give recent sales the larger column and place direct sale lookup in a narrower side column. Return errors and the selected-item workflow span both columns.
**Why:** The list is the primary task and benefits from width, while sale-number lookup is a compact secondary path. This uses the desktop workspace without stretching controls or weakening the workflow hierarchy.
**Responsive behavior:** Below the `xl` breakpoint, all sections return to the existing single-column reading order.

---

## 2026-09-19 — Task #020: Workspace Width Policy
**Decision:** Dense operational workspaces should use the full shared application content width. Narrow caps remain appropriate for login forms, completed receipts, modals, and readable text lines.
**Why:** Stretching every element would make forms and receipts harder to scan, while nested page-level caps waste useful table and workflow space.
**Audit result:** Returns is the only main workspace with a redundant page-level `max-w-5xl` constraint. Other main views already fill the shared shell and distribute content with tables or responsive columns.
**Boundary:** The shared `max-w-[1500px]` shell remains a deliberate ultra-wide-screen guardrail rather than a page defect.

---

## 2026-09-19 — Task #019: Receipt Modal Scope
**Decision:** Open a selected sales receipt in a modal with Receipt, Returns, and Activity tabs instead of expanding a card above the receipt table.
**Why:** Receipt inspection is a temporary, focused task. A modal preserves the user’s position in the receipt list and gives related information a stable layout without moving the table.
**Related data:** Returns includes only records linked to the selected sale. Activity includes sale completion, return requests and reviews, and the associated business day’s submission and verification.
**Boundary:** Unrelated inventory receipts, stock adjustments, product changes, and other sales remain in the main Transactions views rather than being duplicated in the modal.
**Accessibility:** The modal uses the standard dialog focus trap, labelled title and description, Escape/outside-click dismissal, keyboard tabs, and internally scrolling content.

---

## 2026-09-19 — Task #018: Cash Checkout and Receipt Issuance
**Decision:** Record cash received and database-calculated change as part of the same atomic transaction that confirms the sale and deducts inventory.
**Why:** Browser-only change calculation could differ from the authoritative total or disappear from history. Payment data must be reproducible on the original and reprinted receipt.
**Checkout behavior:** The cashier enters Cash received, sees either the short amount or change, and cannot complete the sale until cash covers the total. Exact fills the current total.
**Receipt behavior:** After confirmation, scanning pauses on a completed receipt screen. The cashier may Print / Save as PDF or start the next sale. Receipt History opens and reprints the same stored payment and line details.
**Historical compatibility:** Earlier receipts keep nullable payment fields and are labeled as not having recorded payment details rather than inventing values.
**Boundary:** The first payment method is cash. Return approvals still change inventory only; recording customer refunds is deferred to a separate task.

---

## 2026-09-19 — Task #017: Archive and History Structure
**Decision:** Products uses Active and Archived views, while Transactions uses Inventory activity, Sales receipts, and Returns views.
**Why:** Archiving represents a recoverable catalog state. Receipts and returns are permanent evidence and must never be treated as deletable or restorable configuration.
**Archive safeguards:** An archive reason is required. Products must have zero remaining stock and no pending resellable returns. New resellable returns cannot target archived products; damaged and expired returns remain valid.
**Permissions:** Any signed-in operational user may view archive and permitted history. Only administrators and managers may archive or restore products. Receipt and return visibility follows the existing rule: elevated operational roles see all records, while cashiers see their own.
**History scope:** The first 100 receipts and returns load with product details and search; database functions cap requests at 500. Receipt printing uses an 80 mm layout.
**Alternative rejected:** A Settings archive, because discontinued products and historical transactions are operational records rather than application configuration.

---

## 2026-09-19 — Task #016: Product Barcode Confirmation
**Decision:** Treat Enter in the product barcode field as the end of a scanner input, not as permission to submit the form.
**Why:** USB scanners emulate a keyboard and commonly append Enter. Native form behavior was therefore saving a valid product before the user could review its details.
**Scope:** The safeguard applies to manufacturer-barcode entry in both registration and editing. It does not alter the purpose-built scanner workflows in Sales or Stock In.
**Confirmation rule:** Register product and Save changes remain explicit button actions after scanning.
**Alternative rejected:** Removing the scanner's Enter suffix globally, because Sales and Stock In use it to delimit scan input safely.

---

## 2026-09-19 — Task #015: Opening Stock Registration
**Decision:** Let administrators and managers optionally create the first inventory batch while registering a product.
**Why:** This removes the extra trip to Stock In without bypassing purchase-cost, expiry, batch, audit, and inventory-movement records.
**Required fields:** Enabling the shortcut requires a whole-number quantity and purchase price per unit. An expiry date is also required when the product uses expiry tracking.
**Atomicity:** Product creation and opening-stock receipt run inside one database function and transaction. If either step fails, neither record remains.
**Default behavior:** The option is off by default, so a product can still be registered with zero stock and received later through Stock In.
**Alternative rejected:** Adding a quantity directly to the product record, because on-hand inventory is derived from batches and movements rather than stored as an untraceable product field.

---

## 2026-09-19 — Task #014: Product Unit Model
**Decision:** Keep one user-facing Unit of measure field and remove Package size and Package unit from registration, editing, and operational displays.
**Why:** The system counts sellable inventory rather than calculating package contents. One unit such as box, kilo, piece, bottle, or can is sufficient for sales, receiving, thresholds, and reporting.
**Description use:** Packaging details such as `175g`, `1.5L`, or `5kg` may be written in the product name or optional description. Descriptions are now visible in the Products list and Stock In product details.
**Database compatibility:** The existing schema still requires `package_size` and `package_unit`. Existing values are preserved when products are edited. New products receive internal values of `1` and the selected unit of measure, without exposing those compatibility fields in the form.
**Formatting:** Countable units receive basic singular/plural formatting, while measurement symbols such as `kg` and `ml` remain unchanged.
**Boundary:** No database migration or inventory calculation change was introduced.

---

## 2026-09-19 — Task #013: Stock Alert Behavior
**Decision:** Derive header notifications from the current inventory snapshot instead of creating stored notification records.
**Why:** Low-stock status is current operational state. Derived alerts cannot become stale, require no migration, and resolve automatically after receiving raises stock above the threshold.
**Threshold:** Quantity `0` is Out of Stock. A positive quantity at or below `minimumStock` is Low Stock. Quantities above `minimumStock` do not produce alerts.
**Ordering:** Out-of-stock products appear first; products within each status are ordered by current quantity and then name.
**Permissions:** Administrators, managers, and inventory staff open an alert directly in Stock In with that product selected. Cashiers and other users without receiving permission open the matching Inventory status filter.
**Interaction:** The bell displays the current alert count. The panel closes through its close control, outside pointer input, Escape, navigation, or alert selection. Alerts cannot be dismissed independently while the inventory condition remains unresolved.
**Storage boundary:** No notification table or read/unread state was added.

---

## 2026-09-19 — Task #012: Login Logo Placement
**Decision:** Place the full South Emerald logo directly on the light sign-in panel and remove its white card from the green presentation panel.
**Why:** The light surface naturally accommodates the logo's white areas, avoiding the appearance of a floating white tile and grouping the store identity with the authentication task.
**Layout:** Center the logo horizontally within the right sign-in section while keeping the heading, explanatory text, labels, fields, and button left-aligned for readability. Recenter the green-panel message vertically and leave the benefits row anchored below it.
**Responsive decision:** Retain the existing compact mark-and-name treatment on smaller screens so the full wordmark does not consume excessive vertical space.
**Boundary:** Authentication behavior, form fields, and login actions are unchanged.

---

## 2026-09-19 — Task #011: Logo Reconstruction Method
**Decision:** Manually rebuild the logo as native SVG geometry with a separate compact mark, rather than auto-tracing the low-resolution raster.
**Why:** Automatic tracing would preserve blurry edges and compression artifacts. Native shapes remain sharp at every size and are easier to adapt for the application shell and favicon.
**Boundary:** The reconstructed wording uses a close condensed system-font match because the official font and source paths are unavailable. The assets must be visually approved before being treated as final client branding.
**Implementation:** The user approved applying the reconstruction. The full logo is used on desktop sign-in, the compact mark is used in the application shell, mobile sign-in, and metadata icon, and the interface uses restrained brand colors without changing workflow hierarchy.
**Color decision:** Keep dark green as the dominant operational surface, use a darker accessible emerald for actions, reserve bright yellow for active navigation and small emphasis, and retain red for destructive or urgent meaning.

---

## 2026-09-19 — Task #010: Stock In Scanner Routing
**Decision:** Reuse the `F9` prefix and `Enter` suffix capture in Stock In, routing the completed barcode to product selection from any focused receiving field.
**Why:** Keyboard-emulating scanner input should not corrupt quantity, cost, date, batch, reference, or notes fields, and receiving must remain an explicit confirmed transaction.
**Draft safety:** Rescanning the selected product preserves the unfinished receipt. Selecting a different product clears all product-specific receipt fields before switching. Unknown codes leave the current selection and draft unchanged.
**Transaction boundary:** A scan only identifies a product and focuses Quantity. Only Confirm stock receipt calls the atomic database receiving action.
**Acceptance:** The user accepted the implemented behavior and continued to client-personalization work.

---

## 2026-09-19 — Task #009: Direct-to-Cart Sales Flow
**Decision:** Treat a completed barcode scan as an instruction to add one unit directly to Current sale. A repeated scan increments the same cart line, and manual quantity changes happen only in that cart.
**Why:** The previous selected-product staging card duplicated controls already present in Current sale and slowed keyboard-emulating scanner use.
**Transaction boundary:** Scanning and quantity edits are browser-only receipt preparation. Only Confirm sale calls the existing atomic receipt function, which revalidates stock and records the full sale in one database transaction.
**Safety details:** Use an explicit `F9` scanner prefix plus `Enter` suffix for deterministic global capture, including while quantity or notes has focus. Use rapid-input detection only when focus is outside editable fields, because timing alone cannot safely distinguish the first scanner keystroke from normal typing inside an input. Reject unknown and unavailable products, prevent quantities above loaded stock, and throttle duplicate camera frames while allowing deliberate repeat reads.
**Alternative rejected:** Globally treating every fast numeric sequence as a scan while an editable field has focus, because it can corrupt quantities or notes before the sequence is identifiable.
**Acceptance:** The user confirmed the YHD-8200L scan-anywhere workflow works in the Sales interface.

---

## 2026-09-19 — Task #008: MVP Scope Closure
**Decision:** Mark the implemented inventory system as the completed MVP based on explicit user acceptance.
**Why:** The core single-store workflows are present and the user considers the overall system good enough to move from MVP construction to personal refinements.
**Boundary:** Hardware testing, production deployment, final branding, and the deferred inventory-correction approval workflow remain backlog items rather than blockers to MVP acceptance.

---

## 2026-09-17 — Task #008: Stock In Selector Presentation
**Decision:** Keep the barcode icon in the dedicated search input and remove the redundant icon from the native existing-product selector.
**Why:** The shared selector padding overrode the icon-specific padding, causing product text to overlap the icon. The native selector is already understandable without decoration and now has an accessible label.

---

## 2026-09-17 — Task #008: Barcode Preview Behavior
**Decision:** Show a Code 128 preview containing `INV-######` and the entered product name before registration, but do not reserve or expose a real inventory number until the product is saved.
**Why:** Users can understand the physical label before committing the product without consuming sequence values for abandoned forms or mistaking an unsaved code for real inventory.
**Alternatives rejected:** Pre-allocating the next database sequence number during form entry was rejected because cancelled forms would create misleading gaps and require reservation cleanup. Enabling print on the placeholder was rejected because it could produce unusable labels.

---

## 2026-09-16 — Task #008: Product Registration and Receiving
**Decision:** Keep product identity separate from inventory movement: managers register a zero-stock product first, then authorized staff receive each supplier batch through one atomic database function.
**Why:** Product metadata and stock receipts have different audit, validation, expiry, and cost requirements. Separating them prevents a partially created product from also creating an incomplete batch.
**Additional decisions:**
- Product codes are generated as `PRD-######`; products without manufacturer barcodes receive `INV-######` Code 128 labels.
- Changing a barcode retires the previous value as a permanent inactive alias; it can never be assigned to another product.
- Administrators and managers can manage products and categories. Inventory staff can receive stock but cannot change catalog identity; cashiers cannot perform either write.
- Stock In provides administrators and managers a direct “Register new product” shortcut that opens the registration form, while inventory staff continue to see only receiving controls.
- Each receiving transaction represents one product batch. Quantity and purchase price are mandatory; expiry is mandatory only for tracked products; supplier batch, manufacture date, invoice reference, and notes are optional.
- A missing supplier batch number is replaced with `RCV-YYYYMMDD-####`. Receiving recalculates weighted-average cost but never changes selling price; managers see low- or negative-margin warnings.
- Stock corrections and approval remain a separate next phase.
**Alternatives rejected:** Direct table writes were rejected in favor of audited security-definer functions. Reusing retired barcodes was rejected because it could make old labels identify the wrong product.

---

## 2026-09-16 — Task #007: Sales, Returns, and Day Verification
**Decision:** Use one Sales workspace for scanning and stock-out, commit each completed customer sale atomically, and treat Supabase as the inventory source of truth.
**Why:** A receipt-level transaction prevents partial stock deductions, supports multiple products and quantities, preserves cost snapshots, and is safer under multiple counters than accumulating unapproved sales only in browser JSON.
**Additional decisions:**
- Repeated scanning and direct quantity entry both update a single cart.
- Inventory is allocated FEFO from non-expired batches inside the database transaction.
- Idempotency keys prevent accidental duplicate receipt submission.
- Returns are append-only records linked to the original sale; only manager- or administrator-approved resellable items restore stock.
- Business days move from open to pending review to verified, and their operational date uses `Asia/Manila`.
- Administrators and managers can select from all recent sales; other sales-capable roles see only their own recent sales. Exact number lookup remains available for older receipts.
- IndexedDB caches catalog and activity data only for lookup speed and transient recovery. Sales cannot be confirmed from cached-only data.
- Full offline/PWA startup is not required.
**Alternatives rejected:** A standalone scanner plus separate stock-out page was redundant. Holding the day’s authoritative sales only in browser JSON was rejected because it risks data loss, stale stock, and multi-counter overselling.

---

## 2026-09-15 — Task #006: Inventory Read Models and Development Seed
**Decision:** Load catalog quantities and activity through security-definer database functions that expose only role-appropriate operational fields.
**Why:** Cashiers need current quantities but must not receive purchase cost or batch-detail access. A protected read model enforces that boundary consistently instead of weakening table policies.
**Additional decisions:**
- The repository seed is development-only, repeatable, and contains synthetic categories, products, costs, and batches.
- Cashiers may see the shared product catalog and their own sales activity, while receiving activity and all-sales history remain limited to elevated roles.
- Browser localStorage and hardcoded presentation records are removed completely.
- Product creation, receiving, and sales controls remain disabled until atomic database functions are implemented.
- On-hand selling-price totals are labeled retail value, not stock cost.
**Alternative rejected:** Directly reading `inventory_batches` as every role, because that would expose purchase costs and batch metadata to cashiers.

**Hosted verification decision:** Treat the development deployment as complete only after the protected functions were visible through the hosted API, anonymous execution was denied as designed, and the signed-in dashboard showed all 10 seeded products with 397 units.

---

## 2026-09-15 — Task #005: Production Foundation Architecture
**Decision:** Use Supabase PostgreSQL and Auth with cookie-based SSR, Next.js Proxy token refresh, server-side user DTOs, explicit role permissions, database grants, and Row-Level Security.
**Why:** Authentication and authorization must be enforced beyond the client interface, and the database schema must support secure multi-user operation and later atomic inventory transactions.
**Alternatives considered:**
- Custom password and session handling was rejected in favor of managed authentication.
- Keeping the client-only simulated login was rejected because it provides no identity or access protection.
- Granting direct table writes for stock, sales, and adjustments was deferred because those operations require atomic database functions that will be introduced in their implementation phases.
**Additional decisions:**
- Public registration is disabled; new accounts default to cashier and must be promoted by a trusted administrator.
- Cost data is separated from general product data and protected for administrators and managers.
- The application builds into an explicit Supabase setup state when credentials are absent.
- Inventory screens remain labeled as demo data until Phase 2 replaces localStorage.

---

## 2026-09-15 — Task #004: Pending Work Tracking
**Decision:** Use `pending.md` for work that cannot be completed until hardware, credentials, assets, decisions, or external access are available.
**Why:** Hardware and external dependencies should remain visible without being mistaken for active implementation failures or completed verification.
**Alternative rejected:** Keeping unavailable-device tests only in general progress notes, where their prerequisites and acceptance criteria would be harder to track.

---

## 2026-09-14 — Task #003: Motion System
**Decision:** Animate only feedback, spatial transitions, and state indication.
**Why:** The dashboard is a frequently used operational interface, so motion should clarify changes without slowing repeated work.
**Implementation choices:**
- CSS transitions and keyframes for buttons, pages, the mobile drawer, dashboard entry, and scanner line
- Motion for dialog and toast entrance/exit presence
- Transform and opacity only, with interface transitions below 300ms except the documented 400ms toast recipe
- Reduced-motion mode removes spatial travel and retains gentle opacity feedback
**Rejected:** Animated numbers, bouncing cards, moving tables, decorative scroll effects, and ungated infinite animation.

---

## 2026-09-14 — Task #002: Retain Original Demo Design
**Decision:** Keep the original dark-green operational dashboard design.
**Why:** After reviewing a light mobile-finance reference and a proposed web translation, the user confirmed the existing design was already satisfactory.
**Alternative rejected:** A web-first soft-gray, white, near-black, and emerald redesign with floating navigation.
**Effect:** The partial global token and component-style changes were reverted; application behavior and the approved original interface remain unchanged.

---

## 2026-09-14 — Task #001: Demo Architecture and Interface
**Decision:** Build a single responsive Next.js demo using React, TypeScript, Tailwind CSS, and customized shadcn-compatible components.
**Why:** This matches the proposed technology stack and provides a realistic client presentation without committing to production infrastructure.
**Alternatives considered:**
- Production Supabase database and authentication were deferred because the user requested mock data.
- Comp-first design was declined in favor of the faster code-first workflow.
- Separate mobile and desktop applications were rejected because one responsive web interface supports webcams and phone cameras.
**Additional decisions:**
- Use localStorage for temporary demo persistence and include a reset control.
- Use `@zxing/browser` for camera scanning and keyboard-compatible manual input for USB barcode scanners.
- Use a slate and stock-green operational design with moderate variance, restrained motion, and higher data density.
- Apply relevant anti-slop guidance from the user-requested `design-taste-frontend` skill, while recognizing its documented dashboard limitation.

---
