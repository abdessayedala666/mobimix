# MobiMix: multimodal journeys in Nantes

MobiMix compares every way to get across Nantes Métropole: walking, your own bike, shared Voi e-bikes, bus, tram, Navibus boats and carpooling. It ranks journeys by time, price, CO₂ and comfort. All data comes from real public APIs.

University project: 3 microservices in 3 languages, REST and GraphQL, MongoDB, Docker Compose.

![Architecture](docs/architecture.png)

The diagram is also available as a vector file: [docs/architecture.svg](docs/architecture.svg).

## Services

| Container | Stack | API | What it does |
|---|---|---|---|
| `frontend` | React 19, TypeScript, Vite, served by nginx | port **8080** (the only public port) | The UI, plus the reverse proxy to the three services |
| `journey-service` | Python 3.12, FastAPI | REST `/api/journeys` | Builds candidate journeys from all modes, computes cost and CO₂, scores and ranks them |
| `transport-data-service` | Node 22, Express.js | REST `/api/transport` | Fetches and caches all external data: Naolib GTFS, bikes, carpool areas, geocoding, routing, fares, CO₂ |
| `user-service` | Java 21, Spring Boot 4, Spring for GraphQL | GraphQL `/graphql` | Accounts (BCrypt + JWT), preferences, saved journeys, search history |
| `mongo` | MongoDB 7 | internal only | Two databases: `transport_db` (transport service) and `user_db` (user service) |

How the services talk to each other:
- The browser only talks to nginx.
- The journey service calls the transport service over REST.
- Only the transport service calls external APIs.
- The transport and user services each own their database. The journey service is stateless: it computes journeys and stores nothing. The results page keeps the last results in the browser tab, so a refresh still works.

### External APIs

