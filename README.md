# PennyPilot — Personal Finance & Cashflow Manager

> **"Track Every Rupee. Understand Every Habit. Control Your Financial Future."**

PennyPilot is a full-stack MERN personal finance platform built with React, Vite, TypeScript, Tailwind CSS, Node.js, Express, MongoDB, and Mongoose. It combines transaction management, smart category budgets, savings goals, recurring bill tracking, CSV import/export with duplicate detection, multi-period analytics, and transparent rule-based cashflow forecasting.

---

## Key Capabilities

- **Authentication & User Isolation:** `bcryptjs` password hashing (12 rounds), stateless JWT auth (`Authorization: Bearer`), profile & password management, and strict `{ userId }` scoping on every query.
- **Decimal-Safe Monetary Engine:** All currency amounts are stored and aggregated as **integer minor units (paise, `1 INR = 100 paise`)** to eliminate IEEE-754 floating-point rounding drift.
- **Transactions & Categories:** Full CRUD across `cash`, `upi`, `card`, and `bank_transfer`, default + custom categories, server-side search, multi-filter, sorting, and pagination.
- **Financial Dashboard:** Real-time total balance, monthly income, expenses, net savings, savings rate, 6-month cashflow area/bar charts, category allocation donut, and upcoming recurring bills.
- **Smart Budgets & Alerts:** Monthly category spending limits, utilization percentage, remaining balance, month-over-month spending comparison, and automatic `budget_warning` / `budget_exceeded` notifications.
- **Financial Goals:** Track goals (Emergency Fund, Laptop, Education, Travel, Personal Savings), record incremental contributions, and emit milestone notifications at 100% funding.
- **Recurring Payments & Subscriptions:** Manage rent, EMIs, bills, and subscriptions with due-date reminders, 1-click ledger posting (`POST /recurring/:id/record-payment`), and payment history.
- **Rule-Based Cashflow Forecasting:** Projects month-end balance using current balance + upcoming scheduled recurring items − trailing 3-month daily discretionary run-rate, with shortage alerts and explicit projection disclaimers.
- **CSV Import & Export:** Upload CSV files for row-level validation and SHA-256 duplicate fingerprinting before committing, and export transactions or monthly financial reports with spreadsheet formula-injection neutralization.

---

## Architecture Overview

```text
client/ (React 18 + Vite + TypeScript + Tailwind + Zustand + Recharts)
   │  Axios (+ Bearer JWT interceptor)
   ▼
server/ (Express + TypeScript + Zod + Mongoose)
   ├── middleware/  (Helmet, CORS, Rate Limiter, NoSQL Key Sanitizer, Auth, Zod Validate, Multer)
   ├── routes/      (/api/v1/*)
   ├── controllers/ (Thin HTTP adapter layer)
   ├── services/    (Business logic, MongoDB aggregation pipelines, forecasting, CSV engine)
   └── models/      (User, Transaction, Category, Budget, FinancialGoal, RecurringPayment, Notification)
   │
   ▼
MongoDB (Indexed per-user collections)
```

---

## Getting Started (Local Development)

### Prerequisites
- Node.js `18+` (verified on `v26.14.0`)
- MongoDB running locally on `mongodb://127.0.0.1:27017`

### 1. Configure Environment Variables
`server/.env` (already provided for local dev; copy from `server/.env.example` in fresh setups):
```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/pennypilot
JWT_SECRET=replace_with_at_least_32_characters_long_secret_key
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
```

### 2. Install Dependencies
```bash
npm run install:all
```

### 3. Seed Realistic Demo Data (Optional)
```bash
npm run seed
```
Demo credentials:
- **Email:** `demo@pennypilot.in`
- **Password:** `DemoPass@123`

### 4. Run Both Apps
```bash
npm run dev
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000/api/v1`

---

## Running Tests & Production Builds

```bash
# Run backend Jest + Supertest suite (in-memory MongoDB) and frontend Vitest suite
npm test

# Typecheck & build both backend and frontend
npm run build
```

---

## REST API Reference (`/api/v1`)

- **Auth & Users:** `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `PATCH /users/profile`, `PATCH /users/password`
- **Categories:** `GET /categories`, `POST /categories`, `PATCH /categories/:id`, `DELETE /categories/:id`
- **Transactions:** `GET /transactions`, `GET /transactions/:id`, `POST /transactions`, `PATCH /transactions/:id`, `DELETE /transactions/:id`
- **Budgets:** `GET /budgets`, `POST /budgets`, `PATCH /budgets/:id`, `DELETE /budgets/:id`
- **Goals:** `GET /goals`, `POST /goals`, `PATCH /goals/:id`, `POST /goals/:id/contribute`, `DELETE /goals/:id`
- **Recurring:** `GET /recurring`, `POST /recurring`, `PATCH /recurring/:id`, `POST /recurring/:id/record-payment`, `GET /recurring/:id/history`, `DELETE /recurring/:id`
- **Analytics & Forecast:** `GET /analytics/dashboard`, `GET /analytics/reports`, `GET /forecast/cashflow`
- **Import / Export:** `POST /import-export/csv/preview`, `POST /import-export/csv/commit`, `GET /import-export/transactions.csv`, `GET /import-export/report.csv`
- **Notifications:** `GET /notifications`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all`
- **Health:** `GET /health`

---

## Technical Decisions (Interview Notes)

1. **Integer Paise Representation (`amountPaise`):** JavaScript `Number` uses IEEE-754 binary64 floating point, where `0.1 + 0.2 !== 0.3`. Storing all amounts as integer paise (`₹125.50 → 12550`) ensures exact arithmetic in JavaScript and MongoDB `$sum`/`$avg` aggregations without `Decimal128` serialization complexity.
2. **Two-Phase CSV Import (`preview` → `commit`):** Instead of blindly inserting CSV uploads, the server parses and validates every row first, generates a deterministic SHA-256 fingerprint (`userId|date|type|amountPaise|title`), checks both database and intra-file duplicates, and returns a row-by-row preview for user confirmation.
3. **Rule-Based Cashflow Projection:** Separates `isRecurring: true` transactions from discretionary expenses in trailing 3-month history so scheduled bills (rent, EMIs) are counted once at their exact amount while daily discretionary spend scales linearly over the remaining days of the month.
4. **Defense-in-Depth Security:** Combines Zod request schema validation, `helmet` HTTP headers, rate limiting on auth/API routes, recursive `$`/`.` key stripping to block NoSQL operator injection, CSV formula-injection neutralization on exports, and mandatory `userId` filtering in every service method.
