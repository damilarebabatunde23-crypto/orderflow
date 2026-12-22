# OrderFlow NG — Complete Production Deployment Runbook

**Tagline:** *Sell smarter. Manage better.*

---

## 1. Production Architecture
| Layer | Provider | Domain / Route |
|---|---|---|
| **Frontend (React + Vite + TS)** | Cloudflare Pages | `orderflow.ng`, `www.orderflow.ng`, `orderflow.ng/store/<slug>` |
| **Backend API + WebSockets** | Railway / Render (Daphne ASGI) | `api.orderflow.ng` (`/api/v1/`, `/ws/notifications/`) |
| **Database** | Managed PostgreSQL (Neon / Railway) | `DATABASE_URL` (TLS enforced) |
| **Cache / Broker** | Managed Redis (Upstash / Railway) | `REDIS_URL` (`rediss://...`) |
| **Background Workers** | Celery Worker + Celery Beat | `orderflow` app (`subscriptions.tasks.process_subscription_expirations`) |
| **Media Storage** | Cloudflare R2 (S3-compatible) | Logos, product photos, delivery proof images |

---

## 2. DNS Configuration (Cloudflare)
Set SSL/TLS encryption mode to **Full (strict)**.

| Type | Name | Target | Proxy Status |
|---|---|---|---|
| `CNAME` | `@` | `<project>.pages.dev` | Proxied (orange cloud) |
| `CNAME` | `www` | `<project>.pages.dev` | Proxied |
| `CNAME` | `api` | `<your-service>.up.railway.app` (or Render hostname) | DNS Only (grey) until SSL issues, then Proxied |

---

## 3. Frontend Deployment (Cloudflare Pages)
1. Connect GitHub repository `damilarebabatunde23-crypto/orderflow`.
2. **Root directory**: `orderflow-frontend`
3. **Build command**: `npm run build`
4. **Output directory**: `dist`
5. **Environment variable**:
   ```
   VITE_API_BASE_URL=https://api.orderflow.ng/api/v1
   ```
6. SPA deep links (`/store/:slug`, `/track/:orderNumber`, `/dashboard/*`, `/admin`) are routed automatically by `orderflow-frontend/public/_redirects`.

---

## 4. Backend Deployment (Railway / Render)
Use [Dockerfile](Dockerfile), [Procfile](Procfile), and [railway.json](railway.json).

### Required Production Environment Variables
*(Never commit real secrets to GitHub or expose them in `orderflow-frontend`.)*
```env
DJANGO_SETTINGS_MODULE=orderflow.settings.prod
DJANGO_SECRET_KEY=<generate-50-char-random-string>
DJANGO_DEBUG=False
DJANGO_ALLOWED_HOSTS=api.orderflow.ng
FRONTEND_BASE_URL=https://orderflow.ng
CORS_ALLOWED_ORIGINS=https://orderflow.ng,https://www.orderflow.ng
SECURE_SSL_REDIRECT=True

DATABASE_URL=postgres://<user>:<pass>@<host>:5432/<db>?sslmode=require
REDIS_URL=rediss://<user>:<pass>@<host>:6379

FIELD_ENCRYPTION_KEY=<python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())">
PAYSTACK_SECRET_KEY=sk_live_<your-live-paystack-secret>

S3_BUCKET_NAME=<your-r2-bucket>
S3_ENDPOINT_URL=https://<account-id>.r2.cloudflarestorage.com
S3_ACCESS_KEY_ID=<r2-key-id>
S3_SECRET_ACCESS_KEY=<r2-secret>
S3_REGION_NAME=auto
S3_PUBLIC_CUSTOM_DOMAIN=<media.orderflow.ng>

EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend
EMAIL_HOST=smtp-relay.brevo.com
EMAIL_PORT=587
EMAIL_USE_TLS=True
EMAIL_HOST_USER=<brevo-login>
EMAIL_HOST_PASSWORD=<brevo-smtp-key>
DEFAULT_FROM_EMAIL=OrderFlow NG <noreply@orderflow.ng>
```

### Database Migration & Worker Commands
```bash
# Run automatically on container start, or manually:
python manage.py migrate --noinput
python manage.py collectstatic --noinput

# Start Celery Worker (separate service)
celery -A orderflow worker --loglevel=info --concurrency=2

# Start Celery Beat Scheduler (separate service)
celery -A orderflow beat --loglevel=info --scheduler django_celery_beat.schedulers:DatabaseScheduler
```

---

## 5. Paystack Live Webhook Configuration
1. Open Paystack Dashboard → **Settings → API Keys & Webhooks**.
2. Set **Live Webhook URL** to:
   ```
   https://api.orderflow.ng/api/v1/payments/webhook/
   ```
3. Verify `X-Paystack-Signature` (`HMAC-SHA512`) is working with a small real test charge and check `PaymentWebhookEvent` logs.

---

## 6. Meta WhatsApp Business Cloud API Setup
1. Register your Meta Business App & verified phone number.
2. Set Meta Webhook Callback URL to:
   ```
   https://api.orderflow.ng/api/v1/webhooks/whatsapp/
   ```
3. Save **Phone Number ID**, **WABA ID**, **Webhook Verify Token**, and **Permanent Access Token** inside `/dashboard/marketing` → **WhatsApp Cloud API** (tokens are Fernet-encrypted at rest).

---

## 7. Automated Backups & Restoration Procedure
- Enable **Daily Automated Snapshots / PITR** in Neon or Railway Postgres.
- Manual backup:
  ```bash
  pg_dump "$DATABASE_URL" -Fc -f orderflow_backup_$(date +%Y%m%d).dump
  ```
- Restoration procedure:
  ```bash
  pg_restore --clean --if-exists --no-owner -d "$DATABASE_URL" orderflow_backup_YYYYMMDD.dump
  ```

---

## 8. Monitoring & Rollback
- **Uptime check**: Poll `https://api.orderflow.ng/api/v1/health/` every 60 seconds (UptimeRobot / Better Stack).
- **Logs**: Monitor Daphne, Celery Worker, and Beat logs inside Railway/Render. Optionally attach `sentry-sdk` for exception alerts.
- **Rollback**:
  - Frontend: Cloudflare Pages → **Deployments** → click previous green build → **Rollback to this deployment**.
  - Backend: Railway/Render → **Deployments** → redeploy previous verified release commit.

---

## 9. Post-Deployment Testing Checklist
- [ ] `GET https://api.orderflow.ng/api/v1/health/` returns `{"status": "ok"}`.
- [ ] `https://orderflow.ng` loads the Marketing Website over HTTPS with zero console errors.
- [ ] Register a new business → complete Onboarding → upload logo (verify it loads from R2).
- [ ] Add a product with image upload → open `/store/<slug>` → complete guest checkout.
- [ ] Submit a bank transfer notification → confirm order stays `UNPAID` until approved by Owner.
- [ ] Trigger a Paystack payment & confirm `HMAC-SHA512` webhook marks the order `PAID`.
- [ ] Sign in to `/admin` as Super Admin → verify business owners receive `403` on `/api/v1/admin/overview/`.
