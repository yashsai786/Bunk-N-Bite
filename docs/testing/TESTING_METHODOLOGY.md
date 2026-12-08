# Testing Methodology (IT643 — Software Design and Testing)

1. **AAA Framework (Lectures 7–8):** Every test separates **Arrange** (SUT, fixtures, test doubles), **Act** (single observable action), and **Assert** (precise observable outcome).
2. **Test Case Derivation (Lectures 9–10):**
   - **Specification-based:** Role routing, COD eligibility, 5% platform tax, 3-hour Visitor TTL, category uniqueness.
   - **Boundary testing (Off/On):** Canteen operating hours (`08:29`/`08:30`, `20:00`/`20:01`), Visitor 3-hour TTL (`TTL-1`, `TTL`, `TTL+1`).
   - **Equivalence partitioning:** Valid/invalid emails, empty/whitespace/duplicate/valid categories, Veg/Non-Veg/Jain/Legacy items.
3. **Test Doubles (Lectures 11–12):**
   - **Stubs:** Controlled Firebase `onValue` / `get` responses, `fetch` stubs.
   - **Fakes:** In-memory `localStorage`, `MockRazorpay` SDK.
   - **Mocks/Spies:** Verifying `set`/`update`/`remove` DB paths, `addToCart`, `sendPasswordlessSignInLink`.
4. **Test Quality & Isolation (Lectures 15–16):** `vitest.setup.ts` restores fake timers, global stubs, env vars, `localStorage`, and mocks after every test.
