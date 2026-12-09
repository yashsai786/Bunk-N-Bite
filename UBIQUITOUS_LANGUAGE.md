# Ubiquitous Language: BUNK N BITE

**Project:** BUNK N BITE — Multi-Campus Dining & Canteen Management Platform  
**Institution:** Dhirubhai Ambani University (DAU) | **Course:** IT643 — Software Design and Testing

---

## 1. Project Introduction and Purpose

| Team Member | Student ID |
| :--- | :---: |
| **Yash Gangwani** | `202512048` |
| **Divyesh Dandwani** | `202512043` |
| **Vivek Dhanwani** | `202512045` |

Bunk N Bite is a multi-campus food ordering and canteen operations platform built for **IT643 — Software Design and Testing** at **Dhirubhai Ambani University (DAU)**. It models a real-world university dining ecosystem connecting **Main Owner Admins**, **Campus Admins**, **Canteen Owners**, **Students**, and **Visitors**.

### Why Shared Terminology Matters
In a multi-role application, inconsistent vocabulary causes misunderstandings between stakeholders, UI labels, TypeScript interfaces, database paths, and automated tests. For example, the UI refers to **Campus**, whereas legacy TypeScript interfaces use `University`, and **Order ID** (`BNB-XXXXXX`) is internal-only while **Pickup Token** (`#001`) is customer-facing.

### Document Scope
This document establishes the **canonical business vocabulary** for Bunk N Bite. All subsequent academic deliverables—specifically `DESIGN.md` and `TESTING.md`—must use these exact canonical terms. Technical framework names (React, Vite, Firebase, `useState`) are referenced only in code-mapping columns, never as domain vocabulary.

---

## 2. Table of Contents

