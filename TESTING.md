# Software Testing Documentation: BUNK N BITE

**Project:** BUNK N BITE — Multi-Campus Dining & Canteen Management Platform  
**Institution:** Dhirubhai Ambani University (DAU) | **Course:** IT643 — Software Design and Testing

| Team Member | Student ID |
| :--- | :---: |
| **Yash Gangwani** | `202512048` |
| **Divyesh Dandwani** | `202512043` |
| **Vivek Dhanwani** | `202512045` |

---

## 1. Introduction and Testing Objectives
 It documents how Bunk N Bite's business rules, state transitions, UI components, and external boundaries are verified using automated tests.

### Testing Objectives
- **Verify Meaningful Business Rules:** Ensure the five primary rules (`R1`–`R5` from `DESIGN.md`) behave correctly for valid, invalid, and boundary inputs.
- **Prevent Regressions:** Detect unintended changes in pricing, eligibility, category protection, and role-based routing.
- **Control External Dependencies:** Isolate Firebase Auth/RTDB, Razorpay Checkout, email dispatch, and `localStorage` using deterministic test doubles.
- **Honest Scope:** Passing tests and V8 coverage do not prove complete correctness—Firebase Emulator authorization tests and real Razorpay settlement remain out of scope.

---

## 2. Table of Contents

