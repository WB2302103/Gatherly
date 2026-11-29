# Gatherly API

The backend is a Node.js/Express API backed by PostgreSQL. It uses JWT bearer
tokens for authentication and SQL files under `migrations/` for database
history.

## Local setup

1. Install PostgreSQL and create a database named `gatherly`.
2. From the repository root, run `npm install --prefix server`.
3. Copy `server/.env.example` to `server/.env` and set `DATABASE_URL` and a
   random `JWT_SECRET` of at least 32 characters.
4. Run `npm --prefix server run migrate`.
5. Start the API with `npm --prefix server run dev`.

The API listens on port `3001` by default. Check `GET /api/health` to verify
that the database connection works. Do not commit `server/.env`.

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
| POST | `/api/bookings` | Bearer token | Book an event (`eventId`, optional `quantity`) |
| DELETE | `/api/bookings/:id` | Bearer token | Cancel the current user's booking |
| GET | `/api/saved-events` | Bearer token | List saved events |
| POST | `/api/saved-events` | Bearer token | Save an event (`eventId`) |
| DELETE | `/api/saved-events/:eventId` | Bearer token | Remove a saved event |
| POST | `/api/contact` | Public | Submit a contact message |

Public signup always creates a regular user. Event management requires an
administrator account; assign the `admin` role only through a trusted,
authorized database operation.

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

Run the backend validation tests with `npm --prefix server test`. The current
React pages still use their local mock event data; frontend/API integration is
a separate step.
