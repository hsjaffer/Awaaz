# Security Design, Threat Table & Audio Retention Policy

## Threat Table
| Threat | Mitigation in Code |
|---|---|
| Cross-tenant data leak (IDOR) | Single `tenantPlugin.js` via `AsyncLocalStorage`, fails closed if missing, tenant ONLY from verified JWT |
| Forged tenant header (`x-tenant-id`) | Completely ignored in `src/middleware/auth.js` |
| OTP brute force | SHA-256 hashed 6-digit OTP, 5-minute TTL, max 5 attempts, `express-rate-limit` |
| Refresh token theft / replay | SHA-256 hashed tokens in httpOnly cookie, rotation + family reuse detection (`tokens.js`) |
| Prompt injection / hallucinated action | Strict Zod discriminated union + mandatory human confirmation + expiring pending actions |
| NoSQL injection | `mongoose.set('sanitizeFilter', true)` + Zod input validation + regex escaping |
| Missing security headers / XSS | Helmet + strict CSP (`script-src 'self'`, `script-src-attr 'none'`), React auto-escaping |
| Audio abuse / DoS | Multer MIME allowlist + 5 MB size cap + 30 s client recording limit |
| PII in logs | Pino redaction + `maskPhone()` helper masks phone numbers everywhere |

## Audio Retention Policy (Implemented)
Raw uploaded audio files are stored temporarily in `awaaz-api/uploads/` strictly for Stage (a) speech-to-text processing. Immediately after transcription completes (or fails), `deleteAudioFile()` removes the raw file from disk when `AUDIO_DELETE_AFTER_PROCESS=true` (default). Only the anonymized transcript and structured action metadata are retained in MongoDB.

## OWASP ZAP Baseline Scan Command
```bash
docker run --rm -v "$(pwd):/zap/wrk:rw" -t ghcr.io/zaproxy/zaproxy:stable \
  zap-baseline.py -t http://host.docker.internal:3000 -r zap-after.html
```