1. [Introduction and Testing Objectives](#1-introduction-and-testing-objectives)
2. [Table of Contents](#2-table-of-contents)
3. [Testing Strategy and Scope](#3-testing-strategy-and-scope)
4. [Testing Tools and Environment](#4-testing-tools-and-environment)
5. [**FIVE PRIMARY BUSINESS RULES AND TEST TRACEABILITY**](#5-five-primary-business-rules-and-test-traceability)
6. [Test Design Methodology](#6-test-design-methodology)
7. [Arrange–Act–Assert Analysis](#7-arrangeactassert-analysis)
8. [Comprehensive Module-Wise Test Inventory](#8-comprehensive-module-wise-test-inventory)
9. [Detailed Test Case Specifications](#9-detailed-test-case-specifications)
10. [Boundary Value Analysis](#10-boundary-value-analysis)
11. [Equivalence Partitioning](#11-equivalence-partitioning)
12. [Property-Based and Structural Testing](#12-property-based-and-structural-testing)
13. [Test Doubles and External Dependencies](#13-test-doubles-and-external-dependencies)
14. [Testability Analysis](#14-testability-analysis)
15. [Test Execution Results](#15-test-execution-results)
16. [Code Coverage Analysis](#16-code-coverage-analysis)
17. [Test Quality Assessment](#17-test-quality-assessment)
18. [**ONE WEAK TEST AND WHY**](#18-one-weak-test-and-why)
19. [Untested Behavior and Limitations](#19-untested-behavior-and-limitations)
20. [Security and Integration Testing](#20-security-and-integration-testing)
21. [Reproducing the Tests](#21-reproducing-the-tests)
22. [Viva Reference Index and Conclusion](#22-viva-reference-index-and-conclusion)

---

## 3. Testing Strategy and Scope

| Testing Level | Actual Scope | Representative Test Files | Current Status | Limitation |
| :--- | :--- | :--- | :--- | :--- |
| **Unit Testing** | Pure business rules & service functions | `orderService.test.ts`, `canteenService.test.ts`, `categoryService.test.ts`, `authService.test.ts` | Executed (Passed) | Firebase SDK calls are mocked via `vi.mock`. |
| **Component Testing** | React UI rendering, forms, dialogs | `FoodCard.test.tsx`, `AuthModal.test.tsx`, `BunkApp.test.tsx`, `ViewsAndComponents.test.tsx` | Executed (Passed) | Heavy child views are mocked in `BunkApp.test.tsx`. |
| **Application State** | `BunkProvider` cart & `localStorage` isolation | `tests/unit/state/bunkState.test.tsx` | Executed (Passed) | Uses mocked service subscriptions. |
| **Security Rules** | Structural inspection of `database.rules.json` | `tests/security/database.rules.test.ts` (outside default run) | Not executed in `npm test` | No Firebase Emulator runtime authorization tests. |
| **Out of Scope** | Real Razorpay settlement, real SMTP, full browser E2E | — | Not Implemented | Requires live credentials / Playwright / Emulator. |

---

## 4. Testing Tools and Environment

| Tool | Purpose | Configuration / Usage Reference |
| :--- | :--- | :--- |
| **Vitest (`v5.1.2`)** | Test runner & assertion library | `vitest.config.ts`, `package.json` (`npm test`) |
| **V8 Coverage (`@vitest/coverage-v8`)** | Statement, branch, function, line coverage | `npm run test:coverage` |
| **React Testing Library** | DOM rendering & user-event simulation | `tests/components/*.test.tsx` |
| **jsdom** | Simulated browser DOM & `localStorage` | `vitest.config.ts` |

---

## 5. FIVE PRIMARY BUSINESS RULES AND TEST TRACEABILITY

### 5.1 Professor's Mandatory Rule-to-Test Table

| Rule | Test file:line | If untested — what stops you |
|---|---|---|
| **R1:** Cash Payment is available only to an authenticated Student with an active Campus Membership for the target Campus. | `tests/unit/orders/orderService.test.ts:74`, `tests/unit/orders/orderService.test.ts:78` | Service/UI eligibility is tested; **DB-level** `/orders` write enforcement is untested because Firebase Emulator is not configured. |
| **R2:** Manual Closure by the Canteen Owner prevents new orders even during otherwise valid Operating Hours. | `tests/unit/canteens/canteenService.test.ts:87`, `tests/unit/orders/orderService.test.ts:97` | Service-level precedence is tested; **DB-level** enforcement is untested without Firebase Emulator. |
| **R3:** A Category cannot be deleted while any Menu Item in that Canteen still references it. | `tests/unit/categories/categoryService.test.ts:64` | — (adequately tested within service-layer scope; non-atomic RTDB multi-write is a design limitation, not a test blocker). |
| **R4:** The Order Total is calculated from the validated item Subtotal plus a rounded 5% Platform Tax. | `tests/unit/orders/orderService.test.ts:83` | — |
| **R5:** A Visitor's Order History displays only their own Orders placed within the last three hours. | `tests/unit/orders/orderService.test.ts:125` | Application-level 3-hour boundary filtering is tested; **DB-level** time-window enforcement is untested because `database.rules.json` does not enforce 3-hour expiry. |

### 5.2 Mandatory Tested-Rule Count
**Primary rules tested: 5/5** (at the application/service enforcement level defined in `DESIGN.md`; `R1`, `R2`, and `R5` remain untested at the Firebase Realtime Database security-rules layer).

### 5.3 Mandatory Weak-Test Statement
**One weak test:** `"defines Visitor order history TTL as exactly 3 hours (10,800,000 ms)"` at `tests/unit/orders/orderService.test.ts:103` — It only asserts that an exported constant equals `3 * 60 * 60 * 1000`, which does not verify that Visitor order filtering actually excludes expired orders. (See [Section 18](#18-one-weak-test-and-why) for full analysis.)

### 5.4 Rule Traceability Matrix

| Rule ID | Production Enforcement | Test Case IDs | Tested Scenarios | Missing Scenarios | Assessment |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **R1** | `orderService.ts:98` | `ORDER-02`, `ORDER-03` | Active student member, Visitor (`null`), unauthorized campus | DB-level `/orders` write rejection | Tested (Service/UI) |
| **R2** | `canteenService.ts:342` | `CANTEEN-05`, `ORDER-05` | Manual closure during open hours; order rejection | DB-level write rejection | Tested (Service) |
| **R3** | `categoryService.ts:87` | `CAT-03`, `CAT-04` | Reject delete when in use; delete when unused | Concurrent Menu Item add during delete | Tested (Service) |
| **R4** | `orderService.ts:177` | `ORDER-04` | Subtotal, 5% rounded tax, total | Unavailable item rejection in same test | Tested (Service) |
| **R5** | `state.tsx` / `orderService.ts` | `ORDER-07`, `ORDER-08` | Just before 3h, at 3h, just after 3h | Auto-expiry of already-mounted list | Tested (App Filter) |

---

## 6. Test Design Methodology

- **Specification-Based Testing:** Derived from business rules in `DESIGN.md` (e.g., `canUseCashPayment` in `orderService.test.ts:74-82`, `deleteCanteenCategoryInDb` in `categoryService.test.ts:64-75`).
- **Boundary Value Analysis (BVA):** Applied to Operating Hours (`08:29` vs `08:30` and `20:00` vs `20:01` IST in `canteenService.test.ts:57-76`) and Visitor 3-hour Order History (`orderService.test.ts:125`).
- **Equivalence Partitioning:** Applied to `Role` routing (`routing.test.ts`), `FoodType` / `jainAvailable` (`FoodCard.test.tsx`), and `getFriendlyAuthErrorMessage` error codes (`authService.test.ts`).
- **Property-Based Testing:** **None implemented** (no `fast-check` or generated-input tests exist; all tests use concrete examples).
- **Structural Testing:** V8 coverage (`npm run test:coverage`) identifies uncovered branches in large views (`CanteenView.tsx`, `UniversityView.tsx`).

---

## 7. Arrange–Act–Assert Analysis

Example from `tests/unit/canteens/canteenService.test.ts:87` (**R2 — Manual Closure**):
```ts
// Arrange
const canteen = makeCanteen({ manualClosed: true, closureReason: "Kitchen maintenance" });
// Act
const status = getCanteenOrderingStatus(canteen, activeUniversity);
// Assert
expect(status.canOrder).toBe(false);
expect(status.reason).toContain("Kitchen maintenance");
```
- **Arrange:** Creates a `Canteen` with `manualClosed: true` and a `closureReason`.
- **Act:** Calls `getCanteenOrderingStatus` with an active `University`.
- **Assert:** Verifies both `canOrder === false` and that the closure reason is surfaced.

---

## 8. Comprehensive Module-Wise Test Inventory

Total executed in `npm run test:coverage`: **18 test files, 86 passing tests, 0 failed**.

| Module | Test File | Test Count | Main Behaviors Verified |
| :--- | :--- | :---: | :--- |
| **A. Auth & Types** | `tests/unit/auth/authService.test.ts`, `authTypes.test.ts`, `tests/components/AuthModal.test.tsx` | 22 | Email/Google/Passwordless auth, profile updates, password toggle, type contracts |
| **B. Routing** | `tests/unit/routing/routing.test.ts` | 5 | Role-based default tabs and fallback routing |
| **C. Campuses** | `tests/unit/universities/universityService.test.ts` | 3 | Campus status & approval operations |
| **D. Canteens** | `tests/unit/canteens/canteenService.test.ts` | 6 | Operating hours boundaries, weekly holiday, manual closure, On Hold visibility |
| **E–F. Students & Import** | `tests/unit/students/studentService.test.ts`, `tests/unit/spreadsheet/xlsxHelper.test.ts` | 4 | Student membership & spreadsheet parsing/validation |
| **G–I. Categories & Menu** | `tests/unit/categories/categoryService.test.ts`, `menuService.test.ts`, `FoodCard.test.tsx` | 16 | Category CRUD/deletion guard, menu CRUD, Veg/Jain dialog |
| **J. State & Shell** | `tests/unit/state/bunkState.test.tsx`, `bunkTypes.test.ts`, `tests/components/BunkApp.test.tsx` | 13 | Cart `localStorage` persistence, role view routing, SettingsView |
| **K–M. Orders & Privacy** | `tests/unit/orders/orderService.test.ts` | 9 | Cash eligibility, 5% tax, manual closure, 3-hour Visitor window, query scoping |
| **L. Payments** | `tests/unit/payments/razorpayService.test.ts` | 3 | INR-to-paise conversion, success callback, dismissal |
| **N. Email** | `tests/unit/mail/mailService.test.ts` | 2 | Passwordless invite dispatch & failure handling |
| **P. Views & Shared UI** | `tests/components/ViewsAndComponents.test.tsx` | 3 | `OrderTimeline` token display, `StudentView` order history |

---

## 9. Detailed Test Case Specifications

| Test ID | Module | Test Name | Technique | Test Reference | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `ORDER-02` | K | `allows cash payment for an active student with an active campus membership` | Specification | `tests/unit/orders/orderService.test.ts:74` | Passed |
| `ORDER-03` | K | `rejects cash payment for a visitor (null user) or unauthorized campus` | Equivalence Partition | `tests/unit/orders/orderService.test.ts:78` | Passed |
| `ORDER-04` | K | `calculates subtotal, 5% rounded platform tax, and total accurately` | Specification | `tests/unit/orders/orderService.test.ts:83` | Passed |
| `CANTEEN-02` | D | `returns true at opening boundary 08:30 IST and false just before at 08:29 IST` | BVA | `tests/unit/canteens/canteenService.test.ts:57` | Passed |
| `CANTEEN-05` | D | `ensures manual temporary closure overrides open operating hours` | Specification | `tests/unit/canteens/canteenService.test.ts:87` | Passed |
| `CAT-03` | G | `prevents deletion when a category is in use by existing menu items` | Specification | `tests/unit/categories/categoryService.test.ts:64` | Passed |
| `ORDER-08` | M | `filters visitor orders at the 3-hour boundary (just before, at, and just after)` | BVA | `tests/unit/orders/orderService.test.ts:125` | Passed |

---

## 10. Boundary Value Analysis

| Boundary | Input | Position | Expected Behavior | Test Reference | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Opening Time (08:30 IST)** | `08:29 IST` | Just below | `false` (Closed) | `canteenService.test.ts:57` | Passed |
| **Opening Time (08:30 IST)** | `08:30 IST` | At boundary | `true` (Open) | `canteenService.test.ts:57` | Passed |
| **Closing Time (20:00 IST)** | `20:00 IST` | At boundary | `true` (Open) | `canteenService.test.ts:67` | Passed |
| **Closing Time (20:00 IST)** | `20:01 IST` | Just above | `false` (Closed) | `canteenService.test.ts:67` | Passed |
| **Visitor 3-Hour Window** | `< 3h`, `= 3h`, `> 3h` | Before / At / After | Included before/at, excluded after | `orderService.test.ts:125` | Passed |

---

## 11. Equivalence Partitioning

| Input Domain | Partition | Representative Input | Expected Behavior | Test Evidence |
| :--- | :--- | :--- | :--- | :--- |
| **Cash Payment** | Active Student Member | `role: "student"`, `status: "active"` | `true` | `orderService.test.ts:74` |
| **Cash Payment** | Visitor / Wrong Campus | `null` or different `universityId` | `false` | `orderService.test.ts:78` |
| **Category Name** | Whitespace-only | `"   "` | Rejected | `categoryService.test.ts:50` |
| **Category Name** | Case-insensitive duplicate | `"breakfast"` vs `"Breakfast"` | Rejected | `categoryService.test.ts:57` |

---

## 12. Property-Based and Structural Testing

- **Property-Based Testing:** Not implemented. Candidate invariants for future `fast-check` tests include: `totalAmount === subtotal + Math.round(subtotal * 0.05)` for all valid carts, and non-negative cart quantities.
- **Structural Testing:** V8 coverage (`src/features/**/*.{ts,tsx}`) is used to spot untested branches, not as a proxy for correctness.

---

## 13. Test Doubles and External Dependencies

| External Dependency | Test Double Type | Purpose | Test Reference |
| :--- | :--- | :--- | :--- |
| **Firebase Auth & RTDB** | Stub / Mock (`vi.mock`) | Return controlled snapshots & verify write calls | `authService.test.ts`, `orderService.test.ts` |
| **`window.Razorpay`** | Fake constructor | Simulate checkout success, failure, and dismissal | `razorpayService.test.ts` |
| **Current Time (`Date`)** | Explicit parameter (`now`) | Deterministic IST boundary testing | `canteenService.test.ts:57-76` |
| **`localStorage`** | jsdom built-in | Verify cart persistence & user isolation | `bunkState.test.tsx` |

---

## 14. Testability Analysis

- **Controllability & Observability:** Pure functions (`canUseCashPayment`, `validateCartAndCalculateTotals`, `isWithinOperatingHours`) accept explicit inputs and return deterministic results.
- **Test Seams:** Module-level `vi.mock` seams, `now: Date` parameter injection, and `window.Razorpay` stubbing.
- **Remaining Problems:** `BunkProvider` (`state.tsx`) and large views (`CanteenView.tsx`, `UniversityView.tsx`) remain hard to test without extensive mocking.

---

## 15. Test Execution Results

| Command | Actual Result | Exit Code | Execution Status | Notes |
| :--- | :--- | :---: | :--- | :--- |
| `npm run test:coverage` | **18 files passed, 86 tests passed, 0 failed** | `0` | Executed (2026-12-09) | Duration: 36.18s |

Historical progression: 8 files / 34 tests → 13 files / 45 tests → 15 files / 57 tests → 15 files / 62 tests → **18 files / 86 tests (current)**.

---

## 16. Code Coverage Analysis

Coverage scope: `src/features/**/*.{ts,tsx}` (V8 provider).

| Metric | Historical Latest | Current Verified (`18 files / 86 tests`) | Change |
| :--- | :---: | :---: | :---: |
| **Statements** | 21.28% | **26.08%** | +4.80 pp |
| **Branches** | 15.44% | **19.59%** | +4.15 pp |
| **Functions** | 18.88% | **22.23%** | +3.35 pp |
| **Lines** | 21.45% | **26.57%** | +5.12 pp |

Key file coverage: `BunkApp.tsx` (**97.14%**), `routing.ts` (**82.60%**), `mailService.ts` (**78.72%**), `FoodCard.tsx` (**66.66%**), `authService.ts` (**66.46%**), `razorpayService.ts` (**60.00%**), `orderService.ts` (**55.17%**), `categoryService.ts` (**54.76%**).

---

## 17. Test Quality Assessment

- **Regression Protection & Fast Feedback:** 86 isolated tests run in ~36s with coverage enabled and catch regressions in pricing, eligibility, and routing.
- **Test Code Smells:** Some large component mocks in `BunkApp.test.tsx` and `bunkState.test.tsx` trade integration realism for speed.

---

## 18. ONE WEAK TEST AND WHY

- **Actual test name:** `"defines Visitor order history TTL as exactly 3 hours (10,800,000 ms)"`
- **Exact test file:line:** `tests/unit/orders/orderService.test.ts:103`
- **System under test:** `VISITOR_ORDER_TTL_MS` constant in `orderService.ts`.
- **Actual assertion:**
  ```ts
  expect(VISITOR_ORDER_TTL_MS).toBe(3 * 60 * 60 * 1000);
  ```
- **Why the test is weak:** It only verifies a numeric constant, not that any filtering function actually uses `VISITOR_ORDER_TTL_MS` to exclude expired Visitor orders. If the filter were deleted, this test would still pass.
- **Why it remains harmless:** `orderService.test.ts:125` separately tests the actual 3-hour boundary filtering behavior.

---

## 19. Untested Behavior and Limitations

- **Firebase Emulator Authorization:** `database.rules.json` is not executed against an emulator.
- **Large Role Views:** `CanteenView.tsx`, `UniversityView.tsx`, `OwnerView.tsx`, and `VisitorView.tsx` are at 0% coverage.
- **Real Payment Settlement:** Razorpay Test Mode callbacks are unverified client-side events.

---

## 20. Security and Integration Testing

Structural rules tests (`tests/security/database.rules.test.ts`) do not establish runtime authorization correctness. Real SMTP delivery and live Razorpay settlement are not executed in the automated suite.

---

## 21. Reproducing the Tests

```bash
npm install
npm test
npm run test:coverage
npm run build
```

---

## 22. Viva Reference Index and Conclusion

| Viva Topic | Production `file:line` | Test `file:line` |
| :--- | :--- | :--- |
| **R1** Cash Payment Eligibility | `src/features/orders/services/orderService.ts:98` | `tests/unit/orders/orderService.test.ts:74,78` |
| **R2** Manual Closure Precedence | `src/features/canteens/services/canteenService.ts:342` | `tests/unit/canteens/canteenService.test.ts:87` |
| **R3** Category Deletion Guard | `src/features/menu/services/categoryService.ts:87` | `tests/unit/categories/categoryService.test.ts:64` |
| **R4** Order Total & 5% Tax | `src/features/orders/services/orderService.ts:177` | `tests/unit/orders/orderService.test.ts:83` |
| **R5** Visitor 3-Hour History | `src/features/bunk/state.tsx` | `tests/unit/orders/orderService.test.ts:125` |
| **Weak Test** | `VISITOR_ORDER_TTL_MS` | `tests/unit/orders/orderService.test.ts:103` |

**Conclusion:** The current suite comprises **18 passing test files and 86 passing tests**, covering **5/5 primary business rules** at the application/service layer, while honestly documenting DB-level authorization and client-side payment verification as remaining gaps.
