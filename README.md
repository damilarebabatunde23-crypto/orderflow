# OrderFlow — Social Commerce Order Management SaaS

**OrderFlow** is a multi-tenant SaaS platform that helps social media sellers manage orders, customers, products, storefronts, and payments from WhatsApp, Instagram, TikTok, and online catalogues.

---

## Architecture & Tech Stack

- **Frontend**: React 18, Vite, Tailwind CSS v4 (white & deep-purple SaaS aesthetic), React Router, Recharts, Lucide Icons, Axios.
- **Backend**: Django, Django REST Framework, SimpleJWT (access + refresh tokens), `django-filter`, `django-cors-headers`, Pillow, ReportLab (PDF receipts & reports).
- **Database**: PostgreSQL (configured via `DATABASE_URL` with `psycopg`), with automatic SQLite fallback for zero-config local development.
- **Multi-Tenant Isolation**: Every business resource is strictly scoped via `TenantScopedMixin` and `BusinessMembership` checks. Platform Admins can inspect all tenants via `/api/admin/*`.

### Django Apps (`backend/`)
| App | Responsibility |
| --- | --- |
| `accounts` | Custom `User` model (`PLATFORM_ADMIN`, `BUSINESS_OWNER`, `BUSINESS_STAFF`, `CUSTOMER`), JWT auth, registration, admin user management |
| `businesses` | `Business`, `BusinessMembership`, staff invitations, and `PlatformReport` complaints |
| `categories` | Tenant-scoped product categories |
| `products` | `Product`, `ProductImage` (multipart upload + URL), `ProductVariation`, discounts (`PERCENTAGE` / `FIXED`), stock & low-stock alerts |
| `customers` | Customer CRM profiles, order history, purchase frequency, outstanding balances |
| `orders` | Manual & online orders, channel attribution, `OrderItem`, `OrderStatusHistory`, stock deduction, PDF receipts |
| `payments` | `Payment` ledger, automatic `Order.payment_status` sync (`UNPAID` / `PARTIAL` / `PAID`), pluggable `Stripe`, `Paystack`, and `Manual` gateways + webhook skeleton |
| `storefronts` | `StorefrontConfig`, public catalogue API (`/api/storefronts/<slug>/`), and public cart checkout |
| `integrations` | Authorized WhatsApp Business Platform (Meta Cloud API) integration + compliant `wa.me` share/confirmation fallback |
| `analytics` | Seller Dashboard KPIs, 30-day revenue trend, channel breakdown, best-selling products, CSV & PDF exports, Platform Admin overview |
| `subscriptions` | `SubscriptionPlan` (`Starter`, `Growth`, `Scale`) and `BusinessSubscription` tracking |

---

## Quick Start (Local Development)

### 1. Backend
```powershell
cd backend
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py seed_demo
.\.venv\Scripts\python.exe manage.py runserver 8000
```

### 2. Frontend
```powershell
cd frontend
npm run dev
```

Open **http://localhost:5173** in your browser.

### Demo Credentials (seeded by `seed_demo`)
| Role | Email | Password |
| --- | --- | --- |
| Business Owner (LuxeAura Boutique) | `seller@orderflow.app` | `SellerPass123!` |
| Business Staff (LuxeAura Boutique) | `staff@orderflow.app` | `StaffPass123!` |
| Business Owner 2 (UrbanKicks Studio) | `kicks@orderflow.app` | `SellerPass123!` |
| Platform Administrator | `admin@orderflow.app` | `AdminPass123!` |

- **Public Storefront Demo**: `http://localhost:5173/store/luxeaura-boutique`

---

## Running Tests

```powershell
.\backend\.venv\Scripts\python.exe backend\manage.py test orders
```

Covers JWT registration/login, strict multi-tenant data isolation, product discounts, order lifecycle, stock deduction, partial/full payment sync, PDF receipt generation, public storefront checkout with free delivery threshold, WhatsApp manual link fallback, CSV/PDF report exports, and Platform Admin RBAC.

---

## Production Deployment (Docker + PostgreSQL)

1. Copy `backend/.env.example` to `backend/.env` and set a strong `DJANGO_SECRET_KEY`, `DATABASE_URL`, `DJANGO_ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, and `PAYSTACK_SECRET_KEY`.
2. Start PostgreSQL, Gunicorn/Django backend, and Nginx/React frontend:
```bash
docker compose up --build -d
```
3. Seed initial plans & admin user if needed:
```bash
docker compose exec backend python manage.py seed_demo
```

---

## One-Click Cloud Hosting (Render) & Paystack Setup

1. Push this repository to GitHub.
2. In **Render Dashboard**, click **New → Blueprint**, select your repo, and Render will automatically provision PostgreSQL (`orderflow-db`), the Django API (`orderflow-api`), and the React frontend (`orderflow-web`) using `render.yaml`.
3. In your **Paystack Dashboard** (`Settings → API Keys & Webhooks`):
   - Copy your **Secret Key** (`sk_test_...` for testing or `sk_live_...` for production) and paste it into `PAYSTACK_SECRET_KEY` on the `orderflow-api` service in Render.
   - Set **Webhook URL** in Paystack to: `https://<your-api-domain>/api/payments/webhook/`
   - Set **Callback URL** in Paystack to: `https://<your-frontend-domain>/track/`
4. Run `python manage.py seed_demo` once in Render's Shell tab to create the Starter/Growth/Scale plans and your initial Platform Admin account.

---

## WhatsApp & Social Commerce Compliance
OrderFlow does **not** scrape or claim unauthorized automatic access to personal WhatsApp or Instagram messages. Automated outbound order confirmations only run when a seller connects authorized **Meta WhatsApp Business Platform (Cloud API)** credentials (`phone_number_id`, `waba_id`, `access_token`). Otherwise, OrderFlow prepares ready-to-send `wa.me` share links for products, storefronts, and order confirmations.
