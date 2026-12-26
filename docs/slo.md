# Service Level Objectives (SLO)

| Metric | Target (30-day window) | Error Budget (per 10,000 req) |
|---|---|---|
| Availability (non-5xx) | 99.5% | 50 failed requests |
| Latency (p95 dashboard read) | < 300 ms | 500 slow requests |

## Load Test Command (from Lab 15)
```bash
npx autocannon -c 50 -d 20 http://localhost:3000/api/v1/auth/languages
```
Record Requests/s, p95 latency, and cache HIT vs MISS timings from `X-Cache` and `X-Cache-Time-Ms` response headers.
