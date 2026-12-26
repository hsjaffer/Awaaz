# AI Models, Licences & Per-Language Evaluation

## Free & Open-Source Stack (Zero Paid Services!)
| Stage | `AI_MODE=groq` (Active Free Tier — Zero Download!) | `AI_MODE=ollama` (Local) | `AI_MODE=mock` (Offline Fallback) | Licence |
|---|---|---|---|---|
| (a) Speech-to-Text | `whisper-large-v3-turbo` (Groq free tier) | `whisper` / HF free tier | `mock-stt` / Browser STT | MIT |
| (b) Translation | `qwen/qwen3.8-27b` (Groq free tier) | `qwen2.5:3b` (Ollama) | `mockParser.js` | Apache-2.0 |
| (c) Intent JSON | `qwen/qwen3.8-27b` (JSON mode) | `qwen2.5:3b` (`format: "json"`) | `mockParser.js` | Apache-2.0 |
| (d) Validation | **Zod 3** strict discriminated union | **Zod 3** | **Zod 3** | MIT |

## Supported Languages (12 Total — All 6 Required Pakistani Languages + 6 Bonus!)
Urdu (`ur`), Punjabi (`pa`), Pashto (`ps`), Balochi (`bal`), Sindhi (`sd`), Saraiki (`skr`), Hindko (`hnd`), English (`en`), Roman Urdu (`rur`), Hindi (`hi`), Arabic (`ar`), Persian (`fa`).

Run `npm run eval:ai` inside `awaaz-api/` to test the pipeline across all languages.
