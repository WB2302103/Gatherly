# Gatherly API

The backend is a Node.js/Express API backed by PostgreSQL. It uses JWT bearer
tokens for authentication and SQL files under `../Database/migrations/` for
database history.

## Local setup

1. Make sure the PostgreSQL service is running. On this development machine it
   listens on port `5433`; update `PGPORT` if your local server uses a
   different port. Create the separate database (do not use `eventpulse_db`):

   ```text
   psql -h localhost -p 5433 -U postgres -d postgres -W
   CREATE DATABASE gatherly;
   \q
   ```

   Enter the SQL command only after the `psql` prompt appears. Skip database
   creation if `gatherly` already exists.
2. From the repository root, run `npm install --prefix Backend`.
3. Copy `Backend/.env.example` to `Backend/.env` and set `PGPASSWORD` to your
   PostgreSQL password and `JWT_SECRET` to a random value of at least 32
   characters. The backend accepts either these separate `PG*` settings or a
   `DATABASE_URL`.
4. Run `npm --prefix Backend run migrate`.
5. Start the API with `npm --prefix Backend run dev`.

The PostgreSQL service on this development machine is listening on port
`5433`; the API listens on port `3001` by default. Check `GET /api/health` to
verify that the database connection works. Do not commit `Backend/.env`.

## Routes

| Method | Route | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/api/health` | Public | API and database health |
| POST | `/api/auth/signup` | Public | Create a user and receive a JWT |
| POST | `/api/auth/login` | Public | Log in and receive a JWT |
| GET | `/api/auth/me` | Bearer token | Get the current user |
| GET | `/api/events` | Public | Search/list events (`q`, `category`, `limit`, `offset`) |
| GET | `/api/events/:slug` | Public | Get an event |
| POST | `/api/events` | Admin | Create an event |
| PATCH | `/api/events/:id` | Admin | Update an event |
| DELETE | `/api/events/:id` | Admin | Delete an event |
| GET | `/api/bookings/me` | Bearer token | List the current user's bookings |
| POST | `/api/bookings` | Bearer token | Start a booking with a pending payment (`eventId`, optional `quantity`) |
| DELETE | `/api/bookings/:id` | Bearer token | Cancel the current user's booking |
| GET | `/api/payments/me` | Bearer token | List the current user's payment attempts |
| POST | `/api/payments/:id/quote` | Bearer token | Get an indicative FX quote (`currency`) |
| POST | `/api/payments/:id/checkout` | Bearer token | Start simulated or provider-hosted checkout |
| GET | `/api/payments/:id` | Bearer token | Read the current user's payment status |
| POST | `/api/payments/:id/simulate` | Bearer token | Simulate payment in local demo mode (`outcome`: `success` or `failure`) |
| POST | `/api/webhooks/sslcommerz` | Provider IPN | Verify and process SSLCOMMERZ sandbox payment |
| POST | `/api/webhooks/hitpay` | Provider webhook | Validate signature and process HitPay sandbox payment |
| GET | `/api/saved-events` | Bearer token | List saved events |
| POST | `/api/saved-events` | Bearer token | Save an event (`eventId`) |
| DELETE | `/api/saved-events/:eventId` | Bearer token | Remove a saved event |
| POST | `/api/contact` | Public | Submit a contact message |

Public signup always creates a regular user. Event management requires an
administrator account; assign the `admin` role only through a trusted,
authorized database operation.

The checkout routes BDT through SSLCOMMERZ and other supported currencies
through HitPay. `PAYMENT_MODE=simulated` is the local demo default and never
contacts a payment provider; `PAYMENT_MODE=sandbox` enables the hosted provider
checkout. In sandbox mode, payment is confirmed only after a validated
SSLCOMMERZ IPN or a HitPay webhook with a valid signature. Browser redirects
alone never confirm bookings. Free events are confirmed without creating a
payment.

Currency conversions are indicative quotes from open.er-api.com, cached for an
hour. The amount, selected currency, and applied rate are persisted on the
payment before redirecting to a gateway. Check the provider account's enabled
currencies/methods: availability depends on merchant onboarding and sandbox
configuration.

To try the visual demo without provider accounts, keep `PAYMENT_MODE=simulated`.
For sandbox integration:

1. Create sandbox accounts and set `PAYMENT_MODE=sandbox` in `Backend/.env`.
2. Set `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWORD`, and `HITPAY_API_KEY`
   to sandbox-only credentials. Never put these in frontend code or commit them.
3. Set `HITPAY_WEBHOOK_SALT` from the HitPay sandbox webhook configuration.
4. Set `PUBLIC_API_URL` to a public HTTPS URL (for local testing, use a tunnel).
   Register `https://<public-api-host>/api/webhooks/hitpay` for the
   `payment_request.completed` and `payment_request.failed` events in HitPay.
   Configure the same public host's `/api/webhooks/sslcommerz` as the
   SSLCOMMERZ IPN URL.
5. Apply migrations with `npm --prefix Backend run migrate`, then restart the
   API. Sandbox provider availability is not guaranteed for every currency.

Migration `002_simulated_payments.sql` adds payment records and pending booking
state. Migration `003_gateway_checkout.sql` adds gateway references and saved
currency quotes. Do not send API keys, store passwords, webhook salts, card
numbers, PINs, or OTPs in chat.

## Example requests

Sign up:

```http
POST /api/auth/signup
Content-Type: application/json

{"name":"Sample User","email":"user@example.com","password":"choose-a-long-password"}
```

Create an event (use the JWT from an administrator login):

```http
POST /api/events
Authorization: Bearer <token>
Content-Type: application/json

{
  "title":"Gatherly Workshop",
  "category":"Workshop",
  "description":"A hands-on community workshop.",
  "startsAt":"2027-01-15T10:00:00Z",
  "location":"Dhaka",
  "price":500,
  "capacity":40,
  "imageUrl":null
}
```

Start booking (use the JWT from a regular user login):

```http
POST /api/bookings
Authorization: Bearer <token>
Content-Type: application/json

{"eventId":"<event-uuid>","quantity":1}
```

For a paid event, the response includes a pending `payment.id`. Start a
checkout by selecting a currency:

```http
POST /api/payments/<payment-id>/checkout
Authorization: Bearer <token>
Content-Type: application/json

{"currency":"BDT","phone":"+8801...","address":"Example Road","city":"Dhaka","country":"Bangladesh"}
```

In local demo mode, call `/api/payments/<payment-id>/simulate` with
`{"outcome":"success"}` or `{"outcome":"failure"}` after checkout initialization.
In sandbox mode, the API returns a provider checkout URL and the frontend
redirects to it. Run the backend tests with `npm --prefix Backend test`.
