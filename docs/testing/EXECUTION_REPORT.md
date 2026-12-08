# Bunk N Bite — IT643 Execution & Coverage Report

## 1. Execution Summary
- **Command:** `npm run test:coverage`
- **Test Files:** `15 passed (15)`
- **Tests:** `57 passed (57)`, `0 failed`
- **Production Build (`npm run build`):** Passed (exit code `0`)

## 2. Overall Coverage Comparison (`src/features/**/*.{ts,tsx}`)
| Metric | Baseline | Final | Improvement |
|---|---|---|---|
| Statements | 10.36% | 20.95% | +10.59 pp |
| Branches | 8.27% | 14.81% | +6.54 pp |
| Functions | 7.69% | 18.60% | +10.91 pp |
| Lines | 10.76% | 21.10% | +10.34 pp |

## 3. Genuine Defects & Limitations Observed
- **Razorpay Test Mode Verification:** Client-side Razorpay Checkout returns `razorpay_payment_id` without server-side signature verification; `isTestOrder` orders are marked `Paid` in Test Mode.
- **Firebase Emulator Suite:** Live emulator rule execution (`database.rules.json`) was not run; `tests/security/database.rules.test.ts` verifies rule structure against `database.rules.json`.
