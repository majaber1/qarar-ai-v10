# Phase 1B screenshots

**Update (final pass):** real browser screenshots of the frontend preview *were* captured this
session, using a Vercel interactive share link to get a real Chrome session past the SSO wall
(see `PHASE-1B-LIVE-REGRESSION.md`, "Case C"). Confirmed working: the homepage and `/signup` page
both render correctly and bilingually, matching the live source. These screenshots are visible in
the assistant's tool-call history for this session but could not be located as files on disk to
copy into this folder (the browser tool's `save_to_disk` output did not surface a filesystem path
reachable from the shell) — so no image files are committed here, to avoid claiming evidence that
isn't actually in the repo.

Interactive submission past the signup form (registration onward — project, case, evidence, AI
analysis, approval, actions, notifications, logout/login persistence, refresh, bilingual error
banners, `/developer`) was **not reached**: the frontend's own server-side call to the backend
(triggered by submitting the signup form) returned 401, root-caused to a Vercel access-secret gap
distinct from the browser-level SSO bypass that already works — see `PHASE-1B-LIVE-REGRESSION.md`
and `PHASE-1B-ARCHITECTURE-VERIFIED.md` for the full technical proof and the exact single action
needed to clear it (a Vercel "Protection Bypass for Automation" project secret).

All Case B regression evidence (the actual business-logic verification: registration, case
creation, real-provider analysis, clarification, approval, role separation) is from direct
authenticated API calls against the live Vercel preview backend (`vercel curl`), documented with
full request/response detail in `PHASE-1B-LIVE-REGRESSION.md`.
