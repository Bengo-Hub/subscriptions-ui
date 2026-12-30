# Plan agreement in the dashboard (Dec 2026)

**Status:** Built and checked on the branch `plan-agreement`, not released

## Delivered
- [x] `/agreement`: read, download and accept the plan agreement, and the list of accepted ones.
- [x] Notice on the dashboard and the billing page while it is not accepted.
- [x] `/subscribe` accepts the agreement of the chosen plan before a trial or payment starts. It
  replaces the old terms tick box.
- [x] `/platform/agreements`: every company with its state, general terms, provider details.
- [x] Types, lint, unit tests and build on every branch (`.github/workflows/test.yml`). The lint
  errors of older pages are fixed.

## Open
- [ ] Release subscriptions-api first. The pages need its new endpoints.
- [ ] Try the pages in a browser after the release: read, download, accept, and the emailed copy.
- [ ] Only an admin of the company can finish a checkout now, because the agreement is accepted
  there. Tell customers whose other staff buy plans.
