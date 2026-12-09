# BUNK N BITE

**Multi-Campus Dining & Canteen Management Platform**

> **Live Application:** [https://bunknbite.vercel.app](https://bunknbite.vercel.app)

![React](https://img.shields.io/badge/React-19.2.0-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8.1.5-646CFF?logo=vite&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-RTDB%20%26%20Auth-FFCA28?logo=firebase&logoColor=black)
![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS-4.2.1-06B6D4?logo=tailwindcss&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-5.1.2-6E9F18?logo=vitest&logoColor=white)

Bunk N Bite is a multi-campus food ordering and canteen operations platform built for **IT643 — Software Design and Testing** at **Dhirubhai Ambani University (DAU)**. It connects **Main Owner Admins**, **Campus Admins**, **Canteen Owners**, **Students**, and **Visitors** through role-scoped dashboards, real-time Firebase Realtime Database synchronization, digital Pickup Tokens, dietary/Jain preparation preferences, and Razorpay Test Mode checkout.

### Team Members
| Team Member | Roll Number |
|---|---|
| **Divyesh Dandwani** | `202512043` |
| **Vivek Dhanwani** | `202512045` |
| **Yash Gangwani** | `202512048` |

---

## Table of Contents

1. [Project Branding and Introduction](#bunk-n-bite)
2. [Table of Contents](#table-of-contents)
3. [Problem Statement](#3-problem-statement)
4. [Proposed Solution](#4-proposed-solution)
5. [Project Objectives](#5-project-objectives)
6. [User Roles and Permissions](#6-user-roles-and-permissions)
7. [Detailed Role-Wise Features](#7-detailed-role-wise-features)
8. [Complete Application Workflow](#8-complete-application-workflow)
9. [Technology Stack](#9-technology-stack)
10. [System Architecture](#10-system-architecture)
11. [Database Architecture and Multi-Campus Model](#11-database-architecture-and-multi-campus-model)
12. [Authentication and Access Control](#12-authentication-and-access-control)
13. [Order and Payment Lifecycle](#13-order-and-payment-lifecycle)
14. [Project Directory Structure](#14-project-directory-structure)
15. [Prerequisites and Local Setup](#15-prerequisites-and-local-setup)
16. [Environment Configuration](#16-environment-configuration)
17. [Testing and Quality Assurance](#17-testing-and-quality-assurance)
18. [Deployment](#18-deployment)
19. [Outside-User Feedback](#19-outside-user-feedback)
20. [Current Limitations](#20-current-limitations)
21. [Future Enhancements](#21-future-enhancements)
22. [Academic Context and Development Team](#22-academic-context-and-development-team)
23. [Documentation Index](#23-documentation-index)

---

## 3. Problem Statement

Campus dining across universities faces recurring operational bottlenecks during short academic breaks:

- **Students** experience crowded canteens, long physical queues, lack of real-time menu visibility, and uncertainty about whether vegetarian or Jain preparations are available.
- **Visitors** (guests on campus) have no structured way to discover open campus canteens or place quick orders without full student registration.
- **Canteen Owners** struggle with manual verbal/paper order tracking, communicating temporary closures or operating hours, and distinguishing special preparation requests (such as Jain vs. Regular) during peak hours.
- **Campus Administrators** lack centralized tools to onboard and approve campus canteens, manage student campus memberships, or temporarily restrict operations when needed.

---

## 4. Proposed Solution

Bunk N Bite addresses these challenges through a unified, multi-tenant web platform tailored to each stakeholder:

- **For Students:** Provides campus-scoped canteen discovery, real-time menu availability, Veg/Non-Veg and Jain preparation filters, `localStorage` cart persistence, Cash at Counter (for verified campus members) or Razorpay Test Mode checkout, and personal order tracking across authorized campuses.
- **For Visitors:** Assigns an isolated Firebase Anonymous Authentication UID, enabling guest browsing of active campuses, online-only checkout, and a 3-hour personal order history window without requiring full account registration.
- **For Canteen Owners:** Delivers a POS-style operations dashboard with dynamic canteen-specific categories, Veg/Non-Veg and Jain menu controls, CSV bulk menu upload, manual temporary closure with closure reasons, operating hours with weekly holidays, **JAIN / REGULAR** kitchen labels, and atomic Pickup Token order management.
- **For Campus Admins:** Centralizes canteen onboarding approvals/holds/rejections and student membership management (single add, bulk XLSX/CSV import, and email invitations) scoped to their own campus.
- **For Main Owner Admins:** Provides platform-wide governance to approve university onboarding requests, generate 6-character Campus Codes, and place campuses on hold, reject, or reactivate them.

---

## 5. Project Objectives

1. Simplify campus food ordering and reduce unnecessary physical queue waiting.
2. Support multiple independent university campuses within a single platform.
3. Enforce role-based access control across administrative, vendor, student, and visitor roles.
4. Provide canteen-level dynamic category and menu management (including Veg, Non-Veg, and Jain options).
5. Respect administrative hierarchy: Campus status > Canteen approval > Owner availability > Operating hours.
6. Support eligible payment methods (Cash at Counter for verified campus students; Online Payment for Students and Visitors).
7. Maintain testable, modular TypeScript service boundaries with automated unit and component tests.

---

## 6. User Roles and Permissions

| Capability | Main Owner Admin (`owner`) | Campus Admin (`university`) | Canteen Owner (`canteen`) | Student (`student`) | Visitor (`visitor`) |
|---|---|---|---|---|---|
| Campus approval / hold / reject | Yes (UI + DB) | No | No | No | No |
| Canteen approval / hold / reject | DB permitted | Yes (own campus UI + DB) | No | No | No |
| Student membership & invites | DB permitted | Yes (own campus UI + DB) | No | No | No |
| Dynamic category management | DB permitted | No | Yes (own canteen UI + DB) | No | No |
| Menu & dietary management | DB permitted | No | Yes (own canteen UI + DB) | No | No |
| Order placement | No | No | No | Yes | Yes |
| Order processing & status updates | DB permitted | View (own campus) | Yes (own canteen UI + DB) | No | No |
| Cash at Counter (COD) | No | No | Collects cash | Yes (verified campus) | No |
| Online Payment (Razorpay Test) | No | No | No | Yes | Yes |
| Order visibility and access scope | Platform-wide | Campus-wide | Canteen-wide | Own orders | Own orders (3-hour TTL) |

> **Security Note:** UI restrictions improve usability, while authoritative data access is enforced in [database.rules.json](database.rules.json).

---

## 7. Detailed Role-Wise Features

### 7.1 Main Owner Admin
- Reviews incoming university onboarding requests (`universityRequests`).
- Approves campuses and generates unique 6-character **Campus Codes** for canteen onboarding.
- Places campuses **On Hold**, **Rejects**, or **Reactivates** them (`universities/{id}/status`).
- Campus-level restrictions immediately disable ordering across all canteens in that campus without modifying individual canteen records.

### 7.2 Campus Admin
- Reviews canteen onboarding requests (`canteenRequests`) submitted with their Campus Code.
- Approves, puts **On Hold**, **Rejects**, or **Reactivates** canteens belonging to their campus.
- Onboards students individually, via **Bulk CSV/XLSX Import**, or via email invitations (`universityMemberships/{universityId}`).
- Activates, suspends, or removes student memberships; views campus-wide orders and restricted-campus banners.

### 7.3 Canteen Owner
- Manages **Canteen Availability** (Open / Temporarily Closed with optional closure reason) and **Operating Hours** (opening/closing times, weekly holidays, campus timezone).
- Manages **Dynamic Categories** (Add, Edit/Rename with menu item propagation, Delete with in-use protection) under `canteenCategories/{canteenId}`.
- Adds/edits **Menu Items** with required **Veg / Non-Veg** classification and **Jain option available** checkbox (Veg only), plus **Bulk CSV Menu Upload**.
- Processes incoming orders (`Placed` → `Preparing` → `Ready` → `Completed` / `Cancelled`), views **JAIN / REGULAR** preparation labels, and marks Cash at Counter payments as collected.

### 7.4 Student
- Registers/logs in via Email/Password, Google Sign-In, or Passwordless Email Link, and redeems Campus Codes or invitations.
- Switches between authorized campuses; automatically lands on the first active campus and first open canteen.
- Browses menus with search, dynamic category pills, **Veg / Non-Veg** toggle, and **Jain / Non-Jain** toggle; selects **Jain** or **Regular / Non-Jain** when adding Jain-capable items.
- Persists cart in `localStorage` (`bunk_n_bite_cart_user_{uid}`), checks out via **Cash at Counter** or **Razorpay (Test Mode)**, and tracks personal orders across campuses.

### 7.5 Visitor
- Automatically receives an isolated Firebase Anonymous Authentication UID (`isAnonymous: true`) without student privileges.
- Browses active visitor-accessible campuses and open canteens.
- Uses **Online Payment (Razorpay Test Mode)** only (Cash at Counter is disabled).
- Persists guest tray in `localStorage` (`bunk_n_bite_cart_visitor`) and views personal order history for **3 hours** (`VISITOR_ORDER_TTL_MS = 10,800,000 ms`).

---

## 8. Complete Application Workflow

```mermaid
flowchart TD
    A[Campus Submits Request] --> B{Main Owner Admin Reviews}
    B -->|Rejected| R1[Request Rejected]
    B -->|Approved| C[Campus Active + 6-Char Campus Code]
    C --> D[Canteen Registers with Campus Code]
    D --> E{Campus Admin Reviews}
    E -->|Rejected| R2[Canteen Rejected]
    E -->|Approved| F[Canteen Owner Configures Categories, Menu & Hours]
    C --> G[Students Join via Invite / Campus Code]
    F --> H[Student / Visitor Browses Open Canteen]
    G --> H
    H --> I[Selects Items + Jain/Regular Preference]
    I --> J[Cart Saved in localStorage]
    J --> K{Eligible Checkout}
    K -->|Verified Student COD| L[Create Order + Atomic Pickup Token]
    K -->|Online Razorpay Test| M[Razorpay Checkout Callback]
    M -->|Success| L
    M -->|Cancelled / Failed| J
    L --> N[Canteen Prepares Order]
    N --> O[Customer Collects via Pickup Token]
```

---

## 9. Technology Stack

| Layer | Technology | Purpose in Bunk N Bite |
|---|---|---|
| UI Framework | React 19.2.0 | Component-based role dashboards and modals |
| Language | TypeScript | Strict type safety across domain models and services |
| Routing & SSR | TanStack Router & Start | File-based routing and role-tab URL synchronization |
| Build Tool | Vite 8.1.5 | Fast development server and production bundling |
| Styling | Tailwind CSS 4.2.1 & Radix UI | Responsive utility styling and accessible primitives |
| Auth & Database | Firebase 13.0.0 (Auth + RTDB) | Multi-provider auth, anonymous visitor UID, real-time sync |
| Payments | Razorpay Standard Checkout SDK | Client-side Test Mode online payment checkout |
| Spreadsheets | `xlsx` 0.18.5 | Client-side XLSX/CSV parsing for bulk student imports |
| Testing | Vitest 5.1.2, React Testing Library, jsdom, V8 | Automated unit/component tests and coverage reporting |
| Hosting | Vercel | Production web hosting (`https://bunknbite.vercel.app`) |

---

## 10. System Architecture

```mermaid
flowchart LR
    Browser[Browser / React UI] --> Views[Role Views & Modals]
    Views --> State[BunkProvider / useBunk]
    State --> Services[Domain Services: Auth, Campus, Canteen, Menu, Order, Mail]
    State --> Storage[(Browser localStorage Cart)]
    Services --> FBAuth[Firebase Authentication]
    Services --> FBRDB[(Firebase Realtime Database)]
    State --> RZPService[razorpayService.ts]
    RZPService --> RZP[Razorpay Checkout SDK]
```

| Component | Responsibility |
|---|---|
| `src/features/bunk/routing.ts` | Maps role + tab state to clean URLs and parses incoming paths |
| `src/features/bunk/views/*` | Role-specific UI (`OwnerView`, `UniversityView`, `CanteenView`, `StudentView`, `VisitorView`) |
| `src/features/bunk/state.tsx` | Central `BunkProvider` managing auth state, RTDB listeners, `localStorage` cart, and checkout |
| `src/features/payments/razorpayService.ts` | Loads Razorpay Checkout SDK and opens Test Mode checkout |
| `src/features/*/services/*` | Domain-isolated Firebase RTDB, Auth, and email operations |
| `database.rules.json` | Server-side Firebase RTDB read/write authorization rules |

**Typical Action Flow:** `User interaction → React component → BunkProvider (useBunk) → Domain service (orderService / razorpayService) → Firebase RTDB / Razorpay SDK → Real-time listener updates application state`.

---

## 11. Database Architecture and Multi-Campus Model

Firebase Realtime Database is a JSON tree (not a relational SQL database); the diagram below shows logical entity relationships enforced by application services and `database.rules.json`.

```mermaid
erDiagram
    UNIVERSITY ||--o{ CANTEEN : hosts
    UNIVERSITY ||--o{ UNIVERSITY_MEMBERSHIP : enrolls
    CANTEEN ||--o{ CANTEEN_CATEGORY : defines
    CANTEEN ||--o{ FOOD_ITEM : serves
    CANTEEN ||--o{ ORDER : receives
    USER ||--o{ ORDER : places
```

| Database Path | Purpose | Related Domain Entity |
|---|---|---|
| `universities/{universityId}` | Canonical campus records and `status` | `University` |
| `universityRequests/{requestId}` | Pending/approved/rejected campus requests | `UniversityRequest` |
| `campusCodes/{code}` | Unique 6-character campus code index | Campus lookup |
| `canteens/{canteenId}` | Canonical canteen records, availability, hours | `Canteen` |
| `canteenRequests/{requestId}` | Canteen onboarding applications | `CanteenRequest` |
| `canteenCategories/{canteenId}/{categoryId}` | Canteen-specific dynamic categories | `CanteenCategory` |
| `foods/{foodId}` | Menu items with `foodType` and `jainAvailable` | `FoodItem` |
| `orders/{orderId}` | Orders scoped by `customerUid`, `canteenId`, `universityId` | `Order` |
| `canteenTokenCounters/{canteenId}/{dateKey}` | Atomic daily Pickup Token sequence | Pickup Token |
| `users/{uid}` | User profiles and `instituteMemberships` | `UserProfile` |
| `universityMemberships/{universityId}/{memberId}` | Campus-scoped student roster and invites | `UniversityStudentMember` |
| `mailQueue/{mailId}` | Queued welcome and invitation emails | `MailTask` |

---

## 12. Authentication and Access Control

### Authentication Methods
- **Email/Password, Google Sign-In, & Passwordless Email Link:** Supported in `AuthModal.tsx` and `authService.ts` for Students, Canteen Owners, Campus Admins, and Main Owner Admins, alongside password reset.
- **Firebase Anonymous Authentication:** Automatically signs in unauthenticated Visitors (`signInAnonymously`) so each Visitor receives a persistent, unique `auth.uid`.

### Role Resolution & Student Onboarding
- Profiles in `users/{uid}` and `preapprovedRoles/{encodedEmail}` determine the user's role (`owner`, `university`, `canteen`, `student`).
- Students onboard via **Invitation Acceptance** (`InvitationAcceptView.tsx`), **Bulk Import**, or **6-character Campus Code** redemption (`redeemStudentCampusCode`), followed by optional profile completion (`ProfileCompletionModal.tsx`).

### Multiple Campus Memberships & Visitor Identity
- Students can hold multiple entries under `users/{uid}/instituteMemberships/{universityId}`; `state.tsx` automatically selects the first `Active` authorized campus.
- Anonymously authenticated Visitors have a real Firebase UID (`isAnonymous: true`) for order ownership isolation, but `currentUser` remains `null` so they never receive Student privileges.

### Authorization
- Frontend UI guards and service-level checks work together with [database.rules.json](database.rules.json). Live Firebase Emulator rule execution has not yet been run in this environment.

---

## 13. Order and Payment Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Placed: Order Created + Token Assigned
    Placed --> Preparing: Canteen Starts Prep
    Preparing --> Ready: Ready for Pickup
    Ready --> Completed: Customer Picks Up
    Placed --> Cancelled: Cancelled
    Preparing --> Cancelled: Cancelled
```

- **Internal Order ID vs. Pickup Token:** `BNB-XXXXXX` is used internally for database keys and tracking; only the **Pickup Token** (`#001`) is displayed in user-facing interfaces.
- **Pricing:** `subtotal` + `5%` rounded `platformTax` = `total` (computed authoritatively from menu prices).
- **Cash at Counter (COD):** Available only to active Students with an active membership in the target campus.
- **Razorpay (Test Mode):** Uses client-side `VITE_RAZORPAY_KEY_ID` (`INR` converted to integer paise). Test orders are marked `isTestOrder: true` and `paymentVerificationStatus: "unverified_test"` because no backend signature-verification server is deployed.

---

## 14. Project Directory Structure

```text
├── database.rules.json          # Firebase RTDB security rules
├── package.json                 # Dependencies and npm scripts
├── vitest.config.ts             # Vitest + V8 coverage configuration
├── .env.example                 # Environment variable template
├── docs/testing/                # IT643 testing progress, methodology & coverage docs
├── src/
│   ├── features/
│   │   ├── auth/                # AuthModal, authService, auth types
│   │   ├── bunk/                # BunkApp, state.tsx, routing.ts, types.ts, components/, views/
│   │   ├── canteens/            # canteenService.ts
│   │   ├── mail/                # mailService.ts
│   │   ├── menu/                # categoryService.ts, menuService.ts, BulkMenuImportModal.tsx
│   │   ├── orders/              # orderService.ts
│   │   ├── payments/            # razorpayService.ts
│   │   ├── students/            # studentService.ts, xlsxHelper.ts, modals/, views/
│   │   └── universities/        # universityService.ts
│   └── lib/firebase/            # Firebase app, auth, database, seed
└── tests/                       # Vitest unit, component, and security rule tests
```

---

## 15. Prerequisites and Local Setup

### Prerequisites
- **Node.js** (v20+ recommended) and **npm**
- A Firebase project (Authentication + Realtime Database) for local `.env` configuration

### Installation and Execution (5 Commands)
```bash
git clone https://github.com/yashsai786/Bunk-N-Bite.git
cd Bunk-N-Bite
npm install
cp .env.example .env
npm run dev
```
Fill in your Firebase and `VITE_RAZORPAY_KEY_ID` values in `.env`, then open `http://localhost:3000`.

---

## 16. Environment Configuration

| Environment Variable | Purpose | Required / Optional |
|---|---|---|
| `VITE_FIREBASE_API_KEY` | Firebase Web API key (client-exposed) | Required |
| `VITE_FIREBASE_AUTH_DOMAIN` | Firebase Auth domain | Required |
| `VITE_FIREBASE_DATABASE_URL` | Firebase Realtime Database URL | Required |
| `VITE_FIREBASE_PROJECT_ID` | Firebase project ID | Required |
| `VITE_FIREBASE_STORAGE_BUCKET` | Firebase storage bucket | Optional |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Firebase messaging sender ID | Optional |
| `VITE_FIREBASE_APP_ID` | Firebase app ID | Required |
| `VITE_RAZORPAY_KEY_ID` | Public Razorpay Test Mode Key ID (`rzp_test_...`) | Required for Online Payment |
| `SMTP_USER` / `SMTP_PASS` | Server-side email dispatch credentials (never expose in `VITE_*`) | Optional |

---

## 17. Testing and Quality Assurance

- **Tools:** Vitest `v5.1.2`, React Testing Library, `jsdom`, and V8 coverage.
- **Methodology (IT643):** Arrange–Act–Assert (AAA), specification-based testing, boundary value analysis (operating hours, 3-hour Visitor TTL), equivalence partitioning, and controlled test doubles (stubs, fakes, mocks).
- **Latest Verified Results (`npm run test:coverage`):**
  - **15 test files passed (15)**, **62 tests passed (62)**, **0 failed**.
  - **Coverage (`src/features/**/*.{ts,tsx}`):** Statements `21.28%` | Branches `15.44%` | Functions `18.88%` | Lines `21.45%`.
  - **Production Build (`npm run build`):** Passed (exit code `0`).

```bash
npm test              # Run all unit & component tests
npm run test:watch    # Run Vitest in watch mode
npm run test:coverage # Run tests with V8 coverage report
npm run build         # Build client, SSR, and Nitro production bundles
```

> **Limitation:** Live Firebase Emulator security-rule execution is currently `Blocked — Documented` (emulator not started); [tests/security/database.rules.test.ts](tests/security/database.rules.test.ts) verifies rule structure against [database.rules.json](database.rules.json). See [docs/testing/README.md](docs/testing/README.md) for full testing documentation.

---

## 18. Deployment

- **Hosting:** Vercel (`https://bunknbite.vercel.app`) with automatic deployments from the `main` branch.
- **External Dependencies:** Firebase Authentication, Firebase Realtime Database (`database.rules.json` deployed via `firebase deploy --only database`), and Razorpay Test Mode Checkout.
- **Environment:** All `VITE_FIREBASE_*` and `VITE_RAZORPAY_KEY_ID` variables must be configured in Vercel Project Settings.

---

## 19. Outside-User Feedback

To evaluate Bunk N Bite beyond the development team, a structured user experience and feedback survey was conducted using Google Forms.

### Preliminary Feedback Collection

| Metric | Result |
|---|---:|
| Total survey responses | 4 |
| Respondents outside the development team | 3 |
| Development team respondents | 1 |
| External respondent percentage | 75% |
| Participating institution | Dhirubhai Ambani University (DAU) |

Feedback collection is ongoing. External responses will be analyzed separately from development team responses to assess usability, functionality, and the overall user experience.

Survey results will be summarized without publicly disclosing respondents' personal information.

---

## 20. Current Limitations

- **Razorpay Test Mode Only:** Client-side Razorpay Checkout returns `razorpay_payment_id` without a backend signature-verification server; `isTestOrder` orders are recorded with `paymentVerificationStatus: "unverified_test"`.
- **Firebase Emulator Rules Testing:** Live emulator execution of `database.rules.json` is not yet automated in CI.
- **Browser-Local Cart:** Carts are stored per-user in `localStorage` and do not sync across devices.
- **Visitor Order Expiration:** Expired Visitor orders (>3 hours) are filtered on Firebase `onValue` snapshots and in `database.rules.json`, rather than via a background timer on already-mounted lists.

---

## 21. Future Enhancements

- Server-side Razorpay Order creation, HMAC signature verification, and webhook reconciliation.
- Automated Firebase Emulator Suite CI integration for `database.rules.json`.
- Expanded component and integration test coverage across `OwnerView`, `UniversityView`, `CanteenView`, and `VisitorView`.
- Real-time push notifications for order status transitions (`Preparing` → `Ready`).

---

## 22. Academic Context and Development Team

- **Institution:** Dhirubhai Ambani University (DAU)
- **Course:** IT643 — Software Design and Testing
- **Project:** Bunk N Bite — Multi-Campus Dining & Canteen Management Platform

---

## 23. Documentation Index

| Document | Purpose | Status |
|---|---|---|
| [README.md](README.md) | Project overview, architecture, and local setup | Complete |
| [UBIQUITOUS_LANGUAGE.md](UBIQUITOUS_LANGUAGE.md) | Canonical domain vocabulary and entity definitions | Complete |
| [docs/testing/README.md](docs/testing/README.md) | IT643 testing methodology, coverage, and execution reports | Complete |
| `DESIGN.md` | Product rules, design decisions, and SOLID/architectural boundaries | Planned |
| `TESTING.md` | Rule-to-test traceability matrix | Planned |
