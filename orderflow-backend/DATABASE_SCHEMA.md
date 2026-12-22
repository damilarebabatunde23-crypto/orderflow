# OrderFlow NG — Database Relationship & API Architecture

## 1. Multi-Tenancy Isolation Model
Every business-owned table carries a `business_id` foreign key pointing to `businesses.Business`.
- Every authenticated API request passes `Authorization: Bearer <access_jwt>` and optional `X-Business-ID: <uuid>`.
- `TenantScopedMixin` and `HasBusinessPermission(perm_code)` enforce **both** queryset-level and object-level isolation against `BusinessMembership(user, business, role, is_active=True)`.
- One business can **never** read or mutate another business's customers, products, orders, payments, deliveries, expenses, or reports.

## 2. Entity Relationships (Core Domain)
- **accounts**: `User` (custom email-auth, Argon2, 8 system roles), `EmailVerification`, `PasswordReset`.
- **businesses**: `Business` (slug, currency, timezone, delivery preferences, socials) ↔ `BusinessMembership` (`OWNER`, `MANAGER`, `SALES`, `INVENTORY`, `DELIVERY`, `STAFF`).
- **categories**: `Category` (hierarchical `parent` self-FK per business).
- **products**: `Product` (`base_price`, `cost_price`, `status`), `ProductImage` (direct device upload), `ProductVariation` (optional cost override), `StockMovement` (immutable +/- ledger).
- **customers**: `Customer` (state, city, segment, `whatsapp_opt_in`, `marketing_opt_in`), `CustomerNote` (CRM thread).
- **orders**: `Order` (Section 9 lifecycle, `stock_restored`, `assigned_to`), `OrderItem` (**snapshots `unit_price` & `unit_cost` at sale time**), `OrderStatusHistory`, `PromoCode`.
- **payments**: `Payment` (verified flag, reconciliation tracking, `gateway_fee`), `Refund` (partial/full), `PaymentWebhookEvent` (unique `event_key` for replay idempotency).
- **deliveries**: `Delivery` (1:1 with `Order`, rider assignment, payout cost, attempts, failure reason), `DeliveryProof` (device-uploaded photo proof).
- **expenses**: `ExpenseCategory` (auto-seeded Nigerian categories), `Expense` (`Idempotency-Key`, unique reference, duplicate prevention).
- **subscriptions**: `SubscriptionPlan` (database-driven NGN prices/limits), `BusinessSubscription` (`TRIAL`, `ACTIVE`, `GRACE_PERIOD`, `EXPIRED`, `CANCELLED`), `SubscriptionInvoice`.
- **integrations**: `ChannelIntegration` (Fernet-encrypted Meta token), `MessageLog` (Cloud API or manual `wa.me` fallback).
- **notifications**: `Notification` (persisted + pushed via Django Channels WebSocket `ws/notifications/`).
- **support**: `SupportTicket` & `TicketMessage`.
- **core**: `AuditLog` (immutable security trail) & `PlatformSetting`.

## 3. Financial Integrity Rules
- All monetary columns use `DecimalField(max_digits=12, decimal_places=2)` with explicit currency.
- Historical COGS & profit calculations **always** read `OrderItem.unit_cost` (never current `Product.cost_price`).
- Paystack webhooks strictly verify `HMAC-SHA512` `X-Paystack-Signature`, kobo amount integrity, and event deduplication.

## 4. OpenAPI & Testing
- Interactive Swagger Docs: `/api/v1/docs/`
- OpenAPI Schema JSON: `/api/v1/schema/`
- Run full test suite:
  ```powershell
  .\orderflow-backend\.venv\Scripts\python.exe orderflow-backend\manage.py test
  ```
