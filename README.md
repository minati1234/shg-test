# SHG Sakhi — Offline-First Self-Help Group (SHG) Management App

A full-stack, mobile-first Self-Help Group (SHG) management web application built for rural financial inclusion and NRLM-style community bookkeeping. Designed to work seamlessly **offline-first** in low-connectivity rural areas with automatic background synchronization when internet access returns.

---

## Key Features

- **Role-Based Dashboards (`President`, `Secretary`, `Treasurer`, `Member`)**
  - **President:** Group corpus overview, 1-click loan sanctioning, bank CCL utilization, and KYC alerts.
  - **Secretary:** Meeting quorum tracking, register photo reminders, member onboarding, and KYC compliance.
  - **Treasurer:** Monthly compulsory savings collection tracker, overdue EMI & penalty recovery, and cash/bank reconciliation.
  - **Member:** Personal digital passbook with compulsory/voluntary balances, loan EMI schedule, attendance record, and 1-click WhatsApp passbook sharing.
- **KYC Member Profiles**
  - Masked Aadhaar display (`XXXX-XXXX-4821`), PAN/Voter ID, validated Bank Account & IFSC (`^[A-Z]{4}0[A-Z0-9]{6}$`), nominee details, KYC verification/flagging, and camera/gallery photo capture.
- **Compulsory & Voluntary Savings Ledgers**
  - Separate tracking for fixed monthly compulsory thrift (`₹200/month`) and flexible voluntary deposits/withdrawals with balance guards and monthly arrears matrix.
- **Reducing-Balance & Flat-Rate Loan EMI Calculator + Overdue Penalty Engine**
  - Side-by-side comparison of **Reducing-Balance (PMT)** vs. **Flat-Rate** interest schedules with full month-by-month amortization tables.
  - Automated overdue penalty calculation with configurable grace days, flat late fee, and pro-rata monthly rate, plus President/Treasurer penalty waiver with reason logging.
- **Meeting Attendance & Physical Register Photo Upload**
  - Roll-call checklist (`Present`, `Late`, `Absent`, `Excused`), live quorum percentage gauge, automatic absence fines, and compressed physical register photo upload (works offline via IndexedDB and syncs to `/uploads/registers/`).
- **Bank Linkage Tracking**
  - Tracks SHG savings account, Cash Credit Limit (CCL) sanctioned/drawn/outstanding, Revolving Fund (RF), Community Investment Fund (CIF), Bank Sakhi contact, and bank passbook transactions.
- **One-Click WhatsApp Receipts & PDF/Excel Reports**
  - Formatted digital receipts with `https://wa.me/...` deep links, clipboard copy, and print support.
  - Client-side **5-sheet Excel (`.xlsx`)** workbook export and **PDF reports** (Monthly Financial Statement, Loan & Overdue Portfolio, KYC & Bank Directory).
- **Offline-First Architecture**
  - Local IndexedDB snapshot + idempotent mutation sync queue (`sync_queue`), PWA Service Worker (`sw.js`), and a built-in **"Simulate Rural Offline"** toggle to test offline entry and batch sync.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS v4, Lucide Icons, `jspdf` + `jspdf-autotable`, `xlsx` (SheetJS)
- **Backend:** Node.js (v24+), Express, built-in `node:sqlite` (`DatabaseSync`), Multer
- **Offline Storage:** Browser IndexedDB + Service Worker (`client/public/sw.js`)

---

## Project Structure

```text
shg-sakhi/
├── package.json                  # Root scripts
├── scripts/
│   └── dev.js                    # Starts Express API + Vite dev server together
├── server/
│   ├── index.js                  # Express app, static uploads & production SPA serving
│   ├── db.js                     # SQLite schema & seeded SHG sample data
│   ├── calculators.js            # Reducing-balance, flat-rate EMI & penalty math
│   ├── middleware/auth.js        # Role-based access control middleware
│   ├── utils/domain.js           # Shared idempotent mutation applicator & snapshot builder
│   └── routes/api.js             # REST endpoints & /api/sync batch endpoint
└── client/
    ├── public/
    │   ├── manifest.json         # PWA manifest
    │   └── sw.js                 # Offline shell Service Worker
    └── src/
        ├── types/index.ts        # Domain TypeScript types
        ├── context/AppContext.tsx# Role state, offline toggle & sync queue engine
        ├── lib/
        │   ├── calculators.ts    # EMI & overdue penalty engine
        │   ├── offlineDb.ts      # IndexedDB persistence & mutation queue
        │   ├── syncEngine.ts     # Optimistic offline mutation applier
        │   ├── whatsapp.ts       # WhatsApp receipt formatter & wa.me builder
        │   └── exports.ts        # Multi-sheet Excel (.xlsx) & PDF report generators
        └── components/
            ├── Layout.tsx        # Mobile-first shell, bottom nav, offline/sync drawer
            ├── Dashboard.tsx     # Role-based dashboards
            ├── MembersTab.tsx    # KYC directory & onboarding
            ├── SavingsTab.tsx    # Compulsory & voluntary ledgers
            ├── LoansTab.tsx      # EMI calculators, loan portfolio & penalty repayment
            ├── MeetingsTab.tsx   # Attendance roll call & register photo upload
            ├── BankReportsTab.tsx# Bank linkage & PDF/Excel export center
            └── ReceiptModal.tsx  # Visual receipt & 1-click WhatsApp share
```

---

## Getting Started

### Prerequisites
- **Node.js v22.5+** (tested on **Node.js v24.17.0**, required for built-in `node:sqlite`)
- **npm** (on Windows PowerShell, use `npm.cmd` if script execution policy restricts `npm.ps1`)

### 1. Install Dependencies
```bash
npm --prefix server install
npm --prefix client install
```

### 2. Build Frontend & Run Production Server
```bash
npm --prefix client run build
node server/index.js
```
Open **http://localhost:4000** in your browser.

### 3. Run in Development Mode (Hot Reload)
```bash
node scripts/dev.js
```
- Frontend (Vite): `http://localhost:5173`
- Backend API: `http://localhost:4000`

---

## Demo Roles (Quick Switcher in Top Bar)

| Role | Name | Default Capabilities |
| :--- | :--- | :--- |
| **President** | Sunita Devi | Loan approvals/sanctions, bank linkage, full oversight |
| **Secretary** | Kavita Yadav | Meetings, attendance + register photos, KYC verification |
| **Treasurer** | Meena Kumari | Savings collection, EMI & penalty recovery, bank entries |
| **Member** | Rekha Verma | Personal passbook, loan schedule, attendance & WhatsApp summary |