1. [Project Introduction and Purpose](#1-project-introduction-and-purpose)
2. [Table of Contents](#2-table-of-contents)
3. [Domain Overview](#3-domain-overview)
4. [Comprehensive Domain Glossary](#4-comprehensive-domain-glossary)
   - [A. Actors and Identity](#a-actors-and-identity)
   - [B. Campus and Membership](#b-campus-and-membership)
   - [C. Canteen Operations](#c-canteen-operations)
   - [D. Menu and Dietary Concepts](#d-menu-and-dietary-concepts)
   - [E. Cart and Pricing](#e-cart-and-pricing)
   - [F. Orders and Fulfilment](#f-orders-and-fulfilment)
   - [G. Payment Concepts](#g-payment-concepts)
   - [H. Onboarding and Bulk Operations](#h-onboarding-and-bulk-operations)
5. [Actors and Responsibilities](#5-actors-and-responsibilities)
6. [Core Domain Entities](#6-core-domain-entities)
7. [Entity Relationships and ER Diagram](#7-entity-relationships-and-er-diagram)
8. [Detailed Domain Workflows](#8-detailed-domain-workflows)
9. [Business Rules and Constraints](#9-business-rules-and-constraints)
10. [Domain States and Transitions](#10-domain-states-and-transitions)
11. [Domain Events](#11-domain-events)
12. [Comprehensive Flagged Terminology Ambiguities](#12-comprehensive-flagged-terminology-ambiguities)
13. [Naming Conventions](#13-naming-conventions)
14. [Comprehensive Domain-to-Code Mapping](#14-comprehensive-domain-to-code-mapping)
15. [Implementation Gaps and Domain Limitations](#15-implementation-gaps-and-domain-limitations)
16. [Cross-Document References and Conclusion](#16-cross-document-references-and-conclusion)

---

## 3. Domain Overview

Bunk N Bite is organized around six interacting conceptual business areas (implemented as feature modules under `src/features/` rather than isolated microservices):

### 3.1 Campus Administration
A **Campus** (`University`) is an approved educational institution participating in Bunk N Bite. Campuses submit **Campus Registration Requests**, which the **Main Owner Admin** approves, rejects, places **On Hold**, or reactivates. Approved Campuses receive a unique 6-character **Campus Code** (`campusCodes/{code}`).

### 3.2 Canteen Administration
A **Canteen** is a food outlet operating within a Campus. Vendors submit **Canteen Registration Requests** using a valid **Campus Code**. The **Campus Admin** reviews, approves, holds, rejects, or reactivates Canteens. **Canteen Owners** manage daily **Operating Hours**, **Weekly Holidays**, and **Manual Closure**.

### 3.3 Student Membership and Identity
**Students** authenticate via Email/Password, Google Sign-In, or Passwordless Email Link and hold one or more **Campus Memberships** (`InstituteMembership`). **Visitors** are unregistered guests automatically assigned an anonymous Firebase UID without Student privileges.

### 3.4 Menu and Dietary Management
**Canteen Owners** define canteen-specific **Categories** (`CanteenCategory`) and **Menu Items** (`FoodItem`). Each Menu Item has a **Food Type** (`veg` or `nonVeg`), **Menu Item Availability**, and **Jain Availability** (`jainAvailable`, valid only for Vegetarian items).

### 3.5 Ordering and Fulfilment
Customers add Menu Items (with **Preparation Preference**: `jain` or `regular`) to a browser-local **Cart**. Checkout validates item availability and **Ordering Eligibility**, computes **Subtotal**, **Platform Tax** (5% rounded), and **Order Total**, creates an **Order** with an atomic **Pickup Token**, and tracks **Order Status** through fulfilment.

### 3.6 Payments
Verified Students with an active Campus Membership may use **Cash Payment** (`"CASH"`) or **Online Payment** (Razorpay Test Mode). Visitors are restricted to **Online Payment** only. Client-side Razorpay callbacks record **Test Orders** (`isTestOrder: true`) without server-side signature verification.

---

## 4. Comprehensive Domain Glossary

### A. Actors and Identity

| Term | Definition | Aliases to avoid | Named in code at |
|---|---|---|---|
| **Main Owner Admin** | Platform-level administrator who approves, holds, rejects, and reactivates Campuses. | Super Admin, Root Owner, Platform Owner | `src/features/bunk/types.ts:5` (`"owner"`), `src/features/bunk/views/OwnerView.tsx:45` |
| **Campus Admin** | Institution-level administrator who manages Canteen approvals and Student Memberships for their assigned Campus. | University Admin, College Admin | `src/features/bunk/types.ts:5` (`"university"`), `src/features/bunk/views/UniversityView.tsx:119` |
| **Canteen Owner** | Vendor who manages a Canteen's Categories, Menu Items, Operating Hours, Manual Closure, and Incoming Orders. | Canteen Manager, Vendor | `src/features/bunk/types.ts:5` (`"canteen"`), `src/features/bunk/views/CanteenView.tsx:72` |
| **Student** | Authenticated user with one or more Campus Memberships who can order via Cash Payment or Online Payment. | Member, Enrolled User | `src/features/bunk/types.ts:5` (`"student"`), `src/features/bunk/views/StudentView.tsx:56` |
| **Visitor** | Unregistered guest assigned an anonymous Firebase UID who can browse active Campuses and order via Online Payment only. | Guest, Anonymous User | `src/features/bunk/types.ts:5` (`"visitor"`), `src/features/bunk/views/VisitorView.tsx:41` |
| **Customer** | Umbrella term for any actor placing an Order (either a **Student** or a **Visitor**). | Buyer, Consumer | `src/features/bunk/types.ts:136` (`customer`) |
| **User Profile** | Persistent account record storing UID, email, display name, **User Role**, and **Campus Memberships**. | Account, Profile | `src/features/auth/types.ts:36` (`UserProfile`) |
| **User Role** | Authorization classification (`owner`, `university`, `canteen`, `student`, `visitor`). | Role, Permission Level | `src/features/bunk/types.ts:5` (`Role`) |
| **Student Identifier** | Institutional roll number or student ID optionally associated with a Student's profile. | Roll No, ID | `src/features/bunk/types.ts:166` (`rollNumber`) |

### B. Campus and Membership

| Term | Definition | Aliases to avoid | Named in code at |
|---|---|---|---|
| **Campus** | A registered university/institution participating in Bunk N Bite. | University, College, Institute | `src/features/bunk/types.ts:29` (`University`) |
| **Campus Code** | Unique 6-character alphanumeric code used by Canteens and Students to associate with a Campus. | Univ Code, Join Code | `src/features/bunk/types.ts:33` (`campusCode`) |
| **Campus Registration Request** | Application submitted by an institution seeking onboarding to Bunk N Bite. | University Request | `src/features/bunk/types.ts:42` (`UniversityRequest`) |
| **Campus Administrative Status** | Platform-level status of a Campus (`Active`, `On Hold`, `Rejected`, `Pending`, `Review`, `Inactive`). | Campus State | `src/features/bunk/types.ts:34` (`University.status`) |
| **Campus Membership** | Association between a Student and a Campus (`active` or `suspended`). | Enrollment, Student Record | `src/features/bunk/types.ts:174` (`InstituteMembership`) |
| **Membership Status** | State of a Student's Campus Membership (`active` or `suspended`). | Enrollment Status | `src/features/bunk/types.ts:177` (`status`) |
| **Student Invitation** | Email-based onboarding record inviting a Student to join a specific Campus. | Invite, Onboarding Link | `src/features/bunk/types.ts:186` (`StudentInvitation`) |
| **Invitation Status** | Lifecycle state of a Student Invitation (`pending`, `accepted`, `expired`). | Invite State | `src/features/bunk/types.ts:193` (`status`) |
| **Invitation Redemption** | Process by which an invited Student validates and activates their Campus Membership. | Invite Claim | `src/features/students/services/studentService.ts` (`redeemInvitationById`) |
| **Profile Completion** | Onboarding step where a newly invited Student sets their display name and optional password. | Account Setup | `src/features/students/components/ProfileCompletionModal.tsx` |

### C. Canteen Operations

| Term | Definition | Aliases to avoid | Named in code at |
|---|---|---|---|
| **Canteen** | A food outlet operating within a Campus. | Outlet, Counter, Stall | `src/features/bunk/types.ts:57` (`Canteen`) |
| **Canteen Registration Request** | Application submitted by a vendor using a Campus Code to open a Canteen. | Canteen Application | `src/features/bunk/types.ts:76` (`CanteenRequest`) |
| **Canteen Administrative Status** | Campus Admin's approval/restriction status for a Canteen (`Active`, `On Hold`, `Rejected`, `Suspended`). | Canteen Approval | `src/features/bunk/types.ts:66` (`operationalStatus`) |
| **Operational Availability** | Real-time open/closed state determined by Manual Closure, Operating Hours, and Weekly Holidays. | Live Status | `src/features/canteens/services/canteenService.ts:300` |
| **Manual Closure** | Owner-controlled temporary pause of ordering (`isTemporarilyClosed`) overriding Operating Hours. | Owner Hold, Temp Close | `src/features/bunk/types.ts:71` (`isTemporarilyClosed`) |
| **Closure Reason** | Optional explanation provided by the Canteen Owner during Manual Closure, shown to Customers. | Hold Reason | `src/features/bunk/types.ts:72` (`closureReason`) |
| **Operating Hours** | Scheduled daily open/close times, timezone, and Weekly Holidays for a Canteen. | Timings, Schedule | `src/features/bunk/types.ts:21` (`OperatingSchedule`) |
| **Weekly Holiday** | Configured day(s) of the week (`Mon`–`Sun`) when a Canteen is non-operational. | Off Day, Closed Day | `src/features/bunk/types.ts:24` (`weeklyHolidays`) |
| **Ordering Eligibility** | Combined check of Campus status, Canteen approval, Manual Closure, and Operating Hours. | Canteen Openness | `src/features/canteens/services/canteenService.ts:300` (`getCanteenOrderingStatus`) |

### D. Menu and Dietary Concepts

| Term | Definition | Aliases to avoid | Named in code at |
|---|---|---|---|
| **Category** | Canteen-specific food classification stored under `canteenCategories/{canteenId}`. | Food Group, Tag | `src/features/bunk/types.ts:91` (`CanteenCategory`) |
| **Menu Item** | A food or beverage item offered by a Canteen. | Food, Food Item, Dish | `src/features/bunk/types.ts:101` (`FoodItem`) |
| **Menu Item Availability** | Boolean flag indicating whether a specific Menu Item is currently in stock (`available`). | In Stock | `src/features/bunk/types.ts:109` (`available`) |
| **Food Type** | Dietary classification of a Menu Item: `veg` (Vegetarian) or `nonVeg` (Non-Vegetarian). | Diet Type | `src/features/bunk/types.ts:98` (`FoodType`) |
| **Vegetarian** | Plant-based/dairy Menu Item (`foodType: "veg"`). | Veg | `src/features/bunk/types.ts:98` (`"veg"`) |
| **Non-Vegetarian** | Menu Item containing meat/egg (`foodType: "nonVeg"`); cannot have Jain Availability. | Non-Veg | `src/features/bunk/types.ts:98` (`"nonVeg"`) |
| **Jain Availability** | Boolean capability indicating whether a Vegetarian Menu Item can be prepared in Jain style. | Jain Option | `src/features/bunk/types.ts:114` (`jainAvailable`) |
| **Preparation Preference** | Customer's selected preparation variant (`jain` or `regular`) for a Menu Item. | Prep Style, Variant | `src/features/bunk/types.ts:99` (`PreparationPreference`) |
| **Jain Preparation** | Preparation variant excluding root vegetables (`preparationPreference: "jain"`). | Jain | `src/features/bunk/types.ts:99` (`"jain"`) |
| **Regular Preparation** | Standard preparation variant (`preparationPreference: "regular"`). | Non-Jain, Normal | `src/features/bunk/types.ts:99` (`"regular"`) |

### E. Cart and Pricing

| Term | Definition | Aliases to avoid | Named in code at |
|---|---|---|---|
| **Cart** | Customer's pre-checkout item selection persisted per user in browser `localStorage`. | Tray, Guest Tray, Basket | `src/features/bunk/state.tsx:160` (`StoredCart`) |
| **Cart Item** | A Menu Item and its selected quantity in the Cart. | Tray Item | `src/features/bunk/types.ts:117` (`CartItem`) |
| **Quantity** | Positive integer count of a Menu Item in a Cart or Order. | Qty, Count | `src/features/bunk/types.ts:119,125` (`quantity`) |
| **Subtotal** | Sum of `price * quantity` across all Cart Items before Platform Tax. | Base Amount | `src/features/bunk/types.ts:146` (`subtotal`) |
| **Platform Tax** | 5% rounded service fee (`Math.round(subtotal * 0.05)`) added to Subtotal. | Service Charge, GST | `src/features/bunk/types.ts:147` (`platformTax`) |
| **Order Total** | Final payable INR amount (`subtotal + platformTax`). | Grand Total, Total | `src/features/bunk/types.ts:148` (`total`) |
| **Checkout** | Process of validating the Cart, selecting a Payment Method, and creating an Order. | Payment Step | `src/features/bunk/state.tsx` (`processPaymentAndOrder`) |

### F. Orders and Fulfilment

| Term | Definition | Aliases to avoid | Named in code at |
|---|---|---|---|
| **Order** | A confirmed food order placed by a Student or Visitor for a single Canteen. | Ticket, Booking | `src/features/bunk/types.ts:133` (`Order`) |
| **Order Item** | Immutable snapshot of a Menu Item's name, price, quantity, and Preparation Preference at order time. | Line Item | `src/features/bunk/types.ts:122` (`OrderItem`) |
| **Order ID** | Internal unique identifier (`BNB-XXXXXX`) used for database keys and tracking; hidden from UI cards. | Internal ID | `src/features/bunk/types.ts:134` (`Order.id`) |
| **Pickup Token** | Canteen-scoped daily sequential number (`#001`, `#002`) displayed as the sole user-facing order identifier. | Token Number, Ticket No | `src/features/bunk/types.ts:135` (`tokenNumber`) |
| **Pickup Token Counter** | Atomic per-canteen, per-day counter under `canteenTokenCounters/{canteenId}/{dateKey}`. | Token Sequence | `src/features/orders/services/orderService.ts` (`generateAtomicPickupToken`) |
| **Order Status** | Fulfilment lifecycle state (`Placed`, `Preparing`, `Ready`, `Completed`, `Cancelled`). | Ticket Status | `src/features/bunk/types.ts:7` (`OrderStatus`) |
| **Order History** | List of Orders accessible to a Customer or Administrator according to their role scope. | Past Orders | `src/features/orders/services/orderService.ts` (`subscribeToOrders`) |
| **Order Ownership** | Association of an Order with its creator's authenticated Firebase UID (`customerUid`). | Order Owner | `src/features/bunk/types.ts:137` (`customerUid`) |
| **Order Cancellation** | Transitioning an Order from `Placed` or `Preparing` to `Cancelled`. | Void Order | `src/features/orders/services/orderService.ts` (`cancelOrderInDb`) |
| **Order Completion** | Transitioning a `Ready` Order to `Completed` upon customer pickup. | Fulfilment | `src/features/orders/services/orderService.ts` (`advanceOrderStatusInDb`) |
| **Visitor Order Visibility Window** | 3-hour (`10,800,000 ms`) period during which a Visitor can view their own Orders. | Visitor TTL | `src/features/orders/services/orderService.ts:115` (`VISITOR_ORDER_TTL_MS`) |

### G. Payment Concepts

| Term | Definition | Aliases to avoid | Named in code at |
|---|---|---|---|
| **Payment Method** | Selected payment channel: `"CASH"`, `"UPI"`, `"Cards"`, or `"Net Banking"`. | Payment Mode | `src/features/bunk/types.ts:131` (`PaymentMethod`) |
| **Payment Status** | Settlement state (`Paid`, `Pending`, `Failed`) kept separate from Order Status. | Settlement Status | `src/features/bunk/types.ts:150` (`paymentStatus`) |
| **Cash Payment** | Pay-at-counter method (`"CASH"`) restricted to active Students with an active Campus Membership. | COD, Cash on Delivery | `src/features/bunk/types.ts:131` (`"CASH"`) |
| **Cash Collection** | Action by Canteen Owner marking a `"CASH"` Order's Payment Status as `"Paid"`. | Collect Cash | `src/features/orders/services/orderService.ts` (`markCashPaymentCollectedInDb`) |
| **Online Payment** | Electronic payment via Razorpay Checkout (`"UPI"`, `"Cards"`, `"Net Banking"`). | Digital Payment | `src/features/payments/razorpayService.ts:26` |
| **Payment Reference** | Razorpay payment identifier (`razorpayPaymentId`) stored on Online Orders. | Transaction ID | `src/features/bunk/types.ts:138` (`razorpayPaymentId`) |
| **Test Payment** | Client-side Razorpay Test Mode checkout without server-side signature verification. | Mock Payment | `src/features/payments/razorpayService.ts:1` |
| **Test Order** | Order created from an unverified Razorpay Test Mode callback (`isTestOrder: true`). | Mock Order | `src/features/bunk/types.ts:139` (`isTestOrder`) |

### H. Onboarding and Bulk Operations

| Term | Definition | Aliases to avoid | Named in code at |
|---|---|---|---|
| **Student Onboarding** | Process of enrolling a Student into a Campus via invite, bulk import, or Campus Code. | Student Signup | `src/features/students/services/studentService.ts` |
| **Bulk Student Import** | Campus Admin workflow parsing XLSX/CSV spreadsheets to onboard multiple Students. | Mass Import | `src/features/students/utils/xlsxHelper.ts` |
| **Bulk Menu Import** | Canteen Owner workflow parsing CSV files to add multiple Menu Items at once. | CSV Menu Upload | `src/features/menu/components/BulkMenuImportModal.tsx` |
| **Import Validation** | Row-by-row checks for required fields, valid emails/prices, categories, and duplicates. | CSV Check | `src/features/students/utils/xlsxHelper.ts` (`validateStudentRows`) |
| **Membership Activation** | Setting a Student's Campus Membership status to `"active"`. | Enable Student | `src/features/students/services/studentService.ts` (`setStudentMembershipStatus`) |

---

## 5. Actors and Responsibilities

| Actor | Responsibilities | Domain scope | Important restrictions |
|---|---|---|---|
| **Main Owner Admin** | Approve/reject/hold/reactivate Campuses; generate Campus Codes | Platform-wide (`OwnerView`) | Does not manage canteen menus or student rosters in UI |
| **Campus Admin** | Approve/hold/reject/reactivate Canteens; onboard & manage Students | Assigned Campus (`UniversityView`) | Cannot override Campus Administrative Status |
| **Canteen Owner** | Manage Categories, Menu Items, Manual Closure, Operating Hours, Orders | Assigned Canteen (`CanteenView`) | Cannot override Campus or Canteen Administrative Status |
| **Student** | Browse authorized Campuses, place Cash/Online Orders, track history | Authorized Campuses (`StudentView`) | Cannot view other Students' Orders or unauthorized Campuses |
| **Visitor** | Browse active Campuses, place Online Orders, track 3-hour history | Active Campuses (`VisitorView`) | Anonymous UID only; no Cash Payment; 3-hour order visibility |

### 5.1 Main Owner Admin (`"owner"`)
Governs platform-level institutional onboarding in `OwnerView.tsx`. Approves/rejects `UniversityRequest` records, generates unique 6-character Campus Codes, and places Campuses `On Hold`, `Rejected`, or `Active`. While `database.rules.json` grants `owner` broad DB write access, the `OwnerView` UI is scoped strictly to Campus governance.

### 5.2 Campus Admin (`"university"`)
Manages operations for their assigned Campus in `UniversityView.tsx`. Reviews `CanteenRequest` applications, approves/holds/rejects/reactivates Canteens, and manages Student Memberships (single add, bulk XLSX/CSV import, and email invitations). Displays a prominent restriction banner if the Campus is placed `On Hold` or `Rejected` by Main Owner Admin.

### 5.3 Canteen Owner (`"canteen"`)
Operates a single assigned Canteen in `CanteenView.tsx`. Manages dynamic Categories (`canteenCategories/{canteenId}`), Menu Items (`foods/{id}` with `foodType` and `jainAvailable`), Manual Closure with Closure Reason, Operating Hours with Weekly Holidays, incoming Order status transitions, and Cash Collection.

### 5.4 Student (`"student"`)
Authenticated via Email/Password, Google, or Passwordless link (`StudentView.tsx`). Can hold multiple Campus Memberships, automatically lands on the first `Active` Campus and first open Canteen, orders using **Cash Payment** (if active member of target Campus) or **Online Payment**, and views personal Order History across campuses.

### 5.5 Visitor (`"visitor"`)
Unregistered guest automatically signed in via Firebase Anonymous Authentication (`VisitorView.tsx`). Can browse `Active` Campuses and open Canteens, order via **Online Payment** only (no Cash Payment), and view personal Orders for **3 hours** (`VISITOR_ORDER_TTL_MS`).

---

## 6. Core Domain Entities

| Entity | Business identity | Important attributes | Relationships | Source reference |
|---|---|---|---|---|
| **Campus** (`University`) | `id` | `name`, `campusCode`, `status` | Hosts Canteens & Memberships | `src/features/bunk/types.ts:29` |
| **Campus Registration Request** | `id` | `university`, `requestedBy`, `email`, `status` | Reviewed by Main Owner Admin | `src/features/bunk/types.ts:42` |
| **Canteen** | `id` | `universityId`, `operationalStatus`, `isTemporarilyClosed`, `operatingSchedule` | Belongs to Campus; owns Categories & Menu Items | `src/features/bunk/types.ts:57` |
| **Canteen Registration Request** | `id` | `canteenName`, `campusCode`, `universityId`, `status`, `canteenId` | Reviewed by Campus Admin | `src/features/bunk/types.ts:76` |
| **User Profile** | `uid` | `email`, `role`, `instituteMemberships` | Represents authenticated user | `src/features/auth/types.ts:36` |
| **Campus Membership** | `universityId` | `universityName`, `status`, `addedAt` | Links Student to Campus | `src/features/bunk/types.ts:174` |
| **Student Invitation** | `id` | `email`, `universityId`, `status`, `token` | Onboards new Student | `src/features/bunk/types.ts:186` |
| **Category** (`CanteenCategory`) | `id` | `canteenId`, `name`, `createdAt` | Belongs to Canteen | `src/features/bunk/types.ts:91` |
| **Menu Item** (`FoodItem`) | `id` (numeric) | `canteenId`, `category`, `price`, `foodType`, `jainAvailable`, `available` | Belongs to Canteen | `src/features/bunk/types.ts:101` |
| **Cart** (`StoredCart`) | `localStorage` key | `items`, `canteenId`, `universityId` | Ephemeral client-side state | `src/features/bunk/state.tsx:160` |
| **Order** | `id` (`BNB-XXXXXX`) | `tokenNumber`, `customerUid`, `canteenId`, `status`, `paymentStatus`, `total` | Belongs to Customer & Canteen | `src/features/bunk/types.ts:133` |
| **Order Item** (`OrderItem`) | Embedded snapshot | `foodId`, `name`, `quantity`, `price`, `foodType`, `preparationPreference` | Immutable snapshot inside Order | `src/features/bunk/types.ts:122` |

---

## 7. Entity Relationships and ER Diagram

Firebase Realtime Database is a JSON document tree and does not enforce SQL foreign keys; relationships are maintained by application services and `database.rules.json`.

```mermaid
erDiagram
    CAMPUS ||--o{ CANTEEN : hosts
    CAMPUS ||--o{ CAMPUS_MEMBERSHIP : enrolls
    CAMPUS ||--o{ STUDENT_INVITATION : issues
    STUDENT ||--o{ CAMPUS_MEMBERSHIP : holds
    CANTEEN ||--o{ CATEGORY : defines
    CANTEEN ||--o{ MENU_ITEM : offers
    CATEGORY ||--o{ MENU_ITEM : classifies
    CANTEEN ||--o{ PICKUP_TOKEN_COUNTER : maintains
    CANTEEN ||--o{ ORDER : receives
    CUSTOMER ||--o{ ORDER : owns
    ORDER ||--|{ ORDER_ITEM : contains
```

| Relationship | Cardinality | Meaning | Implementation reference |
|---|---|---|---|
| Campus → Canteen | `1 : 0..N` | A Campus hosts zero or more Canteens | `canteens/{id}/universityId` |
| Student ↔ Campus | `M : N` | A Student can hold multiple Campus Memberships | `users/{uid}/instituteMemberships/{univId}` |
| Canteen → Category | `1 : 0..N` | Each Canteen defines its own independent Categories | `canteenCategories/{canteenId}/{id}` |
| Canteen → Menu Item | `1 : 0..N` | Each Menu Item belongs to exactly one Canteen | `foods/{id}/canteenId` |
| Order → Order Item | `1 : 1..N` | Order Items are immutable snapshots embedded in Order | `orders/{id}/items` |
| Canteen → Pickup Token Counter | `1 : 0..N` | Daily atomic counter per Canteen per date | `canteenTokenCounters/{canteenId}/{dateKey}` |

---

## 8. Detailed Domain Workflows

### 8.1 Campus Registration and Approval
1. **Actors:** Applicant, Main Owner Admin.
2. **Flow:** Applicant submits `UniversityRequest` → Main Owner Admin reviews in `OwnerView` → Approving reserves a unique 6-char Campus Code (`reserveUniqueCampusCode`) and creates `universities/{id}` with `status: "Active"`. Rejecting marks the request `"Rejected"`.

### 8.2 Canteen Registration and Approval
1. **Actors:** Vendor, Campus Admin.
2. **Flow:** Vendor submits `CanteenRequest` with a 6-char Campus Code → `submitCanteenRequestWithCampusCode` resolves Campus, creates/signs in `canteen` user, and writes `canteenRequests/{id}` → Campus Admin approves in `UniversityView`, creating/updating canonical `canteens/{canteenId}` (`approveCanteenRequestInDb`).

### 8.3 Student Onboarding & Bulk Student Import
1. **Actors:** Campus Admin, Student.
2. **Flow:** Campus Admin adds a single student, uploads XLSX/CSV (`parseStudentXlsx`, `validateStudentRows`), or sends a `StudentInvitation`. Existing users receive an active `InstituteMembership` immediately; new users redeem the invitation (`InvitationAcceptView`) or redeem a Campus Code (`redeemStudentCampusCode`).

### 8.4 Category and Menu Management
1. **Actors:** Canteen Owner.
2. **Flow:** Canteen Owner creates, renames, or deletes Categories under `canteenCategories/{canteenId}` (`categoryService.ts`). Renaming preserves `categoryId` and updates matching `foods/{id}/category`. Deletion is blocked if any Menu Item uses the Category. Menu Items require `foodType` (`veg`/`nonVeg`); `jainAvailable` is reset to `false` for `nonVeg`.

### 8.5 Student and Visitor Ordering & Fulfilment
1. **Actors:** Student or Visitor, Canteen Owner.
2. **Flow:** Customer selects an active Campus and open Canteen → picks Menu Items and Preparation Preference (`jain`/`regular` for Jain-capable Veg items) → Cart saved in `localStorage` → Checkout validates items, Campus/Canteen eligibility, and computes `subtotal + 5% platformTax = total` → `CASH` (verified Student) or Razorpay Test Mode creates `orders/{id}` with atomic Pickup Token → Canteen Owner advances `Placed` → `Preparing` → `Ready` → `Completed`.

---

## 9. Business Rules and Constraints

| Rule ID | Business rule | Domain concepts | Exact enforcement location | Enforcement level | Known limitation |
|---|---|---|---|---|---|
| **BR-01** | Campus `On Hold`/`Rejected` blocks all ordering in that Campus | Campus, Order | `orderService.ts` (`createOrderInDb`) | Service + UI | Not in `database.rules.json` |
| **BR-02** | Manual Closure overrides Operating Hours | Canteen, Ordering Eligibility | `canteenService.ts:300` | Service + UI | Client-evaluated |
| **BR-03** | Cash Payment (`CASH`) requires active Student + active Campus Membership | Student, Cash Payment | `orderService.ts` (`canUseCashPayment`), `database.rules.json` | Service + DB Rules | — |
| **BR-04** | In-use Categories cannot be deleted; renaming propagates to Menu Items | Category, Menu Item | `categoryService.ts` | Service | Non-atomic multi-write |
| **BR-05** | Visitors see only their own Orders within 3 hours (`10,800,000 ms`) | Visitor, Order | `orderService.ts:115`, `database.rules.json` | Service + DB Rules | Mounted list needs new event |
| **BR-06** | Non-Vegetarian items cannot have Jain Availability enabled | Food Type, Jain Availability | `CanteenView.tsx` | UI | Not enforced in DB rules |
| **BR-07** | Platform Tax is 5% of Subtotal rounded to nearest integer (`Math.round(subtotal * 0.05)`) | Subtotal, Platform Tax | `orderService.ts` (`validateCartAndCalculateTotals`) | Service | Client-computed |

---

## 10. Domain States and Transitions

### 10.1 Order Status & Payment Status
```mermaid
stateDiagram-v2
    [*] --> Placed
    Placed --> Preparing
    Preparing --> Ready
    Ready --> Completed
    Placed --> Cancelled
    Preparing --> Cancelled
```

| Concept | Stored Values | Transition / Rule | Source Reference |
|---|---|---|---|
| **Campus Administrative Status** | `Active`, `On Hold`, `Rejected`, `Pending`, `Review`, `Inactive` | Main Owner Admin toggles `Active` ↔ `On Hold` / `Rejected` | `src/features/universities/services/universityService.ts` |
| **Canteen Administrative Status** | `Active`, `On Hold`, `Rejected`, `Suspended` | Campus Admin approves, holds, rejects, or reactivates | `src/features/canteens/services/canteenService.ts` |
| **Membership Status** | `active`, `suspended` | Campus Admin activates/suspends | `src/features/bunk/types.ts:177` |
| **Order Status** | `Placed`, `Preparing`, `Ready`, `Completed`, `Cancelled` | Canteen Owner advances; `Placed`/`Preparing` can cancel | `src/features/bunk/types.ts:7` |
| **Payment Status** | `Paid`, `Pending`, `Failed` | Kept separate from `OrderStatus`; Cash collected sets `Paid` | `src/features/bunk/types.ts:150` |

---

## 11. Domain Events

Conceptual business occurrences (implemented via direct Firebase RTDB writes and `onValue` listeners, not a formal event bus):

| Domain event | Trigger | Responsible actor | Resulting domain change | Implementation reference |
|---|---|---|---|---|
| **CampusApproved** | Main Owner Admin approves request | Main Owner Admin | Campus created with `Active` + Campus Code | `universityService.ts` |
| **CampusPlacedOnHold** | Main Owner Admin clicks Hold | Main Owner Admin | Campus `status` set to `"On Hold"` | `universityService.ts` |
| **CanteenApproved** | Campus Admin approves request | Campus Admin | Canonical Canteen created as `Active` | `canteenService.ts` |
| **CanteenTemporarilyClosed** | Owner clicks Temporarily Close | Canteen Owner | `isTemporarilyClosed: true`, `status: "Closed"` | `canteenService.ts` |
| **CategoryCreated** | Owner adds Category | Canteen Owner | `canteenCategories/{canteenId}/{id}` written | `categoryService.ts` |
| **OrderPlaced** | Checkout succeeds | Student / Visitor | `orders/{id}` created + Pickup Token incremented | `orderService.ts` |
| **CashCollected** | Owner marks Cash collected | Canteen Owner | `paymentStatus` updated to `"Paid"` | `orderService.ts` |

---

## 12. Comprehensive Flagged Terminology Ambiguities

| Ambiguity ID | Conflicting terms | Ambiguity type | Canonical resolution | Exact source references |
|---|---|---|---|---|
| **AMB-01** | Campus vs. University vs. Institute | Multiple words for one concept | **Campus** wins (`University` is legacy TS identifier) | `src/features/bunk/types.ts:29`, `StudentView.tsx` |
| **AMB-02** | Owner vs. Main Owner Admin vs. Canteen Owner | One word ("Owner") means two roles | **Main Owner Admin** (`owner`) vs. **Canteen Owner** (`canteen`) | `src/features/bunk/types.ts:5` |
| **AMB-03** | Cart vs. Tray vs. Guest Tray | Two words for one concept | **Cart** wins | `src/features/bunk/state.tsx:160`, `VisitorView.tsx` |
| **AMB-04** | Order ID vs. Pickup Token | Two distinct identifiers | **Order ID** (`BNB-XXXXXX`, internal) vs. **Pickup Token** (`#001`, visible) | `src/features/bunk/types.ts:134-135` |
| **AMB-05** | Cash Payment vs. COD vs. Cash at Counter | Multiple aliases for `"CASH"` | **Cash Payment** wins | `src/features/bunk/types.ts:131` |
| **AMB-06** | Category vs. Food Type | Distinct concepts | **Category** (menu group) vs. **Food Type** (`veg`/`nonVeg`) | `src/features/bunk/types.ts:91,98` |
| **AMB-07** | Jain Availability vs. Jain Preparation | Capability vs. customer choice | **Jain Availability** (`jainAvailable`) vs. **Preparation Preference** (`jain`) | `src/features/bunk/types.ts:99,114` |
| **AMB-08** | Order Status vs. Payment Status | Distinct lifecycles | Preserve both **Order Status** and **Payment Status** separately | `src/features/bunk/types.ts:7,150` |
| **AMB-09** | Visitor vs. Guest vs. Anonymous User | Role vs. auth mechanism | **Visitor** wins as business role (backed by Anonymous Firebase UID) | `src/features/bunk/types.ts:5`, `state.tsx` |
| **AMB-10** | Menu Item vs. Food / Food Item | Multiple words for one concept | **Menu Item** wins (`FoodItem` is TS identifier) | `src/features/bunk/types.ts:101` |
| **AMB-11** | Regular Preparation vs. Non-Jain Preparation | Multiple aliases for `"regular"` | **Regular Preparation** wins (`"regular"`) | `src/features/bunk/types.ts:99` |
| **AMB-12** | Online Payment vs. Test Payment | Method vs. environment | **Online Payment** (method) vs. **Test Payment** (unverified Test Mode) | `src/features/payments/razorpayService.ts:1` |

---

## 13. Naming Conventions

| Context | Preferred terminology | Avoid | Reason |
|---|---|---|---|
| Institution | **Campus** | College, Institute | Matches UI and canonical domain |
| Food outlet item | **Menu Item** | Dish, Product | Clearer than generic `Food` |
| Visible order number | **Pickup Token** | Order ID, Receipt No | Order ID is internal-only |
| Payment at counter | **Cash Payment** | COD | Campus dining has counter pickup |
| Standard prep | **Regular Preparation** | Non-Jain, Normal | Matches `PreparationPreference` `"regular"` |

---

## 14. Comprehensive Domain-to-Code Mapping

| Canonical term | Actual identifier | Service or component | Database path or storage | Exact source reference |
|---|---|---|---|---|
| **Campus** | `University` | `universityService.ts` | `universities/{id}` | `src/features/bunk/types.ts:29` |
| **Campus Code** | `campusCode` | `universityService.ts` | `campusCodes/{code}` | `src/features/bunk/types.ts:33` |
| **Campus Membership** | `InstituteMembership` | `studentService.ts` | `users/{uid}/instituteMemberships/{univId}` | `src/features/bunk/types.ts:174` |
| **Canteen** | `Canteen` | `canteenService.ts` | `canteens/{id}` | `src/features/bunk/types.ts:57` |
| **Category** | `CanteenCategory` | `categoryService.ts` | `canteenCategories/{canteenId}/{id}` | `src/features/bunk/types.ts:91` |
| **Menu Item** | `FoodItem` | `menuService.ts` | `foods/{id}` | `src/features/bunk/types.ts:101` |
| **Cart** | `StoredCart` | `state.tsx` | `localStorage` (`bunk_n_bite_cart_*`) | `src/features/bunk/state.tsx:160` |
| **Order** | `Order` | `orderService.ts` | `orders/{id}` | `src/features/bunk/types.ts:133` |
| **Pickup Token Counter** | `generateAtomicPickupToken` | `orderService.ts` | `canteenTokenCounters/{canteenId}/{dateKey}` | `src/features/orders/services/orderService.ts` |

---

## 15. Implementation Gaps and Domain Limitations

| Domain concern | Current implementation | Remaining limitation | Status |
|---|---|---|---|
| **Online Payment Verification** | Client-side Razorpay Test Mode callback | No backend signature-verification endpoint | Open |
| **Firebase Emulator Rules Testing** | Structural JSON test in `tests/security/` | Live Emulator Suite not executed | Open |
| **Visitor Order Expiration** | Filtered on `onValue` & `database.rules.json` | Already-mounted list needs new event | Open |
| **Dynamic Categories** | Canteen-scoped `canteenCategories/{canteenId}` | Resolved | Resolved |

---

## 16. Cross-Document References and Conclusion

- [README.md](README.md) — Project overview, architecture, and 5-command local setup.
- [docs/testing/README.md](docs/testing/README.md) — IT643 testing methodology, coverage, and execution reports.
- `DESIGN.md` *(Planned)* and `TESTING.md` *(Planned)* will use the canonical vocabulary established in this document.