| Source | Used for | Key |
|---|---|---|
| Nantes Métropole Open Data | Naolib GTFS (tram, bus, Navibus), bike parks, carpool areas | none |
| Voi GBFS ([official feed](https://transport.data.gouv.fr/datasets/gbfs-nantes)) | Shared e-bike stations, live availability, price per minute | none |
| IGN Géoplateforme | Address search (geocoding) and walk/car routing | none |
| ADEME Impact CO₂ | CO₂ per km for each mode | none |

## Run it

You need Docker with Compose v2.

```bash
cp .env.example .env        # optional: set your own JWT secret
docker compose up --build   # first start: about 1 min to import the GTFS data
```

Open **http://localhost:8080**.

To stop:

```bash
docker compose down         # add -v to also delete the MongoDB and GTFS volumes
```

## Using the app

The interface is in French. The APIs, their documentation and Insomnia are in English; everything the services send is translated in `frontend/src/fr.ts`.

- **Itinéraire:** type a start and a destination and pick from the suggestions. Choose *Partir maintenant* or *Partir à*, and what matters most (*Équilibré*, *Rapide*, *Économique*, *Écologique* or *Confortable*). Then press **Rechercher**. The *Essayer* buttons run ready-made examples.
- **Options** (under the search bar):
  - **Modes:** the transport modes allowed in the results.
  - **Marche max.:** the longest walking leg you accept.
  - **Mon vélo:** turns on bike legs; without it, only shared Voi bikes are used for cycling.

  Options are remembered on the device. When you are logged in they are also saved to your account in the user service.
- **Results:** one line per journey, showing:
  - the lines used;
  - where you board;
  - duration;
  - price;
  - CO₂.

  Click a line to open the full step-by-step details in a side panel.
- **Recherches récentes:** under the *Essayer* buttons, the home page shows your last three routes, each with a **Rechercher à nouveau** button.
- **Historique:** every search you made (the last 50), with the best result found, when you searched, **Rechercher à nouveau** and **Supprimer**. Click a search to see every step of its best journey. When you're logged in, the history is stored in your account by the user service (`user_db.search_history`). When you're logged out, it's kept on the device.
- **Enregistrés:** log in to save journeys and find them again on any device. Click one to open its full details.

## Testing the backend with Insomnia

Import [insomnia/mobimix-insomnia.json](insomnia/mobimix-insomnia.json) into Insomnia. It contains 42 requests in 3 folders, one per service. All of them go through `http://localhost:8080`.

After the import, choose the **MobiMix (localhost)** environment at the top right. Screenshots of the main requests are in [docs/insomnia](docs/insomnia).

To try the protected requests:
1. Send **register** (first time) or **login**. A small script keeps the returned token (**Scripts → After-response**).
2. Send the protected requests (`me`, `saveJourney`, …): they use this token, there is nothing to copy.

Interactive docs:
- FastAPI Swagger: http://localhost:8080/api/journeys/docs
- GraphiQL: http://localhost:8080/graphiql
- Endpoint list of the transport service: http://localhost:8080/api/transport

Health checks:
- `/api/journeys/health`
- `/api/transport/health`
- `/api/users/health`

## Unit tests

Run them from the repository root. They use Docker, so nothing needs to be installed locally.

```bash
# transport-data-service (Node, node:test)
docker run --rm -v "$PWD/services/transport-data-service":/app -w /app node:22-alpine sh -c "npm ci && npm test"

# journey-service (Python, pytest)
docker run --rm -v "$PWD/services/journey-service":/app -w /app python:3.12-slim sh -c "pip install -q -r requirements.txt -r requirements-dev.txt && pytest"

# user-service (Java, JUnit)
docker run --rm -v "$PWD/services/user-service":/app -w /app maven:3.9-eclipse-temurin-21 mvn -q test

# frontend (type check + build)
docker run --rm -v "$PWD/frontend":/app -w /app node:22-alpine sh -c "npm ci && npm run build"
```

## How journeys are ranked

Each journey gets a score from 0 to 100:

`score = 100 × (1 − Σ weight × normalised metric)`

The metrics are time, cost, CO₂ and comfort. Each metric is normalised across the results of the same search. The weights depend on the chosen priority; `GET /api/journeys/scoring` returns them. Comfort goes down with each change and with long walks, rides or waits. Badges such as *Fastest*, *Cheapest*, *Greenest*, *Most comfortable*, *Best balance* and *Fewest changes* mark the best journey on each criterion.

## Requirements checklist

- [x] 3 microservices in 3 languages: Express.js, FastAPI, Spring Boot
- [x] REST (journey and transport services) and GraphQL (user service)
- [x] Real external APIs: Nantes Open Data, GBFS, IGN, ADEME. Every source is cached in MongoDB; mock data is not the only source.
- [x] MongoDB: a separate database for each service that stores data
- [x] A Dockerfile per service and one `docker-compose.yml`, with volumes and health checks
- [x] React + TypeScript + Vite frontend: search, results, preferences, authentication
- [x] Insomnia export
- [x] Architecture diagram and documentation

## Known limitations

- Shared bikes come from Voi, which replaced Bicloo in Nantes in October 2026. The code calls this mode `BIKESHARE`, because GBFS is a standard format: for another operator, change the feed URL in `services/transport-data-service/src/config.js` and the label in `frontend/src/format.ts`.
- The average speed of a shared e-bike (18 km/h) is our assumption. The price is the pay-as-you-go rate, without passes or discounts.
- IGN has no bike routing profile, so bike legs use the road network with a bike speed.
- Waiting times come from timetable frequency (departures per hour), not from real-time data.
- Carpool journeys are estimates, because there is no public carpool-offer API. They are drawn from the official carpool areas.
- Navibus CO₂ uses the bus emission factor.

## Suggested split for 4 students

| Student | Area |
|---|---|
| 1 | transport-data-service (Express.js): external APIs, GTFS import, cache |
| 2 | journey-service (FastAPI): planner, scoring, tests |
| 3 | user-service (Spring Boot): GraphQL schema, security, MongoDB |
| 4 | frontend, nginx, Docker Compose, Insomnia, documentation |
