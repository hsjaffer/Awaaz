# Easy Viva Preparation Guide (Roman Urdu + English)

1. **Multi-tenancy kaise enforce ki hai?**
   - Har business ka apna `tenantId` hai. Ye `AsyncLocalStorage` (`src/tenancy/context.js`) aur Mongoose plugin (`src/tenancy/tenantPlugin.js`) se **ek jagah** enforce hota hai.
   - `tenantId` sirf verified JWT se aata hai, client header (`x-tenant-id`) ignore hota hai. Agar context na ho to query fail closed (error throw) karti hai.

2. **AI hallucination ya galat command se kaise bachaya?**
   - 4-stage pipeline hai: STT → Translate → Understand JSON → Strict Zod Validation (`actionCatalogue.js`).
   - Model output kabhi directly execute nahi hota. Sirf validated catalogue actions **Owner Confirmation** ke baad hi chalti hain.

3. **Kafka band ho jaye to kya hota hai?**
   - Sirf voice command submission `503 KAFKA_UNAVAILABLE` deti hai, baqi poori API chalti rehti hai. Local testing ke liye `KAFKA_ENABLED=false` par inline mode chalta hai.

4. **Redis band ho jaye to kya hota hai?**
   - `disableOfflineQueue: true` aur 200ms timeout ki wajah se requests hang nahi hotin, automatically MongoDB se data serve hota hai.

5. **OTP aur Refresh Token security?**
   - OTP 6-digit hai, SHA-256 hash ke sath save hota hai, 5 minute mein expire hota hai, max 5 attempts allowed hain, aur rate limited hai.
   - Refresh tokens `httpOnly` cookie mein jaate hain, rotate hote hain, aur reuse detection poori token family revoke kar deti hai.
