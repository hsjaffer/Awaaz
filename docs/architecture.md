# Awaaz Business — System Architecture (for Draw.io & Report)

## 1. Component Architecture
```mermaid
flowchart LR
  Browser["Owner / Customer Browser\n(Next.js 15 + Tailwind)"] -->|HTTPS / REST| API["awaaz-api\n(Express 5, port 3000)"]
  Browser <-->|WebSocket (JWT)| SIO["Socket.IO\n(tenant & customer rooms)"]
  API --> AI["4-Stage AI Pipeline\n(Mock / Whisper / Ollama)"]
  API --> Mongo[("MongoDB 7\nShared DB + tenantId plugin")]
  API --> Redis[("Redis 7\nCache-aside (fallback safe)")]
  API -.->|Async Events| Kafka["Apache Kafka 3.9\n(key = tenantId)"]
  Kafka -.-> Workers["4 Consumer Groups\n(pipeline, executor, notify, audit)"]
  API --> Prom["Prometheus / Grafana\n(/metrics & /health/ready)"]
```

## 2. Voice Pipeline Sequence Diagram
```mermaid
sequenceDiagram
  actor O as Owner
  participant W as awaaz-web
  participant A as awaaz-api
  participant K as Kafka
  participant P as AI Pipeline
  participant M as MongoDB
  participant R as Redis
  participant S as Socket.IO
  O->>W: Speak command (Big Mic)
  W->>A: POST /api/v1/voice/commands
  A->>M: Save VoiceCommand (understanding)
  A-->>K: voice.command.received (key=tenantId)
  K->>P: Consume -> STT -> Translate -> JSON -> Zod Validate
  P->>M: Update command (ready_to_confirm, expiresAt)
  P->>S: Emit command:status (ready_to_confirm)
  O->>W: Press Confirm
  W->>A: POST /commands/:id/confirm
  A-->>K: command.confirmed
  K->>M: Execute action + create Notification
  K->>R: Invalidate tenant dashboard summary
  K->>S: Notify customer & refresh owner summary
```

## 3. Data Model (ER Summary)
- **Business** (1) ──< **Customer**, **Product**, **Invoice**, **Payment**, **Reminder**, **VoiceCommand** (all isolated by `tenantId`)
- **Invoice** unique index: `{ tenantId: 1, invoiceNumber: 1 }`
- **Customer** unique index: `{ tenantId: 1, phone: 1 }`
- **ProcessedEvent** unique index: `{ eventId: 1 }` (Kafka idempotency)
- **OtpCode** / **RefreshToken** TTL indexes: `{ expiresAt: 1 }` (`expireAfterSeconds: 0`)

## 4. Kafka Topics & Consumer Groups
| Topic | Key | Purpose |
|---|---|---|
| `voice.command.received` | `tenantId` | Raw voice command uploaded |
| `command.interpreted` | `tenantId` | AI pipeline finished & validated |
| `command.confirmed` | `tenantId` | Owner confirmed action |
| `domain.events` | `tenantId` | `invoice.created`, `payment.recorded`, etc. |
| `awaaz.events.dlq` | `tenantId` | Dead-letter queue after 3 failed retries |

Consumer groups: `awaaz-pipeline-worker`, `awaaz-executor-worker`, `awaaz-notification-worker`, `awaaz-audit-worker`.
