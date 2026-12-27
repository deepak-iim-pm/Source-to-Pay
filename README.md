# SpendFlow — Source-to-Pay Enterprise V5.1 · Role-based prototype

## What this is
A repository-aligned, standalone interactive product prototype based on SpendFlow Enterprise v4 (main commit fe027dd) and the provided 13-stage Source-to-Pay diagram. This is a new extension for product validation, not a direct patch to the existing Python/SQLite app. No repository commit or push has been made.

## Run the demo
1. Open `SpendFlow_S2P_Enterprise_Prototype.html` in Chrome or Edge on Windows. No Python, Docker, npm, external services or network connection required.
2. Administrator starts with enterprise oversight and S2C review pages. To test the complete workflow, switch to **Requester** using View as, then select **Open guided case** for Business laptops (SF-101).
3. On each stage, select **Guided next action** to switch to the appropriate role. Open the action form, review the suggested data, and apply the action. For the RFx, the guide selects each invited supplier before it returns to Procurement for closure.
4. Administrator’s **Lifecycle swimlane** presents all 13 stages as a cross-role overview. Only pages permitted to Administrator have operational links. **My role journey** in other roles shows that role’s assigned pages and handoffs.
5. Use the **View as** selector to preview the nine workspaces. Changing role resets the route to its own dashboard, rebuilds the navigation and filters the work queue. Supplier identity is separately selectable. All roles share the same fictional workspace; client-side page and transition restrictions are a UI simulation, not real authentication.
6. Settings → Reset demo records restores the examples. Browser local storage retains business data if supported for local files; otherwise it is session-only. Never enter real payment, tax, legal or supplier data.

## V5.1 role-specific navigation
| Role | Workspace | S2C stage pages | Purchase to Pay stage pages | Supporting modules |
|---|---|---|---|---|
| Administrator | Dashboard, case register, approval center, lifecycle swimlane, role journeys | 1–7 (oversight) | No operational P2P menu; status available in reports and the swimlane | Supplier register, contracts, spend/reports, audit, settings |
| Requester | Dashboard, my requests, work queue, role journey | Create intake, 1–2 | — | — |
| Manager | Dashboard, my decisions, approval center, role journey | 1, 2, 4, 5 | — | — |
| Procurement | Dashboard, case register, work queue, role journey | 2–7 | 8, 9 | Supplier qualification, contract register, purchasing reports |
| Supplier | Dashboard, opportunities, my actions, role journey | 3, 6, 7 | 8, 9, 10, 11, 12 | My supplier profile |
| Legal | Dashboard, legal work queue, legal approvals, role journey | 5, 6, 7 | — | Contract register |
| Receiving | Dashboard, receiving work queue, role journey | — | 8, 9 | — |
| Finance / AP | Dashboard, finance work queue, approvals, role journey | 2 | 8–13 | Financial reports |
| Treasury | Dashboard, payment work queue, role journey | — | 11, 12, 13 | — |

The navigation matrix also drives route guards, sidebar headings, dashboard shortcuts, case links, stage strip, global search and the role-specific journey view. Operational buttons remain guarded by workflow ownership. An explicit Guided next action can switch the demonstration to the owner role. All user roles intentionally share the same offline demo data; no actual security boundary or per-requester identity is provided.

