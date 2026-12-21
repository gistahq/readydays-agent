# ReadyDays REST API Contract

This document summarizes the HTTP endpoints expected by [`src/api.ts`](./src/api.ts).
All paths live in the single `API_PATHS` map in `src/api.ts`, so adjusting routes to match your ReadyDays backend only requires editing that object (and the query/body keys if your API uses different field names).

## Base URL & Authentication

- **Default Base URL:** `https://api.readydays.com` (override with `READYDAYS_API_URL` or `readydays auth:login --api-url <url>`)
- **Authentication Header:** `Authorization: Bearer <READYDAYS_API_KEY>`
- **Content-Type:** `application/json`
- **Error format:** Non-2xx JSON response with an optional `message` string field (e.g. `{"message": "Slot is no longer available"}`)

## Endpoints

| CLI Command | HTTP Method & Path | Query / Body |
|---|---|---|
| `auth:status --verify` / `auth:login --verify` | `GET /v1/me` | — |
| `bookings:list` | `GET /v1/bookings` | `?from=&to=&status=&staff_id=&service_id=&customer_id=&location_id=&limit=&page=` |
| `bookings:get <id>` | `GET /v1/bookings/:id` | — |
| `bookings:create` | `POST /v1/bookings` | `{ serviceId, start, end?, customerId?, customer?, staffId?, locationId?, status?, notes?, notify? }` |
| `bookings:reschedule <id>` | `PATCH /v1/bookings/:id/reschedule` | `{ start, end?, staffId?, notify? }` |
| `bookings:status <id>` | `PATCH /v1/bookings/:id/status` | `{ status, reason?, notify? }` |
| `bookings:cancel <id>` | `POST /v1/bookings/:id/cancel` | `{ reason?, notify? }` |
| `availability:slots` | `GET /v1/availability/slots` | `?service_id=&date=&from=&to=&staff_id=&location_id=&timezone=` |
| `services:list` | `GET /v1/services` | `?location_id=&staff_id=&active=` |
| `services:get <id>` | `GET /v1/services/:id` | — |
| `services:create` | `POST /v1/services` | `{ name, durationMinutes, price?, currency?, description?, locationId?, active? }` |
| `services:update <id>` | `PATCH /v1/services/:id` | Partial service fields |
| `services:delete <id>` | `DELETE /v1/services/:id` | — |
| `customers:list` | `GET /v1/customers` | `?search=&limit=&page=` |
| `customers:get <id>` | `GET /v1/customers/:id` | — |
| `customers:create` | `POST /v1/customers` | `{ name, email?, phone?, notes? }` |
| `customers:update <id>` | `PATCH /v1/customers/:id` | Partial customer fields |
| `locations:list` | `GET /v1/locations` | — |
| `team:list` | `GET /v1/team` | `?location_id=` |
| `hours:get` | `GET /v1/hours` | `?staff_id=&location_id=` |
| `hours:set` | `PUT /v1/hours` | `?staff_id=&location_id=`, body: weekly schedule JSON |
| `timeoff:list` | `GET /v1/time-off` | `?staff_id=&from=&to=` |
| `timeoff:create` | `POST /v1/time-off` | `{ start, end, staffId?, locationId?, reason? }` |
| `timeoff:delete <id>` | `DELETE /v1/time-off/:id` | — |
