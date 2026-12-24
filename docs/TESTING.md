# Testing Guide

## Directory Layout

- `tests/` — Jest unit, API, security, and lifecycle tests (`*.test.ts`, `*.test.tsx`)
- `e2e/` — Playwright end-to-end browser specs (`*.spec.ts`)

## Running Tests

```bash
# Run all Jest tests
npm test

# Watch mode
npm run test:watch

# Coverage report
npm run test:coverage

# Run Playwright E2E tests (requires running app + Postgres)
npm run test:e2e
```

## Notes
- API route tests use `/** @jest-environment node */` so native Web Fetch (`Request`, `Response`, `File`, `FormData`) is available for `NextRequest` / `NextResponse`.
- `jest.config.js` is scoped strictly to `tests/**/*.test.{ts,tsx}` and ignores `e2e/`.
- `playwright.config.ts` targets `./e2e`.
