# Lio case study plan

Build Challenge 1 in checklist order. The first demo is a manual request moving from an employee to a procurement manager and back as a visible status update. The second demo starts from a vendor PDF and uses the same submission flow.

## 1. Backend

### 1.1 Model requests and history

- [x] Extend the existing PostgreSQL schema in `src/server/schema.ts` with Drizzle. Keep database access in `src/server`.
- [x] Link sessions to users and requests to requester memberships. Store the requester’s department at submission. Each request stores a title, vendor name, VAT ID, commodity group ID, currency, total cost and current status.
- [x] Seed the 50 supplied commodity groups with integer IDs and seven categories. Many requests can reference one group.
- [x] Store validated JSONB lines. Calculate totals with line and request discounts, decimal rounding and inclusive or exclusive tax.
- [x] Link each status event to a request and the acting membership. Record previous status, new status and server timestamp. Index by request and event order.
- [x] Run `npm run db:generate`, inspect the SQL and account for existing title-only rows before applying the migration. Verify a request with multiple lines and events reads back without duplicate rows.

### 1.2 Authenticate and authorize

- [x] Seed local accounts for two employees and two procurement managers.
- [x] Implement sign-in, session lookup and sign-out. Use hashed passwords and HTTP-only session cookies.
- [ ] Resolve identity and role in tRPC context. Employees submit and read their own requests. Managers submit requests and review other members’ requests in their organization. Enforce these rules on every relevant procedure.
- [ ] Test unauthenticated access, another employee’s request ID, a forged requester ID and an employee attempting a status change.

### 1.3 Implement manual submission and review

- [ ] Define typed tRPC procedures for submission, personal list, procurement queue, request detail with history, and status changes.
- [ ] Validate required fields, VAT ID format, known commodity group, at least one line, positive quantities and valid prices. Recalculate each line and the grand total on the server. Return field-specific errors.
- [ ] Save the request, lines and initial Open event in a single transaction. Prevent duplicate requests on retries.
- [ ] Expose Open ↔ In Progress → Closed and allow rejection from either active state with an optional reason. Check the expected current status and append the event in the same transaction as the update. Reject stale writes and preserve all previous events.
- [ ] Test rollback, invalid totals, duplicate submissions and simultaneous manager updates. Use a known group ID in API tests until classification is ready.

**Checkpoint** — Submit two lines worth €1,500 and €600. Confirm €2,100 persists after restart, the other employee cannot read it, and the submitting employee can see all three events after procurement closes it.

### 1.4 Add AI assistance

- [ ] Classify manual and extracted requests from the title and lines using the supplied taxonomy. Validate the returned ID. Show the suggested group without requiring employees to browse 50 choices. Provide a searchable correction option if classification fails or looks wrong.
- [ ] Validate PDF type and size before server-side extraction. Keep the provider key on the server. Extract vendor, VAT ID, department when present, line details and quoted totals into a validated partial draft.
- [ ] Leave missing values blank, flag differences between quoted and calculated totals, and preserve edits when retrying. Require employee review before submission. Keep manual entry usable during provider outages.
- [ ] Check all four supplied PDFs against their source values. Record missing fields, classification accuracy and discrepancies. Test an unreadable file and a provider timeout.

## 2. Frontend

Start the kit and login once authentication is ready. Connect each TanStack Start screen to tRPC as it is built. Complete the manual workflow before adding the upload interaction.

- [ ] **UI kit.** Reuse the existing Storybook Button. Add labeled fields, money and quantity inputs, an order-line editor, status text, history and PDF upload as needed. Use Tailwind and CVA. Add stories for each new component and its applicable loading, error and disabled states.
- [ ] **Login.** Show sign-in errors, route users by role, handle expired sessions and provide sign-out.
- [ ] **Employee view.** Show personal requests and a clear way to start one. Prefill identity and department. Support adding and removing lines, live totals, review, submission confirmation and a detail page with history.
- [ ] **Manager view.** List requests by status with requester, vendor, total and last update. Open the full request, inspect lines and history, then start or close the request. Refresh stale data before allowing another action.
- [ ] **API integration.** Verify both roles against the real database. Map validation errors to fields, keep entries after failure, disable pending actions and refresh affected lists and details after mutations.
- [ ] **Polling.** Start with a 10-second interval for visible lists and active request details. Pause in hidden tabs, refresh on focus and stop polling closed or rejected details. Keep previous data visible on transient errors. Never overwrite an editable form.
- [ ] **AI-assisted intake.** Offer PDF upload alongside manual entry. Show extraction progress and let employees inspect, correct and submit the same form. Check that failed extraction leaves manual entry available.

**Checkpoint** — Use two browser sessions. Submit as an employee, start and close as procurement, and observe each change without reloading. Repeat with a PDF, correcting one extracted value before submission.

## 3. UX, tests and handoff

- [ ] Follow DESIGN.md throughout. Keep forms within 720 px, use one primary action per task, show status in words and right-align prices with tabular digits.
- [ ] Inspect each Storybook variant. Check Tab order, visible focus, 375 px and 1440 px layouts, long vendor names, large totals, body contrast of at least 4.5:1, and loading, empty and error states.
- [ ] Automate the two-role workflow and failure cases. Use fixture responses for repeatable AI tests. Run the test suite, `npm run typecheck`, `npm run build` and `npm run build-storybook`.
- [ ] Document environment variables, database setup, seed accounts, local startup, tests, AI limitations and demo steps. Verify setup from a clean checkout. Check for secrets before sharing the hosted repository link. Local deployment is sufficient.
