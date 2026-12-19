# SQL Mastery Lab

A zero-backend SQL learning and practice platform. Real SQLite (via sql.js / WebAssembly) runs
entirely in the browser against three seeded multi-table datasets. Thirty challenges are graded by
executing your query and the reference query against the visible data **and** a hidden edge-case
dataset, so hardcoded answers fail.

## Run it

```bash
npm install
npm run dev          # http://localhost:5173
```

Production build and local preview:

```bash
npm run build        # type-check + static bundle into dist/
npm run preview      # serves dist/ on http://localhost:4173
```

## Verify it

```bash
npm run verify       # 30/30 reference solutions on visible + hidden data, 6 broken queries caught,
                     # 24 cross-field coherence invariants (city/country, region/country, dates, totals)
npm run smoke        # headless Chrome: solves a challenge through the UI, opens the sandbox,
                     # fails on any console error or failed request
```

`npm run smoke` needs Chrome at `/usr/bin/google-chrome` (override with `CHROME_PATH`).

## Deploy to GitHub Pages

The build uses `base: './'`, so every asset path is relative and the same `dist/` works at a domain
root or under a subpath such as `/sql-lab/`. Routing is hash-based (`#/sandbox`), so no SPA rewrite
or `404.html` is needed.

```bash
npm run build
# copy dist/ to the branch/folder GitHub Pages serves, e.g. /sql-lab/
```

Nothing is deployed automatically.

## What is in the box

| Area | Detail |
| --- | --- |
| Engine | sql.js (SQLite compiled to WASM), bundled locally, no CDN |
| Editor | CodeMirror 6, SQL highlighting, line numbers, autocomplete, Ctrl/Cmd + Enter |
| Datasets | E-commerce (users/products/orders/order_items), SaaS (accounts/plans/subscriptions/product_events/invoices), CRM (subscribers/campaigns/sends/clicks/unsubscribes) |
| Curriculum | 6 modules x 5 challenges, each module opens with a concept lesson plus a dialect note |
| Hints | three levels: nudge, skeleton, full solution with a line-by-line walkthrough |
| Grading | result-set comparison on visible + hidden data, column names/count, floats normalised to 4dp, ordering enforced only when asked |
| Persistence | solved challenges, drafts, streak and theme in localStorage; Reset DB per challenge |

## Layout

```
src/data/          datasets (deterministic generators), challenges, module lessons
src/engine/        sql.js boot, query runner + guards, grader, error translator, storage
src/components/    editor, results table, schema explorer, lesson, hints, grade panel, sandbox
scripts/verify.ts  reference-solution and broken-query verification
scripts/smoke.mjs  headless browser smoke test
```