## End-to-end lifecycle, screens and ownership
| Stage | Page | Primary owner | Other participants | Completion condition / exception |
|---|---|---|---|---|
| 1 | Intake requests | Requester | Manager | Approved intake / return or reject |
| 2 | Requirements & budget | Procurement | Finance/AP | Scope and budget approved / insufficient budget return |
| 3 | RFx & supplier marketplace | Procurement | Qualified supplier | RFQ/RFP closed with quotes / reissue RFx, RFI information only |
| 4 | Evaluation & scoring | Procurement | — | Ranked eligible bids, recommended within budget / revise requirements |
| 5 | Award decisions | Manager | Procurement | Approved supplier / return to evaluation |
| 6 | Contract negotiation | Legal | Supplier | Final terms approved / counterproposal, revised contract |
| 7 | Contract execution | Legal | Supplier | Both fictional signature references recorded; S2C ends here |
| 8 | Purchase orders | Procurement | Supplier | PO linked to executed contract and acknowledged / return PO |
| 9 | Goods receipts (GRN) | Receiving | Supplier | Full accepted quantity / partial or damaged goods hold balance |
| 10 | Invoice receipt | Supplier | Finance/AP | Registered unique invoice / return for correction |
| 11 | Three-way matching | Finance/AP | Supplier | PO quantity/rate/tax/total + accepted GRN quantity agree with invoice; finance approves / mismatch correction |
| 12 | Payments | Treasury | Finance/AP | Approved matched invoice paid by simulated payment reference / hold |
| 13 | ERP reconciliation | Finance/AP | Treasury | Ledger amount equals payment; ERP journal reference recorded / difference holds closure |

Cross-cutting pages: dashboard, sourcing case register, role-specific work queue, Approval center, lifecycle swimlane, role journeys, supplier onboarding/qualification, contract register, spend reports, audit history, settings and create intake.

## Seeded scenarios
- SF-101 Business laptops: start-to-finish walkthrough
- SF-102 Cloud support: S2C negotiation (contract signature ends S2C; Procurement may explicitly release contract into P2P)
- SF-103 Office workstations: open RFx, both invited suppliers may quote
- SF-104 Network infrastructure: PO acknowledged, awaiting GRN
- SF-105 Conference displays: three-way match exception; correct invoiced unit rate to PO rate, register, rematch and approve
- SF-106 Security service renewal: payment recorded, awaiting reconciliation
- SF-107 Office supplies: reconciled complete case

## Editable source
- shell.html: page shell, navigation, dialog, responsive layout placeholders
- style.css: dark/light enterprise design
- model.js: domain state, role and transition guards, seed records and calculations
- ui.js: page routes, workflow forms, dashboards, interactive swimlane, CSV exports
- build.py: makes the single self-contained HTML
- test_model.cjs: workflow and exception tests
- test_ui.cjs: role navigation, direct-route restrictions, visible-link checks and render checks using a minimal DOM stub

From this folder:
```
python build.py
node test_model.cjs
node test_ui.cjs
```
Python 3 and Node.js 18+ only needed for build/test, not for the HTML preview. Automated render checks use a DOM stub and do not validate live browser layout, touch behavior, or all UI interactions.

## Architecture and production decisions
- The current SpendFlow v4 is a Python/SQLite local MVP. This prototype extends the product journeys using an offline UI model; it does not replace the original backend or reuse the original database.
- One case represents a single contract, order and invoice; multiple goods receipt records are allowed. Gross order/invoice values include an illustrative tax percentage, not statutory tax compliance. This strict model uses exact matching with no production tolerance or rounding policy beyond cents.
- Actual supplier authentication, ownership-based RBAC, segregated approvals, multi-entity/tenant isolation, document uploads, e-signing, banking, GST verification, ERP, notifications and durable audit are deferred to backend implementation.
- Real procurement often supports multiple contracts, multiple POs, partial invoicing, partial payments, amendments, accruals, taxes, change orders and credit notes. These require additional domain entities and policies, not mapped 1:1 by the demonstration.
- Supplier visibility and action checks are simulated in the browser only; treat them as UX, not security.
- To integrate: create a feature branch, keep v4 stable, introduce normalized domain tables and transactional state transitions; expose API endpoints for intake, requirements, RFx, quote, evaluation, award, contracts, PO, GRN, invoice, match, payment and reconciliation, then connect the prototype pages to those endpoints. Add RBAC and test policies before any real business use.

## V5.1 automated verification
19 model workflow checks; 1,053 role/route checks (652 disallowed, 401 allowed); 14,274 visible-link checks. Live browser rendering was not available in the execution environment.
