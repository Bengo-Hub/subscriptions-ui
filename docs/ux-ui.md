# Subscription UI — UX/UI Specification

## Design Principles

1. **Clarity over density** — Subscription status must be instantly understood
2. **Action-oriented** — Every page has a clear primary action
3. **Confidence in changes** — Plan changes show before/after comparison with confirmation
4. **Urgency cues** — Trial expiry, usage limits, and expired status use progressive visual urgency

---

## Tenant Admin Views

### Subscription Dashboard (`/subscriptions`)

The home page for tenant admins. Shows everything about their current subscription at a glance.

**Layout**:
```
┌─────────────────────────────────────────────┐
│ Current Plan: Growth (Standard)    [Upgrade] │
│ Status: ● TRIAL (8 days remaining)           │
│ Period: Mar 6 – Mar 20, 2026                 │
├─────────────────────────────────────────────┤
│ Features (12 enabled)                        │
│ ✓ Customer Portal    ✓ Rider App             │
│ ✓ Loyalty Program    ✓ Multi-Outlet          │
│ ✓ Advanced Analytics ✓ Promo Codes           │
│ ...                                          │
├─────────────────────────────────────────────┤
│ Usage This Period                            │
│ Orders:  142 / 1,000/day    ████░░░░ 14%    │
│ Riders:  3 / 15             ██░░░░░░ 20%    │
│ Admins:  2 / 3              █████░░░ 67%    │
├─────────────────────────────────────────────┤
│ Active Products (4)           [Manage →]     │
│ Ordering · Logistics · Treasury · Storefront │
└─────────────────────────────────────────────┘
```

**Status Badge Colors**:
| Status | Color | Label |
|--------|-------|-------|
| TRIAL | Yellow/Amber | `Trial (N days left)` |
| ACTIVE | Green | `Active` |
| SUSPENDED | Orange | `Suspended — Payment required` |
| EXPIRED | Red | `Expired` |
| CANCELLED | Gray | `Cancelled` |

**Trial Countdown Urgency**:
- 7+ days: Calm amber badge
- 3-6 days: Prominent amber with pulse
- 1-2 days: Red with urgent message
- 0 days: Red banner "Trial expires today"

### Plan Catalog (`/subscriptions/plans`)

Side-by-side plan comparison matrix.

**Layout**:
```
┌──────────────┬──────────────┬──────────────┐
│   Starter    │    Growth    │ Professional │
│   KES 2,500  │  KES 6,000  │ KES 12,500   │
│   /month     │   /month    │   /month     │
├──────────────┼──────────────┼──────────────┤
│ 2 Admins     │ 3 Admins    │ Unlimited    │
│ 5 Riders     │ 15 Riders   │ 30 Riders    │
│ 300 Orders   │ 1K Orders   │ 2.5K Orders  │
│ 1 Outlet     │ 3 Outlets   │ Unlimited    │
├──────────────┼──────────────┼──────────────┤
│ ✓ Ordering   │ ✓ Ordering  │ ✓ Ordering   │
│ ✓ Rider App  │ ✓ Rider App │ ✓ Rider App  │
│ ✗ Loyalty    │ ✓ Loyalty   │ ✓ Loyalty    │
│ ✗ Multi-Out  │ ✓ Multi-Out │ ✓ Multi-Out  │
│ ✗ POS        │ ✗ POS       │ ✓ POS        │
│ ✗ Webhooks   │ ✗ Webhooks  │ ✓ Webhooks   │
├──────────────┼──────────────┼──────────────┤
│ Current Plan │ [Upgrade]   │ [Upgrade]    │
└──────────────┴──────────────┴──────────────┘
Toggle: [Monthly] / [Annual — Save ~8%]
```

Current plan column is highlighted with a distinct border. Upgrade buttons are primary CTA. "Current Plan" label replaces button on active plan.

**Which products a company sees**: the tabs of its kind of business, plus the products it has. With a running plan it also sees ERP, MarketFlow and Treasury, because any business can add those. A link with `?service=` always opens that product.

**Cards for a company with a running plan** show its own figures from `GET /subscription/plan-quotes`:
- The bill after the change, one line per plan, and what there is to pay now.
- "New for you": what the plan adds, by name. Below it how much of the plan the company already has.
- A button with a sentence under it: "Upgrade", "Upgrade to this plan", "Add to my plan", "Keep this plan", "Downgrade", "Go back to this plan", "Already in your plan", "On your plan" or "Pay your bill first".
- A plan sold at an agreed price reads "On request" with the button "Contact sales". It never shows KES 0.

