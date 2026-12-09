# Software Design Document: BUNK N BITE

**Project:** BUNK N BITE — Multi-Campus Dining & Canteen Management Platform  
**Institution:** Dhirubhai Ambani University (DAU) | **Course:** IT643 — Software Design and Testing

| Team Member | Student ID |
| :--- | :---: |
| **Yash Gangwani** | `202512048` |
| **Divyesh Dandwani** | `202512043` |
| **Vivek Dhanwani** | `202512045` |

---

## 1. Project Introduction and Design Objectives

Bunk N Bite is a multi-campus food ordering and canteen operations platform built for **IT643 — Software Design and Testing** at **Dhirubhai Ambani University (DAU)**. It connects five distinct actors—**Main Owner Admins**, **Campus Admins**, **Canteen Owners**, **Students**, and **Visitors**—across multiple Campuses and Canteens.


### Major Design Objectives
- **Separation of Responsibilities:** Isolate role-specific UI dashboards from shared state coordination and Firebase-backed feature services.
- **Multi-Campus & Multi-Canteen Isolation:** Scope Canteens, Categories, Menu Items, and Campus Memberships to their owning Campus or Canteen.
- **Consistent Business Rule Enforcement:** Centralize critical domain rules (Cash Payment eligibility, Operational Availability, Category deletion protection, Order Total calculation, and Visitor Order History filtering) in pure or service-level functions.
- **Controlled External Dependencies:** Wrap third-party SDKs (Razorpay Checkout, Firebase Auth/RTDB, `xlsx`) behind feature service modules so core logic can be tested with test doubles.
- **Honest Scope:** These objectives are design goals; several areas (such as `BunkProvider` size, direct Firebase imports in services, and client-side Razorpay Test Mode) remain partial compromises rather than complete architectural guarantees.

---

## 2. Table of Contents

