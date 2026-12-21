# RideMate Microservices Architecture

The `services/` directory contains a modular microservices architecture for RideMate. The original monolith in `Backend/` is preserved untouched as a backup.

## Architecture

| Service | Port | Responsibility |
| :--- | :--- | :--- |
| `api-gateway` | `3000` | Single public entry point, CORS, reverse proxy (`/users`, `/captains`, `/maps`, `/rides`), aggregated `/health`, and Socket.IO server |
| `user-service` | `3001` | User auth, profile, profile picture, token blacklist, internal user lookup & auth verification |
| `captain-service` | `3002` | Captain auth, profile, location, socketId, ratings/stats (fetches rides from `ride-service`), nearby captain search |
| `maps-service` | `3003` | Stateless Geoapify geocoding, routing (distance/time), and autocomplete |
| `ride-service` | `3004` | Fare calculation, ride lifecycle, captain dispatch, ratings aggregation, and triggering socket emits through `api-gateway` |

Internal service-to-service routes (`/internal/*`) require the `x-internal-secret` header matching `INTERNAL_SERVICE_SECRET`.

## Running with Docker Compose

1. Copy `.env.microservices.example` to `.env` in the repo root and fill in `DB_CONNECT`, `JWT_SECRET`, `INTERNAL_SERVICE_SECRET`, and `GEOAPIFY_API_KEY`.
2. Start all services:
   ```bash
   docker compose up --build
   ```
3. Check combined health:
   ```bash
   curl http://localhost:3000/health
   ```
4. The existing `Frontend/` works unchanged with `VITE_BASE_URL=http://localhost:3000`.

## Running Locally Without Docker

Install dependencies and start each service in its own terminal (with each service's `.env` copied from `.env.example`):

```bash
cd services/user-service    && npm install && npm start
cd services/captain-service && npm install && npm start
cd services/maps-service    && npm install && npm start
cd services/ride-service    && npm install && npm start
cd services/api-gateway     && npm install && npm start
```