Add-ons and moves to a plan of another product open one dialog: what happens, the bill, the terms tick box. When something is due, the payment follows.

### Plan Change Flow (`/upgrade`, `/downgrade`)

- `/upgrade`: a higher tier of the same product. Shows the new bill and what there is to pay for the days to the renewal, then "Upgrade now". The free trial is offered there when it is on.
- `/downgrade`: what the company gives up (features and limits, add-ons counted), the new bill and the date. A paid plan runs to its renewal first, so there is no choice to change at once. On a trial the change is made today. A tick box comes before the button.

Both lead to the billing page, where a change that waits for the renewal can be cancelled.

### Product Subscriptions (`/subscriptions/products`)

Grid of product cards showing status (active/inactive) with activate/deactivate toggles.

### Usage Dashboard (`/subscriptions/usage`)

Visual meters for each tracked metric:
- Progress bars: green (0-70%), yellow (70-90%), red (90-100%+)
- Overage indicator when limit exceeded
- Period selector (current period default)

### Plan Agreement (`/agreement`)

The agreement of the company, top to bottom: plan, what it pays, notes, included features, limits and the general terms.

- Header buttons: "Download PDF" (opens the PDF viewer) and "Go to accept" while it is not accepted.
- At the end: full name, job title, one tick box with the sentence that is kept, and "Accept the agreement". Only an admin of the company sees the form. Other users read that an admin has to do it.
- "Accepted agreements" lists earlier ones with the PDF made when they were accepted.
- While it is not accepted, a yellow notice with "Read and accept" stands on the dashboard (`/`) and on the billing page. It says why: first time, new terms, another plan or another price.
- `/subscribe` shows the agreement of the chosen plan inside the order summary. It is accepted there before the trial or the payment starts.

---

## Platform Admin Views

### All Subscriptions (`/admin/subscriptions`)

Data table with columns: Tenant Name, Plan, Status, Period End, Bundle, Actions.

**Features**:
- Search by tenant name/ID
- Filter by status (TRIAL, ACTIVE, SUSPENDED, EXPIRED, CANCELLED)
- Filter by plan
- Sort by period end (to see expiring soon)
- Row click → tenant detail

### Tenant Subscription Detail (`/admin/subscriptions/[id]`)

Full view of a tenant's subscription with admin actions:
- Change plan (immediate)
- Override features (enable/disable specific features)
- Extend trial
- Cancel/suspend
- View subscription history timeline

"Plans and add-ons" (`/platform/tenants/[id]`):
- What the company pays a month and its add-ons, each with "Remove".
- A list of every plan it can take, grouped by product. The text and the bill are the ones the company sees.
- "Bill the days to ... now", on by default. Off, those days are free and the next period is billed as usual.
- "Set this plan" asks once more before it is done.

### Plan Management (`/admin/plans`)

CRUD table for subscription plans:
- Create new plan (name, code, pricing, tier limits, features)
- Edit existing plan
- Activate/deactivate plan
- View feature matrix

### Feature Overrides (`/admin/overrides`)

Table of active manual overrides:
- Tenant, feature, override type (ENABLE/DISABLE), reason, effective dates
- Create new override
- Remove override

### Plan Agreements (`/platform/agreements`)

- Table of every company that needs an agreement: state, plan, price, who accepted and when. Filter by waiting or accepted, search by name, paged.
- Open the agreement of a company or its accepted PDF, and send the copies by email again. There is no way to accept for a customer.
- Two cards: the general terms (publish another text, or go back to the default) and the provider details printed on every agreement.

---

## Component Specifications

### Plan Card
- Plan name + tier badge
- Monthly price (prominent)
- Annual price (smaller, with savings %)
- Top 5 features as bullet list
- Limits summary (admins, riders, orders)
- CTA button (contextual: "Get Started" / "Upgrade" / "Current Plan")

### Usage Meter
- Label: metric name
- Current value / limit
- Progress bar with color coding
- Overage indicator (if applicable)

### Status Badge
- Pill-shaped badge with icon + label
- Color-coded per status table above
- Optional tooltip with detail (e.g., trial end date)

### Subscription History Timeline
- Vertical timeline of lifecycle events
- Event type icon + description + timestamp
- Actor (user/system/admin) badge

---

## Responsive Behavior

- **Desktop (1024px+)**: Full layout with sidebar navigation
- **Tablet (768-1023px)**: Collapsible sidebar, stacked plan cards
- **Mobile (< 768px)**: Bottom navigation, single-column plan cards, accordion feature lists
