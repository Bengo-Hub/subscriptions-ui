# ERP plans for PowerSuite companies in the dashboard (Dec 2026)

**Status:** Built and checked on the branch `plan-agreement`, not released

## Causes
- The plans page showed an ERP tab to few kinds of business. A hotel or shop on PowerSuite had none,
  and a link with `?service=erp` did not open it either.
- No price was shown before a plan was added, and the text after a move to a dearer plan was wrong.
- The upgrade page said nothing was due today, although the difference is billed at once.
- The downgrade page offered "Immediately", which the API never did, and its list of lost features was
  empty for the plans sold today.
- The platform page of a company could not add or change a plan.

## Delivered
- [x] ERP, MarketFlow and Treasury tabs for every company with a running plan, and linked products
  always open.
- [x] Each plan card shows the company's own bill, what it already has and what is new.
- [x] One dialog to add a plan or move up to a plan of another product, then the payment.
- [x] "On request" and "Contact sales" for plans sold at an agreed price.
- [x] The upgrade page shows the amount due. The downgrade page shows the real losses, the new bill and
  the date.
- [x] "Plans and add-ons" card for the platform owner on the page of a company.
- [x] Unit tests for the texts, the figures, the tabs and the losses.

## Open
- [ ] Release subscriptions-api first. The pages need its new endpoint.
- [ ] Try it in a browser after the release: add ERP Starter, move up to ERP Professional, go back, and
  the card on the platform page. No page of this sprint was opened in a browser yet.
- [ ] Decide which roles see the plan buttons.
