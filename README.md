# PharmaStock 360

A pharmacy chain demo: billing, stock and expiry, purchases, branch transfers, customers, attendance, payroll, accounts, reports with GST, and users with an audit trail. It uses made-up sample data and has no server. Changes are saved in the browser.

## Just look at it

Open `dist/index.html` in a browser. It works offline. Pick Admin to see everything. The demo manager PIN is 1234.

## Work on the code

You need Node.js 22.12 or newer from https://nodejs.org, and internet for the first step.

```
npm ci           install the libraries (once)
npm run dev      run it at http://localhost:5199
npm test         run the rule tests
npm run build    make a new dist/index.html
```

## Where things are

- `src/pages` has one file per screen
- `src/lib/calc.ts` has the business rules: GST, batches, points, payroll, profit
- `src/lib/store.ts` saves data and checks what each role may do
- `src/lib/catalog.ts` and `src/lib/seed.ts` make the sample data
- `src/lib/core.test.ts` has the tests

Keep `cssMinify: false` in `vite.config.ts`. The minifier breaks the font rule in the built file.

Have an accountant check the GST, PF and ESI rules before any real use.