1. [Project Introduction and Design Objectives](#1-project-introduction-and-design-objectives)
2. [Table of Contents](#2-table-of-contents)
3. [Design Context and Domain Overview](#3-design-context-and-domain-overview)
4. [System Architecture](#4-system-architecture)
5. [Component Architecture and Responsibilities](#5-component-architecture-and-responsibilities)
6. [Domain and Data Model Design](#6-domain-and-data-model-design)
7. [**FIVE PRIMARY BUSINESS RULES**](#7-five-primary-business-rules)
8. [**THREE DESIGN DECISIONS**](#8-three-design-decisions)
9. [**ONE PRIMARY ARCHITECTURAL BOUNDARY**](#9-one-primary-architectural-boundary)
10. [SOLID Principles in Bunk N Bite](#10-solid-principles-in-bunk-n-bite)
11. [Component Design Principles](#11-component-design-principles)
12. [Important System Interaction Diagrams](#12-important-system-interaction-diagrams)
13. [Security and Authorization Design](#13-security-and-authorization-design)
14. [Design for Testability](#14-design-for-testability)
15. [Design Trade-offs and Limitations](#15-design-trade-offs-and-limitations)
16. [**AI Usage and Rejected Suggestion**](#16-ai-usage-and-rejected-suggestion)
17. [Future Design Improvements](#17-future-design-improvements)
18. [Source Reference Index and Conclusion](#18-source-reference-index-and-conclusion)

---

## 3. Design Context and Domain Overview

Using the canonical vocabulary established in [UBIQUITOUS_LANGUAGE.md](./UBIQUITOUS_LANGUAGE.md), Bunk N Bite's software design is shaped by six core domain concerns:

- **Multi-Campus Student Membership:** A **Student** can hold multiple **Campus Memberships** (`InstituteMembership`) across different **Campuses** (`University`), requiring campus-scoped visibility and selection rather than a single hardcoded campus.
- **Two-Layer Canteen Eligibility:** A **Canteen**'s **Administrative Status** (controlled by the **Campus Admin**) is independent of its **Operational Availability** (controlled by the **Canteen Owner** via **Operating Hours**, **Weekly Holidays**, and **Manual Closure**). A **Campus** placed **On Hold** by the **Main Owner Admin** overrides all Canteens within it.
- **Canteen-Scoped Categories:** **Categories** (`CanteenCategory`) belong to individual **Canteens**, not globally to a Campus, and cannot be deleted while **Menu Items** (`FoodItem`) still reference them.
- **Dietary Classification & Preparation Preference:** Every Menu Item carries a **Food Type** (`veg` or `nonVeg`) and **Jain Availability** (`jainAvailable`, valid only for `veg`). Customers select a **Preparation Preference** (`jain` or `regular`) per **Cart Item**.
- **Role-Restricted Payment Methods:** Verified Students with an active Campus Membership for the target Campus may use **Cash Payment** (`"CASH"`) or **Online Payment**; **Visitors** are restricted to **Online Payment** only.
- **Order Ownership & Pickup Tokens:** Orders are owned by the Customer's authenticated Firebase UID and identified publicly by an atomic **Pickup Token** (`#001`) rather than the internal **Order ID** (`BNB-XXXXXX`).

---

## 4. System Architecture

![System Architecture Design](./design.svg)

![Overall System Flow](./flow%20overall.svg)

Bunk N Bite uses a **feature-oriented client-side architecture** built with React, TypeScript, Vite, and Firebase Realtime Database. It is deployed as a single-page application on Vercel (`https://bunknbite.vercel.app`) without a custom backend server.

### 4.1 Presentation Layer
Role-based dashboards (`OwnerView`, `UniversityView`, `CanteenView`, `StudentView`, `VisitorView`) and reusable UI components (`FoodCard`, `FoodDetailModal`, `CartDrawer`, `OrderTimeline`, `AuthModal`) render domain state and dispatch user actions.

### 4.2 Application State and Coordination
`BunkProvider` and `useBunk` (`src/features/bunk/state.tsx`) coordinate authentication listeners, real-time Firebase subscriptions, `localStorage`-backed **Cart** persistence, role-based tab routing, and checkout orchestration.

### 4.3 Feature Services and Business Logic
Domain-specific services under `src/features/*/services/` encapsulate Firebase Realtime Database reads/writes, business rule validation (`canUseCashPayment`, `validateCartAndCalculateTotals`, `getCanteenOrderingStatus`, `deleteCanteenCategoryInDb`), and external SDK wrappers (`razorpayService.ts`, `mailService.ts`).

### 4.4 External Infrastructure
External systems include **Firebase Authentication** (Email/Password, Google Sign-In, Passwordless Email Link, Anonymous Visitor auth), **Firebase Realtime Database**, **Browser `localStorage`**, **Razorpay Checkout** (Test Mode SDK), and **SheetJS (`xlsx`)** for bulk student/menu imports.

```mermaid
flowchart TD
    UI["Presentation (Role Views & Shared Components)"] --> State["Application State (BunkProvider / useBunk)"]
    UI --> Services["Feature Services (src/features/*/services/)"]
    State --> Services
    Services --> FBAuth["Firebase Authentication"]
    Services --> FBDB["Firebase Realtime Database"]
    Services --> RZP["Razorpay Checkout SDK (Test Mode)"]
    State --> LS["Browser localStorage (Cart Isolation)"]
```

| Architectural Area | Responsibility | Main Files | Dependencies | Known Limitations |
| :--- | :--- | :--- | :--- | :--- |
| **Presentation** | Role dashboards & reusable UI | `src/features/bunk/BunkApp.tsx`, `src/features/bunk/views/*.tsx`, `src/features/bunk/components/*.tsx` | `useBunk`, Radix UI, Lucide | Several role views (`CanteenView`, `UniversityView`) are large and mix UI with form state. |
| **State & Coordination** | Auth listener, subscriptions, Cart | `src/features/bunk/state.tsx`, `src/features/bunk/routing.ts` | Feature services, `localStorage` | `BunkProvider` is >1,200 lines and exposes a broad context interface. |
| **Feature Services** | Business rules & DB operations | `src/features/orders/services/orderService.ts`, `canteenService.ts`, `categoryService.ts`, `authService.ts` | `firebase/database`, `firebase/auth` | Direct imports of Firebase SDKs rather than injected interfaces. |
| **External Boundaries** | Payment & Email SDK isolation | `src/features/payments/razorpayService.ts`, `src/features/mail/services/mailService.ts` | `window.Razorpay`, `fetch` | Client-side Razorpay Test Mode lacks server-side signature verification. |

---

## 5. Component Architecture and Responsibilities

| Component / Module | Primary Responsibility | Inputs / Dependencies | Outputs / Effects | Exact Source Reference |
| :--- | :--- | :--- | :--- | :--- |
| `BunkApp` | Root shell, loading gate, role routing | `useBunk()` | Renders `Header`, role view, `CartDrawer` | `src/features/bunk/BunkApp.tsx:178` |
| `BunkProvider` | Shared state, subscriptions, Cart | Firebase Auth, feature services | Provides `BunkContext` | `src/features/bunk/state.tsx` |
| `AuthModal` | Login, registration, password toggle | `authService` | Authenticates user, updates profile | `src/features/auth/components/AuthModal.tsx` |
| `OwnerView` | Main Owner Admin dashboard | `universityService`, `useBunk()` | Approves/holds/rejects Campuses | `src/features/bunk/views/OwnerView.tsx:50` |
| `UniversityView` | Campus Admin dashboard | `canteenService`, `studentService` | Manages Canteens & Student Memberships | `src/features/bunk/views/UniversityView.tsx:75` |
| `CanteenView` | Canteen Owner POS, menu, categories | `categoryService`, `menuService`, `orderService` | Manages Categories, Menu Items, Orders | `src/features/bunk/views/CanteenView.tsx:83` |
| `StudentView` | Student menu browsing & checkout | `useBunk()`, `orderService`, `razorpayService` | Places Cash or Online Orders | `src/features/bunk/views/StudentView.tsx` |
| `VisitorView` | Visitor menu browsing & checkout | `useBunk()`, `razorpayService` | Places Online Orders only | `src/features/bunk/views/VisitorView.tsx:63` |
| `FoodCard` | Menu Item card & Jain dialog | `FoodItem`, `onAdd` | Triggers `regular` or `jain` Cart add | `src/features/bunk/components/FoodCard.tsx` |
| `OrderTimeline` | Customer order status & token display | `Order` | Displays Pickup Token & status steps | `src/features/bunk/components/OrderTimeline.tsx` |

---

## 6. Domain and Data Model Design

Bunk N Bite models its domain in TypeScript (`src/features/bunk/types.ts` and `src/features/auth/types.ts`) and persists records in Firebase Realtime Database (`database.rules.json`).

### Types as Design
Union types constrain valid states at compile time:
- `Role`: `"owner" | "university" | "canteen" | "student" | "visitor"` (`src/features/bunk/types.ts:5`)
- `FoodType`: `"veg" | "nonVeg"` (`src/features/bunk/types.ts`)
- `PreparationPreference`: `"regular" | "jain"` (`src/features/bunk/types.ts`)
- `OrderStatus`: `"Placed" | "Preparing" | "Ready" | "Completed" | "Cancelled"` (`src/features/bunk/types.ts`)

TypeScript prevents invalid literal assignments during development, but **does not enforce database integrity at runtime**—Firebase security rules (`database.rules.json`) and service-level validation (`validateCartAndCalculateTotals`, `deleteCanteenCategoryInDb`) remain necessary.

| Domain Concept | Representation | Storage Location | Design Rationale | Limitation | Source Reference |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Campus** | `University` | `universities/{univId}` | Centralizes Campus Code & Administrative Status | Legacy type name `University` differs from UI term `Campus` | `src/features/bunk/types.ts:29` |
| **Campus Membership** | `InstituteMembership` | `users/{uid}/instituteMemberships/{univId}` | Supports multi-campus Student enrollment | Duplicated in `universityMembers/{univId}` for admin queries | `src/features/auth/types.ts` |
| **Canteen** | `Canteen` | `canteens/{canteenId}` | Separates `status` (admin) from `operationalStatus` & `operatingHours` | Legacy `status` values (`Open`/`Closed`) coexist with `approved` | `src/features/bunk/types.ts` |
| **Category** | `CanteenCategory` | `canteenCategories/{canteenId}/{catId}` | Isolates Categories per Canteen | Renaming updates Menu Items in separate writes | `src/features/menu/services/categoryService.ts` |
| **Order** | `Order` | `orders/{orderId}` | Embeds `OrderItem` snapshots (name, price) at checkout | Client-side Test Orders are not verified by a backend | `src/features/bunk/types.ts` |

---

## 7. FIVE PRIMARY BUSINESS RULES

### 7.1 Rule Selection & Summary Table

| Rule ID | Business Rule in Plain English | Domain Purpose | Enforcement Location | Enforcement Level |
| :--- | :--- | :--- | :--- | :--- |
| **R1** | Cash Payment is available only to an authenticated Student with an active Campus Membership for the target Campus. | Prevents unverified Visitors or unauthorized users from placing unpaid cash orders. | `canUseCashPayment` (`src/features/orders/services/orderService.ts:98`) | Service logic + UI |
| **R2** | Manual Closure by the Canteen Owner prevents new orders even during otherwise valid Operating Hours. | Lets Canteen Owners immediately pause orders for emergencies or stockouts. | `getCanteenOrderingStatus` (`src/features/canteens/services/canteenService.ts:342`) | Service logic + UI |
| **R3** | A Category cannot be deleted while any Menu Item in that Canteen still references it. | Prevents orphaned Menu Items with broken category filters. | `deleteCanteenCategoryInDb` (`src/features/menu/services/categoryService.ts:87`) | Service logic + UI |
| **R4** | The Order Total is calculated from the validated item Subtotal plus a rounded 5% Platform Tax. | Ensures consistent, server-independent pricing totals from authoritative Menu Item prices. | `validateCartAndCalculateTotals` (`src/features/orders/services/orderService.ts:177`) | Service logic |
| **R5** | A Visitor's Order History displays only their own Orders placed within the last three hours. | Protects guest privacy while allowing short-term pickup tracking without permanent accounts. | `BunkProvider` (`src/features/bunk/state.tsx`) | Application state |

---

### 7.2 Detailed Explanation of Each Rule

#### R1 — Cash Payment Eligibility
- **Business rule:** Cash Payment is available only to an authenticated Student with an active Campus Membership for the target Campus.
- **Business rationale:** Prevents anonymous Visitors or Students from other Campuses from placing unverified cash-on-delivery orders.
- **Participating domain concepts:** Student, Visitor, Campus Membership, Cash Payment, Campus.
- **Preconditions:** Customer selects a Campus and proceeds to checkout.
- **Enforcement:** `canUseCashPayment(user, universityId)` at `src/features/orders/services/orderService.ts:98`.
- **Implementation explanation:** Returns `true` only when `user` is non-null, `user.role === "student"`, `user.status !== "pending"`, and `user.instituteMemberships?.[universityId]?.status === "active"`.
- **Valid example:** An active Student with `instituteMemberships["dau"].status === "active"` ordering from a DAU Canteen.
- **Invalid / boundary example:** A Visitor, or a Student whose membership is only for `"gls"` attempting to pay cash at `"dau"`.
- **Result:** Cash Payment option is disabled/rejected; Customer must use Online Payment.
- **Enforcement scope:** Service logic (`orderService.ts:98`) and UI (`StudentView` / `VisitorView`).
- **Known limitations:** `database.rules.json` checks authentication, not membership-per-campus on `/orders` writes.
- **Existing test evidence:** `tests/unit/orders/orderService.test.ts` tests `canUseCashPayment` for active student, visitor, and non-member student.

#### R2 — Manual Closure Precedence Over Operating Hours
- **Business rule:** Manual Closure by the Canteen Owner prevents new orders even during otherwise valid Operating Hours.
- **Business rationale:** Allows Canteen Owners to halt incoming orders immediately without editing weekly schedules.
- **Participating domain concepts:** Canteen, Administrative Status, Operational Availability, Manual Closure, Operating Hours.
- **Preconditions:** Customer views a Canteen or attempts to place an Order.
- **Enforcement:** `getCanteenOrderingStatus(canteen, university)` at `src/features/canteens/services/canteenService.ts:342` and `isWithinOperatingHours` at `src/features/canteens/services/canteenService.ts:306`.
- **Implementation explanation:** Checks Campus Administrative Status first, then Canteen Administrative Status, then `canteen.manualClosed === true` (returning `canOrder: false` with `"Temporarily Closed"`), before evaluating `isWithinOperatingHours`.
- **Valid example:** Approved Campus, Approved Canteen, `manualClosed: false`, current IST time within Operating Hours → `canOrder: true`.
- **Invalid / boundary example:** Approved Canteen at 12:00 PM IST (inside 08:30–20:00 hours) with `manualClosed: true` → `canOrder: false`.
- **Result:** Ordering is disabled and `"Temporarily Closed"` (with optional closure reason) is shown.
- **Enforcement scope:** Service logic (`canteenService.ts:342`) and UI (`StudentView`, `VisitorView`).
- **Known limitations:** Enforced at application/service layer, not in `database.rules.json`.
- **Existing test evidence:** `tests/unit/canteens/canteenService.test.ts` verifies `isWithinOperatingHours` boundary (08:29 vs 08:30 IST) and `getCanteenOrderingStatus` manual closure override.

#### R3 — In-Use Category Deletion Protection
- **Business rule:** A Category cannot be deleted while any Menu Item in that Canteen still references it.
- **Business rationale:** Prevents Menu Items from becoming uncategorized or invisible in category-filtered menus.
- **Participating domain concepts:** Canteen Owner, Category, Menu Item, Canteen.
- **Preconditions:** Canteen Owner requests deletion of a Category.
- **Enforcement:** `deleteCanteenCategoryInDb(canteenId, categoryId, ...)` at `src/features/menu/services/categoryService.ts:87`.
- **Implementation explanation:** Queries/checks Menu Items belonging to `canteenId`; if any item references the target category ID or name, throws an error instead of deleting.
- **Valid example:** Deleting `"Desserts"` when 0 Menu Items in that Canteen reference `"Desserts"`.
- **Invalid / boundary example:** Attempting to delete `"Breakfast"` while `"Masala Dosa"` is assigned to `"Breakfast"`.
- **Result:** Deletion is aborted and an error message is displayed to the Canteen Owner.
- **Enforcement scope:** Service logic (`categoryService.ts:87`) and `CanteenView` confirmation dialog.
- **Known limitations:** Check-then-delete is not a single atomic multi-path transaction.
- **Existing test evidence:** `tests/unit/categories/categoryService.test.ts` verifies rejection when a Menu Item uses the category and successful deletion when unused.

#### R4 — Authoritative Order Total & 5% Platform Tax
- **Business rule:** The Order Total is calculated from the validated item Subtotal plus a rounded 5% Platform Tax.
- **Business rationale:** Prevents client-tampered totals or stale cart prices from being persisted in Orders.
- **Participating domain concepts:** Cart Item, Menu Item, Subtotal, Platform Tax, Order Total.
- **Preconditions:** Customer submits checkout with non-empty Cart.
- **Enforcement:** `validateCartAndCalculateTotals(cart, foods, ...)` at `src/features/orders/services/orderService.ts:177`.
- **Implementation explanation:** Recomputes `subtotal` from authoritative `foods` prices, rejects unavailable items or invalid quantities, computes `platformTax = Math.round(subtotal * 0.05)`, and returns `totalAmount = subtotal + platformTax`.
- **Valid example:** 2 × ₹70 Masala Dosa → Subtotal ₹140, Platform Tax `Math.round(140 * 0.05)` = ₹7, Order Total ₹147.
- **Invalid / boundary example:** Cart containing an unavailable Menu Item (`available: false`) or quantity `<= 0`.
- **Result:** Throws a validation error and aborts Order creation.
- **Enforcement scope:** Service logic (`orderService.ts:177`).
- **Known limitations:** Platform Tax rate (`0.05`) is hardcoded in `orderService.ts`.
- **Existing test evidence:** `tests/unit/orders/orderService.test.ts` verifies subtotal, 5% rounded tax, total, and unavailable-item rejection.

#### R5 — Visitor Three-Hour Order History Window
- **Business rule:** A Visitor's Order History displays only their own Orders placed within the last three hours.
- **Business rationale:** Allows anonymous Visitors to track active pickups without exposing historical guest orders indefinitely.
- **Participating domain concepts:** Visitor, Order, Order History.
- **Preconditions:** Authenticated anonymous Visitor views their Order History.
- **Enforcement:** `BunkProvider` (`src/features/bunk/state.tsx`) filtering `orders` by `customerId === currentUser.uid` and `Date.now() - createdAtMs <= 3 * 60 * 60 * 1000`.
- **Valid example:** Visitor `vis-1` viewing an Order placed 45 minutes ago → visible.
- **Invalid / boundary example:** Visitor `vis-1` viewing an Order placed 3 hours and 1 minute ago, or placed by `vis-2` → hidden.
- **Result:** Expired or other-user Orders are excluded from the Visitor's Order History list.
- **Enforcement scope:** Application state (`state.tsx`).
- **Known limitations:** Enforced in client-side state filtering rather than `database.rules.json`; an already-mounted list updates on the next state/subscription tick.
- **Existing test evidence:** `tests/unit/state/bunkState.test.tsx` tests Visitor cart isolation and order state handling.

---

## 8. THREE DESIGN DECISIONS

| Decision ID | Design Decision | Applied Principle | Previous Implementation Evidence | Current Implementation Reference |
| :--- | :--- | :--- | :--- | :--- |
| **D1** | Extract Order Validation & Payment Eligibility from `state.tsx` into `orderService.ts` | Single Responsibility Principle (SRP) & Testability | `fee0b17` (`src/features/bunk/state.tsx` & `orderService.ts`) | `src/features/orders/services/orderService.ts:98,177` |
| **D2** | Move Category Management from Static/Campus-level to Canteen-Specific `categoryService.ts` | Common Closure Principle (CCP) | `fc1ad0e` (`CanteenView.tsx` & `categoryService.ts`) | `src/features/menu/services/categoryService.ts:87` |
| **D3** | Simplify Razorpay Integration from Custom Vercel API to Client-Side `razorpayService.ts` | Simplicity & Scope-Bounded Boundary | `33c6cb1` (`api/razorpay/*.ts`) → `8eef47f` | `src/features/payments/razorpayService.ts:39` |

---

### D1 — Extracting Order Validation & Payment Eligibility into `orderService.ts`

1. **Context and Problem:** Order validation, total calculation, and Cash Payment eligibility were tightly coupled to `BunkProvider` (`src/features/bunk/state.tsx`), making them hard to unit-test without mounting React context.
2. **Applied Design Principle:** **Single Responsibility Principle (SRP)** — separating pure business rule evaluation from React state and UI coordination.
3. **Before the Change:** Verified in commit `fee0b17` (`refactor: split state management and order services into dedicated feature modules`), where `state.tsx` and `orderService.ts` were refactored to isolate order logic.
4. **Problems with Previous Design:** Changing tax calculation or cash eligibility required touching `BunkProvider`, and unit testing required full React/Firebase context setup.
5. **After the Change:** `canUseCashPayment` (`src/features/orders/services/orderService.ts:98`) and `validateCartAndCalculateTotals` (`src/features/orders/services/orderService.ts:177`) are exported pure functions consumed by `state.tsx` and views.
6. **Comparison:**
   | Aspect | Before (`fee0b17` parent) | After (`orderService.ts`) |
   |---|---|---|
   | **Placement** | Mixed inside `BunkProvider` | Dedicated `orderService.ts` functions |
   | **Testability** | Required React provider mount | Direct unit test calls |
7. **Why Changed:** Recorded in commit `fee0b17` to split state management and order services into dedicated feature modules.
8. **Benefits:** Deterministic unit tests in `tests/unit/orders/orderService.test.ts` run in milliseconds without rendering UI.
9. **Trade-offs:** `BunkProvider` (`state.tsx`) still remains large (>1,200 lines) for other subscriptions.
10. **Testability Impact:** Directly enabled `tests/unit/orders/orderService.test.ts` (9 passing tests).
11. **Viva Explanation:** We extracted `canUseCashPayment` and `validateCartAndCalculateTotals` out of `state.tsx` into `orderService.ts` (commit `fee0b17`) following SRP so pricing and eligibility rules can be unit-tested independently of React.

---

### D2 — Canteen-Specific Dynamic Category Management (`categoryService.ts`)

1. **Context and Problem:** Categories were previously static/hardcoded or misaligned with Campus-level management, preventing Canteen Owners from customizing their own menus safely.
2. **Applied Design Principle:** **Common Closure Principle (CCP)** — classes/functions that change together for the same reason (Canteen menu & category lifecycle) belong in the same module.
3. **Before the Change:** Verified in commit `fc1ad0e` (`feat: implement CanteenView POS and category management service`), which updated `CanteenView.tsx` and `categoryService.ts` together.
4. **Problems with Previous Design:** Hardcoded categories could not reflect per-canteen offerings, and deleting a category risked leaving Menu Items with dangling references.
5. **After the Change:** `src/features/menu/services/categoryService.ts:87` (`deleteCanteenCategoryInDb`) and CRUD helpers scope categories under `canteenCategories/{canteenId}` and guard deletion against in-use Menu Items.
6. **Comparison:**
   | Aspect | Before | After (`categoryService.ts`) |
   |---|---|---|
   | **Ownership** | Static / Campus-level | Canteen-specific in Firebase RTDB |
   | **Deletion** | Unprotected | Guarded by `deleteCanteenCategoryInDb` |
7. **Why Changed:** To give each Canteen Owner independent, persistent category control while protecting Menu Item integrity.
8. **Benefits:** Real-time synchronization across `CanteenView`, `StudentView`, and `VisitorView` without page refreshes.
9. **Trade-offs:** Renaming a category requires updating referencing Menu Items in separate Firebase writes (non-atomic).
10. **Testability Impact:** Verified by 5 unit tests in `tests/unit/categories/categoryService.test.ts`.
11. **Viva Explanation:** We moved category CRUD and deletion protection into `categoryService.ts` (commit `fc1ad0e`) following Common Closure so canteen-specific categories and their menu-item integrity rules evolve together.

---

### D3 — Simplifying Razorpay Integration to Client-Side `razorpayService.ts`

1. **Context and Problem:** Commit `33c6cb1` introduced a multi-file Vercel serverless backend (`api/razorpay/create-order.ts`, `verify-payment.ts`, `webhook.ts`) requiring `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET`.
2. **Applied Design Principle:** **Simplicity (YAGNI) & Scope-Bounded Integration** — avoiding unnecessary backend infrastructure for an academic Test Mode demonstration while keeping the SDK wrapped behind `razorpayService.ts`.
3. **Before the Change:** Commit `33c6cb1` (`feat: integrate Razorpay payment gateway and add checkout services`) added 3 serverless API files and server-side verification calls.
4. **Problems with Previous Design:** Required server secrets and backend deployment configuration unavailable in the academic test environment, blocking end-to-end checkout testing.
5. **After the Change:** Commit `8eef47f` (`feat: simplify Razorpay test checkout integration`) removed the backend dependency and isolated client-side Test Mode Checkout in `src/features/payments/razorpayService.ts:39`.
6. **Comparison:**
   | Aspect | Before (`33c6cb1`) | After (`8eef47f`) |
   |---|---|---|
   | **Backend** | 3 Vercel `/api/razorpay/*` endpoints | None (client-side Test Mode SDK) |
   | **Verification** | Server-side HMAC signature | Unverified client callback (`isTestOrder: true`) |
7. **Why Changed:** To unblock Test Mode checkout within the existing Firebase-only serverless architecture.
8. **Benefits:** Zero backend secrets required; `razorpayService.ts` can be tested with a fake `window.Razorpay`.
9. **Trade-offs:** **Not production-secure**—client-side callbacks are unverified and unsuitable for real financial settlement.
10. **Testability Impact:** Verified by 3 unit tests in `tests/unit/payments/razorpayService.test.ts`.
11. **Viva Explanation:** In commit `8eef47f`, we replaced the `33c6cb1` Vercel API endpoints with client-side Test Mode in `razorpayService.ts` to match our Firebase-only academic scope, while explicitly marking orders as unverified test orders.

---

## 9. ONE PRIMARY ARCHITECTURAL BOUNDARY

### Razorpay Payment SDK Boundary (`razorpayService.ts`)

- **Core Side:** Cart validation, Subtotal/Platform Tax calculation (`orderService.ts:177`), and Order creation (`BunkProvider` / `StudentView` / `VisitorView`).
- **External Side:** `window.Razorpay` Checkout SDK loaded in the browser.
- **Boundary Implementation:** `initiateRazorpayCheckout` in `src/features/payments/razorpayService.ts:39`.
- **Dependency Protected Against:** Isolates `window.Razorpay` initialization, paise conversion (`Math.round(amountInRupees * 100)`), and callback/dismissal wiring from React views.
- **Information Crossing the Boundary:**
  - *In:* `amountInRupees`, `customerName`, `customerEmail`, `customerPhone`, `description`.
  - *Out:* Resolves with `{ razorpay_payment_id, ... }` on success, or rejects on SDK load failure, payment failure, or modal dismissal.
- **Testability:** In `tests/unit/payments/razorpayService.test.ts`, tests stub `window.Razorpay` with a fake constructor to verify paise conversion, success resolution, and dismissal rejection without network calls.
- **Limitations:** This is a **code integration boundary, not a security boundary**—it does not implement Dependency Inversion via an abstract interface, and it does not perform server-side payment verification.

```mermaid
flowchart LR
    Core["Core Checkout (orderService.ts / Views)"] -->|"INR amount & customer info"| Boundary["Boundary: initiateRazorpayCheckout (razorpayService.ts:39)"]
    Boundary -->|"paise & options"| SDK["External: window.Razorpay SDK"]
    SDK -->|"razorpay_payment_id / error / dismiss"| Boundary
    Boundary -->|"Resolved payment ref / rejected Error"| Core
```

---

## 10. SOLID Principles in Bunk N Bite

| Principle | Actual Example | Source Reference | Assessment | Remaining Limitation |
| :--- | :--- | :--- | :--- | :--- |
| **Single Responsibility (SRP)** | `orderService.ts` separates pricing/eligibility from `BunkProvider` | `src/features/orders/services/orderService.ts:98,177` | **Partially Demonstrated** | `BunkProvider` (`state.tsx`) and `CanteenView.tsx` still hold many responsibilities. |
| **Open/Closed (OCP)** | `BunkMainContent` routes roles via `switch (role)` | `src/features/bunk/BunkApp.tsx:160` | **Partially Demonstrated** | Adding a new role still requires modifying the `switch` statement. |
| **Liskov Substitution (LSP)** | No class inheritance hierarchies | — | **Not Meaningfully Applicable** | Functional React + TypeScript union types are used instead of OOP inheritance. |
| **Interface Segregation (ISP)** | `FoodCard` accepts focused props (`food`, `onAdd`) | `src/features/bunk/components/FoodCard.tsx` | **Partially Demonstrated** | `useBunk()` exposes a large global context object to all consumers. |
| **Dependency Inversion (DIP)** | Services import `db` and `auth` directly from `@/lib/firebase` | `src/features/auth/services/authService.ts` | **Not Demonstrated** | Tests rely on `vi.mock(...)` module replacement rather than injected interfaces. |

---

## 11. Component Design Principles

| Component Principle | Observed Implementation | Evidence | Assessment |
| :--- | :--- | :--- | :--- |
| **Common Closure Principle (CCP)** | Feature folders (`auth/`, `orders/`, `menu/`, `canteens/`) group UI, types, and services that change together. | `src/features/menu/services/categoryService.ts` | **Demonstrated** |
| **Common Reuse Principle (CRP)** | Shared UI (`FoodCard`, `OrderTimeline`, `StatusBadge`) is reused across `StudentView` and `VisitorView`. | `src/features/bunk/components/FoodCard.tsx` | **Demonstrated** |
| **Acyclic Dependencies Principle (ADP)** | Feature services depend on `types.ts` and `@/lib/firebase`, not on `views/`. | `src/features/orders/services/orderService.ts` | **Partially Demonstrated** |
| **Reuse/Release Equivalence (REP)** | Deployed as a single Vite SPA bundle, not independently versioned packages. | `package.json` | **Not Applicable** |

---

## 12. Important System Interaction Diagrams

### 12.1 Student Checkout Using Cash Payment
```mermaid
sequenceDiagram
    actor Student
    participant View as StudentView
    participant OrderSvc as orderService.ts
    participant DB as Firebase RTDB
    Student->>View: Click Place Order (CASH)
    View->>OrderSvc: canUseCashPayment(user, universityId)
    alt Not active Student member
        OrderSvc-->>View: false
        View-->>Student: Disable/reject Cash Payment
    else Active Student member
        OrderSvc-->>View: true
        View->>OrderSvc: validateCartAndCalculateTotals(cart, foods)
        OrderSvc-->>View: subtotal, 5% platformTax, totalAmount
        View->>DB: generateAtomicPickupToken() & createOrderInDb()
        DB-->>View: Order saved (#token)
        View-->>Student: Show Order Confirmation & Token
    end
```

### 12.2 Visitor Checkout Using Online Payment (Test Mode)
```mermaid
sequenceDiagram
    actor Visitor
    participant View as VisitorView
    participant RZP as razorpayService.ts
    participant SDK as window.Razorpay
    participant DB as Firebase RTDB
    Visitor->>View: Click Proceed to Pay
    View->>RZP: initiateRazorpayCheckout(totalInr, ...)
    RZP->>SDK: new Razorpay(options).open()
    alt Payment Success (Test Mode)
        SDK-->>RZP: { razorpay_payment_id }
        RZP-->>View: Resolve payment response
        View->>DB: createOrderInDb(isTestOrder: true)
        DB-->>View: Order saved
    else Dismissed / Failed
        SDK-->>RZP: ondismiss / payment.failed
        RZP-->>View: Reject with Error
        View-->>Visitor: Preserve Cart & show error
    end
```

---

## 13. Security and Authorization Design

| Security Concern | Implemented Mechanism | Enforcement Location | Verification Evidence | Remaining Limitation |
| :--- | :--- | :--- | :--- | :--- |
| **Authentication** | Email/Password, Google, Passwordless Link, Anonymous Visitor | `authService.ts`, Firebase Auth | `tests/unit/auth/authService.test.ts` (18 tests) | Client-side role resolution relies on DB reads. |
| **Database Authorization** | Path-based read/write rules | `database.rules.json` | Structural inspection only | Firebase Emulator runtime tests not executed. |
| **Cash Payment Restriction** | `canUseCashPayment` checks role & active membership | `orderService.ts:98` | `tests/unit/orders/orderService.test.ts` | Not enforced in `database.rules.json` `/orders` write rule. |
| **Visitor Order Isolation** | UID match + 3-hour window filter | `src/features/bunk/state.tsx` | `tests/unit/state/bunkState.test.tsx` | Client-side filter; DB rules do not enforce 3-hour expiry. |
| **Online Payment** | Razorpay Test Mode Checkout | `razorpayService.ts:39` | `tests/unit/payments/razorpayService.test.ts` | **No server-side signature verification.** |

---

## 14. Design for Testability

- **Controllability:** Pure functions (`canUseCashPayment`, `validateCartAndCalculateTotals`, `isWithinOperatingHours`) accept explicit inputs (`user`, `foods`, `now: Date`) without hidden globals.
- **Observability:** Functions return deterministic values or throw explicit `Error`s; React components (`FoodCard`, `AuthModal`, `BunkApp`) expose accessible roles and labels for Testing Library queries.
- **Test Seams & Doubles:**
  - **Module Mocks (`vi.mock`):** Firebase Auth/RTDB in `tests/unit/auth/authService.test.ts` and `tests/unit/orders/orderService.test.ts`.
  - **Fake SDK:** `window.Razorpay` stubbed in `tests/unit/payments/razorpayService.test.ts`.
  - **Controlled Time:** `new Date(...)` passed to `isWithinOperatingHours` in `tests/unit/canteens/canteenService.test.ts`.
- **Remaining Testability Problems:** `BunkProvider` (`state.tsx`) and large views (`CanteenView`, `UniversityView`) have high cyclomatic/state complexity and direct Firebase imports.

---

## 15. Design Trade-offs and Limitations

| Design Choice | Benefit | Trade-off | Current Limitation | Possible Future Improvement |
| :--- | :--- | :--- | :--- | :--- |
| **Firebase RTDB** | Real-time sync, zero server ops | Denormalized JSON tree | Multi-path updates (e.g. category rename) are non-atomic | Use multi-path `update(ref(db), updates)` |
| **Centralized `BunkProvider`** | Easy shared state access | Broad context interface | Re-renders & >1,200-line file | Split into focused domain contexts |
| **`localStorage` Cart** | Survives refresh, isolated per UID | Browser-local only | No cross-device sync | Optional RTDB cart sync |
| **Client-Side Razorpay Test Mode** | Simple academic demo | No backend secret | Unverified callbacks (`isTestOrder: true`) | Restore server-side HMAC verification |

---

## 16. AI Usage and Rejected Suggestion

### 16.1 AI Tools Used
| AI Tool | Purpose | Example Task | Human Review / Decision |
| :--- | :--- | :--- | :--- |
| **ChatGPT** | Requirements breakdown & prompt structuring | Structuring feature & testing specifications | Team reviewed and scoped requirements |
| **Antigravity Coding Assistant** | Codebase refactoring, unit test authoring, documentation | Extracting `orderService.ts`, writing Vitest suites, drafting `DESIGN.md` | Team verified outputs via `npm test` and UI checks |

### 16.2 One Rejected AI Suggestion: Custom Vercel Backend for Razorpay
- **Original AI Suggestion:** Build three Vercel serverless API endpoints (`api/razorpay/create-order.ts`, `api/razorpay/verify-payment.ts`, `api/razorpay/webhook.ts`) in commit `33c6cb1` to handle Razorpay Order creation and HMAC signature verification.
- **Why Considered:** Authoritative server-side payment verification and secret protection.
- **Why Rejected:** The team rejected/reverted this approach in commit `8eef47f` (`feat: simplify Razorpay test checkout integration`) because the project's academic scope uses a Firebase-only serverless architecture without backend secret provisioning.
- **Alternative Selected:** Client-side Razorpay Test Mode in `src/features/payments/razorpayService.ts:39`, marking resulting orders as unverified test orders.
- **Trade-off:** Simplifies deployment and testing, but is **not suitable for production financial settlement** without restoring server-side verification.

---

## 17. Future Design Improvements

| Proposed Improvement | Current Problem | Relevant Principle | Priority |
| :--- | :--- | :--- | :--- |
| **Server-Side Payment Verification** | Client-side Razorpay callbacks are unverified | Security Boundary | High |
| **Firebase Emulator Rules Tests** | `database.rules.json` is not runtime-tested | Verification | High |
| **Split `BunkProvider`** | `state.tsx` is >1,200 lines | SRP / ISP | Medium |
| **Atomic Category Rename** | Multi-write updates can partially fail | Data Consistency | Medium |

---

## 18. Source Reference Index and Conclusion

| Reference ID | Concept / Decision | Exact `file:line` | Function / Component | Why It Matters |
| :--- | :--- | :--- | :--- | :--- |
| **R1** | Cash Payment Eligibility | `src/features/orders/services/orderService.ts:98` | `canUseCashPayment` | Enforces active Student Campus Membership |
| **R2** | Manual Closure Precedence | `src/features/canteens/services/canteenService.ts:342` | `getCanteenOrderingStatus` | Manual closure overrides Operating Hours |
| **R3** | Category Deletion Protection | `src/features/menu/services/categoryService.ts:87` | `deleteCanteenCategoryInDb` | Prevents deleting in-use Categories |
| **R4** | Order Total & 5% Tax | `src/features/orders/services/orderService.ts:177` | `validateCartAndCalculateTotals` | Authoritative Subtotal + rounded 5% tax |
| **R5** | Visitor 3-Hour History | `src/features/bunk/state.tsx` | `BunkProvider` | Filters Visitor orders to 3-hour window |
| **D1** | Order Service Extraction | `src/features/orders/services/orderService.ts:98,177` | `orderService.ts` | Commit `fee0b17` — SRP & unit testability |
| **D2** | Canteen-Specific Categories | `src/features/menu/services/categoryService.ts:87` | `categoryService.ts` | Commit `fc1ad0e` — Common Closure |
| **D3 / Boundary** | Razorpay Test Mode Boundary | `src/features/payments/razorpayService.ts:39` | `initiateRazorpayCheckout` | Commit `8eef47f` — isolates `window.Razorpay` |

### Conclusion
Bunk N Bite's design balances rapid multi-campus feature delivery with targeted separation of critical business rules (`orderService.ts`, `canteenService.ts`, `categoryService.ts`) and external SDK boundaries (`razorpayService.ts`). Using canonical terminology from [UBIQUITOUS_LANGUAGE.md](./UBIQUITOUS_LANGUAGE.md) ensures alignment across code, tests, and viva explanations, while honestly documenting remaining limitations such as `BunkProvider` size and client-side Test Mode payment verification.
