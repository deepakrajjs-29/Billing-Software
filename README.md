# Billingg — Inventory & Billing Software (v1)

Billingg is a generic, industry-independent inventory and billing application built with **FastAPI**, **SQLAlchemy 2**, **PostgreSQL**, **Alembic**, **React 19**, **Vite**, and **Tailwind CSS**.

---

## Architecture Overview

- **Backend (`backend/`):**
  - `app/models/`: SQLAlchemy 2 ORM models (`Product`, `Category`, `StockMovement`, `Supplier`, `Purchase`, `PurchaseItem`, `PurchaseReceipt`, `PurchaseReceiptItem`, `Customer`, `Invoice`, `InvoiceItem`, `Payment`, `SalesReturn`, `SalesReturnItem`, `RefundRecord`, `ActivityLog`, `AppSettings`).
  - `app/services/`: Transactional business logic with `Decimal` arithmetic, row-level locking (`SELECT ... FOR UPDATE`), idempotency keys, and append-only `stock_movements` & `activity_logs`.
  - `app/api/routes/`: Versionless `/api/...` REST endpoints documented at `/api/docs`.
  - `alembic/`: Sequential PostgreSQL schema migrations.
- **Frontend (`frontend/`):**
  - `src/pages/`: Dashboard, Products, Inventory Overview, Stock Adjustments, Stock Movement History, Suppliers, Purchases, Customers, Billing/POS, Invoice History, Sales Returns, Sales Reports, Inventory Reports, Purchase & Profit Reports, Business Insights, Activity History, and Settings.

---

## Local Setup

### Prerequisites
- Python 3.12+ (tested on Python 3.14)
- Node.js 20+ & npm
- PostgreSQL 15+

### 1. PostgreSQL Setup
Create the development database (`billingg`) and an isolated test database (`billingg_test`):
```sql
CREATE DATABASE billingg;
CREATE DATABASE billingg_test;
```

### 2. Backend Installation & Migrations
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Edit backend\.env with your PostgreSQL credentials
.\.venv\Scripts\alembic.exe upgrade head
```

### 3. Frontend Installation
```powershell
cd frontend
npm install
Copy-Item .env.example .env
```

---

## Running Locally

### Start Backend API
```powershell
cd backend
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```
API docs: `http://localhost:8000/api/docs`

### Start Frontend Dev Server
```powershell
cd frontend
npm run dev -- --port 5173
```
App URL: `http://localhost:5173`

---

## Testing

Backend tests run strictly against the isolated `billingg_test` database (configured in `backend/tests/conftest.py` with safety guards to prevent running against `billingg`).

```powershell
# Backend test suite
cd backend
.\.venv\Scripts\pytest.exe -v

# Frontend lint & production build
cd frontend
npm run lint
npm run build
```

---

## Known & Security Limitations (v1)

1. **No Authentication or RBAC:** Billingg v1 does not include user login, passwords, sessions, or role-based access control. Workspace operator names (`created_by`, `performed_by`, `default_operator_name`) are unverified display labels, not authenticated identities. **Do not expose Billingg directly to the public internet without placing it behind an authenticated reverse proxy, VPN, or private network.**
2. **Fixed Currency (INR / ₹):** Currency is fixed to `INR` (`₹`, `en-IN`) across Billingg v1 to ensure consistent formatting across all modules.
3. **Indicative Costing:** Profit reports and Business Insights use historical weighted-average `PurchaseReceiptItem` cost (falling back to `Product.purchase_price` when no prior receipt exists). This is a management estimate, not audited FIFO/LIFO accounting profit.
4. **Electronic Payment Verification:** `UPI`, `Card`, and `Bank Transfer` payments are recorded with `is_verified = false` because no live payment gateway is integrated.
