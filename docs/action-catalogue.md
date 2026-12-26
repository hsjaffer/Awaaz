# Action Catalogue (Strict Zod Schemas)

Every action produced by the AI pipeline must pass strict validation in `awaaz-api/src/ai/actionCatalogue.js`. Model output is **never** executed directly.

| Action Type | Icon | Parameters | Effect |
|---|---|---|---|
| `CREATE_INVOICE` | 🧾 | `customerName`, `customerId?`, `amount > 0`, `item`, `quantity` | Creates unique tenant invoice (`INV-XXXX`) + notifies customer |
| `RECORD_PAYMENT` | 💰 | `customerName`, `customerId?`, `amount > 0`, `method` | Records payment + updates invoice status (`unpaid` → `partly_paid` → `paid`) |
| `APPLY_DISCOUNT` | 🏷️ | `customerName`, `customerId?`, `amount > 0` | Reduces customer's latest invoice + recomputes status |
| `UPDATE_STOCK` | 📦 | `item`, `quantity`, `unitPrice`, `unit` | Upserts product inventory & price |
| `CREATE_CUSTOMER` | 👤 | `name`, `phone` | Adds customer (unique per business) |
| `SEND_REMINDER` | 🔔 | `customerName`, `customerId?`, `message?` | Sends in-app payment reminder notification |
| `QUERY_TODAY_SALES` | 📊 | none | Returns today's sales total & invoice count |
| `QUERY_PENDING_DUES` | ⏳ | none | Returns unpaid dues grouped by customer |
| `QUERY_BEST_CUSTOMER` | 🏆 | none | Returns highest-spending customer |

Unsupported requests return `status: "unsupported"`, respond honestly in the owner's language ("I cannot do this yet"), and log to `AuditLog`.
