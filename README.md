# Awaaz Business (آواز بزنس) — CSC337 Semester Project

Voice-first, multi-tenant business web application for Pakistani small business owners, built following the **CSC337 Advanced Web Technologies Lab Manual** architecture (`Express 5` + `MongoDB/Mongoose` + `Redis` + `Kafka` + `Socket.IO` + `Pino` + `Next.js 15` + `Tailwind CSS 4`).

## Project Structure

- `awaaz-api/` — Express 5 layered backend (`routes → controllers → services → models`), port `3000`
- `awaaz-web/` — Next.js 15 mobile-first frontend (Owner + Customer portals), port `3001`
- `docker-compose.yml` — MongoDB 7, Redis 7, Apache Kafka 3.9, Prometheus, Grafana
- `monitoring/` — Prometheus scrape config & alert rules
- `docs/` — Architecture diagrams, action catalogue, AI models & eval table, security/threat model, SLO, and Viva guide

## Quick Start (5 Commands or Fewer)

```bash
# 1. Start MongoDB, Redis & Kafka (optional for offline mock tests)
docker compose up -d mongo redis kafka

# 2. Backend setup & seed
cd awaaz-api && copy .env.example .env && npm install && npm run seed && npm run dev

# 3. Frontend setup (new terminal)
cd awaaz-web && npm install && npm run dev
```

Open **http://localhost:3001** in your browser!

### Demo Accounts (from `npm run seed`)
- **Owner 1 (Urdu)**: `03001112222` (OTP is printed on screen in dev mode & server console)
- **Owner 2 (Punjabi)**: `03019998888`
- **Customer (Ahmed)**: `03001234567`

### Enable Full Kafka Event Flow (optional)
1. Set `KAFKA_ENABLED=true` in `awaaz-api/.env`
2. Run `cd awaaz-api && npm run kafka:topics`
3. Start the 4 consumer groups in a separate terminal: `npm run workers`

### Running Tests & Evidence Scripts
```bash
cd awaaz-api
npm test              # Jest unit + Supertest API matrix (uses in-memory MongoDB!)
npm run test:tenant   # 7-check automated tenant isolation proof
npm run test:explain  # MongoDB EXPLAIN index verification
npm run eval:ai       # 6-language AI pipeline accuracy table
```
