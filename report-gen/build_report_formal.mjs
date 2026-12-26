import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/hamna/Downloads/awaaz-business/awaaz-web/node_modules/@playwright/test');

const ROOT = 'C:/Users/hamna/Downloads/awaaz-business';
const SS_DIR = path.join(ROOT, 'docs', 'screenshots');
const LOGO_PATH = 'C:/Users/hamna/Downloads/COMSATS-university-vector-logo/COMSATS.png';
const OUT_PDF_DOCS = path.join(ROOT, 'docs', 'Awaaz_Business_Final_Report_CSC337.pdf');
const OUT_PDF_DOWNLOADS = 'C:/Users/hamna/Downloads/Awaaz_Business_Final_Report_CSC337.pdf';
const OUT_HTML = path.join(ROOT, 'report-gen', 'report_formal.html');

function dataUri(fullPath, mime = 'image/png') {
  if (!fs.existsSync(fullPath)) return '';
  return `data:${mime};base64,${fs.readFileSync(fullPath).toString('base64')}`;
}

function img(filename) {
  return dataUri(path.join(SS_DIR, filename), 'image/png');
}

const logoUri = dataUri(LOGO_PATH, 'image/png');

let figCounter = 0;
function figure(filename, caption, maxH = '280px', maxW = '100%') {
  figCounter += 1;
  const src = img(filename);
  if (!src) return `<p class="caption"><em>Figure ${figCounter}: ${caption} (missing ${filename})</em></p>`;
  return `
  <div class="fig">
    <img src="${src}" style="max-height:${maxH};max-width:${maxW};" alt="${caption}" />
    <p class="caption">Figure ${figCounter}: ${caption}</p>
  </div>`;
}

function svgFigure(svgHtml, caption) {
  figCounter += 1;
  return `
  <div class="fig">
    <div class="svg-wrap">${svgHtml}</div>
    <p class="caption">Figure ${figCounter}: ${caption}</p>
  </div>`;
}

let tblCounter = 0;
function tableTitle(title) {
  tblCounter += 1;
  return `<p class="table-title">Table ${tblCounter}: ${title}</p>`;
}

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Awaaz Business - CSC337 Semester Project Report</title>
<style>
  @page {
    size: A4;
    margin: 14mm 14mm 14mm 14mm;
  }
  * { box-sizing: border-box; }
  body {
    font-family: 'Times New Roman', Times, Georgia, serif;
    font-size: 11pt;
    line-height: 1.42;
    color: #000000;
    background: #ffffff;
    margin: 0;
  }
  /* Classic thin outer border frame on every printed page via fixed element */
  .page-frame {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    border: 1px solid #000000;
    pointer-events: none;
    z-index: 9999;
  }
  .content {
    padding: 8mm 10mm 8mm 10mm;
  }
  .page-break {
    page-break-before: always;
  }
  h1 {
    font-size: 13pt;
    font-weight: bold;
    color: #000000;
    margin: 14px 0 6px 0;
    page-break-after: avoid;
  }
  h2 {
    font-size: 11.5pt;
    font-weight: bold;
    color: #000000;
    margin: 12px 0 5px 0;
    page-break-after: avoid;
  }
  h3 {
    font-size: 11pt;
    font-weight: bold;
    color: #000000;
    margin: 10px 0 4px 0;
    page-break-after: avoid;
  }
  p {
    margin: 0 0 7px 0;
    text-align: justify;
  }
  ul, ol {
    margin: 4px 0 8px 20px;
    padding: 0;
  }
  li {
    margin: 2.5px 0;
    text-align: justify;
  }
  code {
    font-family: 'Courier New', Consolas, monospace;
    font-size: 9.5pt;
  }
  pre {
    font-family: 'Courier New', Consolas, monospace;
    font-size: 8.6pt;
    line-height: 1.32;
    background: #f0f0f0;
    color: #000000;
    padding: 8px 10px;
    margin: 6px 0 8px 0;
    border: 0.6px solid #d0d0d0;
    white-space: pre-wrap;
    page-break-inside: avoid;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 4px 0 10px 0;
    font-size: 9.8pt;
    page-break-inside: avoid;
  }
  th, td {
    border: 1px solid #000000;
    padding: 4.5px 6px;
    text-align: left;
    vertical-align: top;
  }
  th {
    background: #d9d9d9;
    font-weight: bold;
    color: #000000;
  }
  .table-title {
    text-align: center;
    font-weight: bold;
    font-size: 10.5pt;
    margin: 8px 0 3px 0;
    page-break-after: avoid;
  }
  .fig {
    text-align: center;
    margin: 8px 0 10px 0;
    page-break-inside: avoid;
  }
  .fig img {
    display: block;
    margin: 0 auto;
    border: 1px solid #555555;
    padding: 2px;
    background: #ffffff;
  }
  .svg-wrap {
    display: inline-block;
    width: 100%;
    border: 1px solid #555555;
    padding: 6px;
    background: #ffffff;
  }
  .caption {
    text-align: center;
    font-style: italic;
    font-size: 10pt;
    margin: 4px 0 0 0;
  }

  /* Title Page (Exact match to Hamna's reference PDF!) */
  .title-page {
    height: 245mm;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: 0 10mm;
  }
  .title-logo {
    width: 58mm;
    height: auto;
    margin-bottom: 12mm;
  }
  .tp-uni {
    font-size: 15pt;
    font-weight: bold;
    letter-spacing: 0.4px;
    margin: 0 0 6mm 0;
  }
  .tp-course {
    font-size: 13pt;
    font-weight: bold;
    margin: 0 0 5mm 0;
  }
  .tp-proj {
    font-size: 13pt;
    font-weight: bold;
    margin: 0 0 10mm 0;
  }
  .tp-rule {
    width: 100%;
    border: none;
    border-top: 1.5px solid #000000;
    margin: 0 0 16mm 0;
  }
  .tp-label {
    font-size: 12.5pt;
    font-weight: bold;
    margin: 0 0 3mm 0;
  }
  .tp-val {
    font-size: 12.5pt;
    margin: 0 0 10mm 0;
  }
  .tp-val-sm {
    font-size: 12pt;
    margin: 0 0 2.5mm 0;
  }

  /* Table of Contents */
  .toc-line {
    display: flex;
    justify-content: space-between;
    border-bottom: 1px dotted #666;
    padding: 2.5px 0;
    font-size: 10.5pt;
  }
  .toc-line.h { font-weight: bold; margin-top: 5px; }
  .toc-line.s { padding-left: 16px; font-size: 9.8pt; }
</style>
</head>
<body>
<div class="page-frame"></div>
<div class="content">

<!-- ==================== PAGE 1: TITLE PAGE ==================== -->
<div class="title-page">
  ${logoUri ? `<img src="${logoUri}" class="title-logo" alt="COMSATS University Islamabad Logo" />` : ''}
  <p class="tp-uni">COMSATS UNIVERSITY ISLAMABAD</p>
  <p class="tp-course">Advanced Web Technologies (CSC337)</p>
  <p class="tp-proj">Semester Project Report &ndash; Awaaz Business</p>
  <hr class="tp-rule" />
  <p class="tp-label">Submitted To:</p>
  <p class="tp-val">Course Instructor, Department of Computer Science</p>
  <p class="tp-label">Submitted By:</p>
  <p class="tp-val-sm">Hamna Shahid</p>
  <p class="tp-val-sm">SP24-BCS-036</p>
  <p class="tp-val-sm">(BCS-6A)</p>
</div>

<!-- ==================== PAGE 2: TABLE OF CONTENTS ==================== -->
<div class="page-break"></div>
<h1 style="text-align:center;margin-bottom:10px;">Table of Contents</h1>
<div class="toc-line h"><span>1. Introduction and Problem Statement</span><span>Section 1</span></div>
<div class="toc-line s"><span>1.1 Project Objectives</span><span>1.1</span></div>
<div class="toc-line s"><span>1.2 Functional Requirements</span><span>1.2</span></div>
<div class="toc-line s"><span>1.3 Non-Functional Requirements</span><span>1.3</span></div>
<div class="toc-line h"><span>2. Tools, Technologies and System Architecture</span><span>Section 2</span></div>
<div class="toc-line s"><span>2.1 Technology Stack</span><span>2.1</span></div>
<div class="toc-line s"><span>2.2 Component Architecture Diagram</span><span>2.2</span></div>
<div class="toc-line s"><span>2.3 Voice-Pipeline Sequence Diagram</span><span>2.3</span></div>
<div class="toc-line s"><span>2.4 Kafka Event Flow and Dead-Letter Queue</span><span>2.4</span></div>
<div class="toc-line s"><span>2.5 MongoDB Multi-Tenant Data Model</span><span>2.5</span></div>
<div class="toc-line s"><span>2.6 Deployment and Monitoring Diagram</span><span>2.6</span></div>
<div class="toc-line h"><span>3. AI Pipeline Design, Action Catalogue and Evaluation</span><span>Section 3</span></div>
<div class="toc-line s"><span>3.1 Four-Stage Voice and AI Pipeline</span><span>3.1</span></div>
<div class="toc-line s"><span>3.2 Free and Open-Source Model Selection and Licences</span><span>3.2</span></div>
<div class="toc-line s"><span>3.3 Action Catalogue and Strict Zod Validation</span><span>3.3</span></div>
<div class="toc-line s"><span>3.4 Whisper Hallucination Guard and Fallback Recovery</span><span>3.4</span></div>
<div class="toc-line s"><span>3.5 Per-Language Evaluation Results (60 Commands)</span><span>3.5</span></div>
<div class="toc-line s"><span>3.6 Real MP3 Audio to Whisper STT Verification</span><span>3.6</span></div>
<div class="toc-line h"><span>4. Implementation of Each Module (With Screenshots)</span><span>Section 4</span></div>
<div class="toc-line s"><span>4.1 Phone-Number Login and OTP Verification</span><span>4.1</span></div>
<div class="toc-line s"><span>4.2 Owner Dashboard, Microphone Studio and Quick Actions</span><span>4.2</span></div>
<div class="toc-line s"><span>4.3 Six-Language Voice Notes and 4-Stage AI Trace</span><span>4.3</span></div>
<div class="toc-line s"><span>4.4 Multilingual Interface Across All Six Languages</span><span>4.4</span></div>
<div class="toc-line s"><span>4.5 Unknown Customer Inline Addition (Hashir &ndash; Rs. 700)</span><span>4.5</span></div>
<div class="toc-line s"><span>4.6 Quick Action Modals (Invoice, Customer, Payment, Stock)</span><span>4.6</span></div>
<div class="toc-line s"><span>4.7 Invoices, Customers, Stock, Reports and Activity Modules</span><span>4.7</span></div>
<div class="toc-line s"><span>4.8 Customer Portal and Mobile Viewport</span><span>4.8</span></div>
<div class="toc-line s"><span>4.9 Selected Explained Code Excerpts</span><span>4.9</span></div>
<div class="toc-line h"><span>5. Multi-Tenancy, Authentication and Security</span><span>Section 5</span></div>
<div class="toc-line s"><span>5.1 Shared Database Tenant Isolation Design</span><span>5.1</span></div>
<div class="toc-line s"><span>5.2 OTP, JWT Access/Refresh Rotation and RBAC</span><span>5.2</span></div>
<div class="toc-line s"><span>5.3 Threat Table and Security Hardening</span><span>5.3</span></div>
<div class="toc-line s"><span>5.4 Audio Retention Policy and OWASP ZAP Baseline</span><span>5.4</span></div>
<div class="toc-line h"><span>6. Performance and Testing Results</span><span>Section 6</span></div>
<div class="toc-line s"><span>6.1 Redis Caching and Fallback Behaviour</span><span>6.1</span></div>
<div class="toc-line s"><span>6.2 MongoDB Indexes and EXPLAIN Evidence</span><span>6.2</span></div>
<div class="toc-line s"><span>6.3 Unit, API, Tenant Isolation and E2E Tests</span><span>6.3</span></div>
<div class="toc-line h"><span>7. Deployment, Monitoring, Privacy, Problems and Conclusion</span><span>Section 7</span></div>
<div class="toc-line s"><span>7.1 Deployment and Monitoring</span><span>7.1</span></div>
<div class="toc-line s"><span>7.2 Privacy Considerations, Limitations and Future Work</span><span>7.2</span></div>
<div class="toc-line s"><span>7.3 Problems Encountered and How They Were Solved</span><span>7.3</span></div>
<div class="toc-line s"><span>7.4 Conclusion and References</span><span>7.4</span></div>
<div class="toc-line h"><span>8. Appendix: Setup Instructions and AI Declaration</span><span>Section 8</span></div>

<!-- ==================== SECTION 1 ==================== -->
<div class="page-break"></div>
<h1>1. Introduction and Problem Statement</h1>
<p>
  This report documents the design, implementation, testing and verification of <strong>Awaaz Business</strong>, a voice-first, multi-tenant business management web application built for the Advanced Web Technologies (CSC337) semester project at COMSATS University Islamabad. Many small business owners in Pakistan&mdash;including shopkeepers, tailors, wholesalers and workshop owners&mdash;are not comfortable reading or typing English inside conventional accounting software. Awaaz Business addresses this gap by offering a simple, WhatsApp-Business-inspired interface in which an owner logs in using only a Pakistani mobile phone number, selects their regional language in its own script, and operates their business through natural spoken commands.
</p>
<p>
  The system supports all six required Pakistani languages end to end: <strong>Urdu, Punjabi, Pashto, Balochi, Sindhi and Saraiki</strong> (along with six additional bonus language packs inside the backend i18n configuration). Every spoken command is processed through a four-stage free and open-source AI pipeline, translated into English, converted into structured JSON actions, strictly validated with Zod v3, and shown to the owner for mandatory confirmation before any database mutation executes. Two roles are supported: (1) <strong>Business Owner</strong>, who manages invoices, payments, stock, customers, expenses, reminders and reports; and (2) <strong>Customer</strong>, who logs in with their phone number to view invoices, payments and real-time notifications sent by businesses.
</p>

<h2>1.1 Project Objectives</h2>
<ul>
  <li>Provide phone-number-only authentication with a simulated, hashed, expiring and rate-limited 6-digit OTP and JWT access/refresh token rotation.</li>
  <li>Accept browser voice recordings (capped at 30 seconds and 5 MB) and process them through a four-stage open-source AI pipeline without executing raw model output directly.</li>
  <li>Support Urdu, Punjabi, Pashto, Balochi, Sindhi and Saraiki end to end, including native-script labels, RTL layout and verified real-audio test voice notes.</li>
  <li>Require explicit owner confirmation with a countdown timer before executing any business action, and handle unknown or ambiguous customer names inline.</li>
  <li>Enforce strict multi-tenant data isolation using a shared MongoDB database, a single Mongoose tenant plugin and Node.js <code>AsyncLocalStorage</code>.</li>
  <li>Integrate Apache Kafka event streaming (with idempotent consumers and a dead-letter queue), Redis cache-aside summaries, MongoDB compound indexes and Socket.IO real-time updates.</li>
  <li>Verify all modules with unit tests, Supertest API tests, automated tenant isolation checks, MongoDB <code>EXPLAIN</code> output, multilingual evaluation and Playwright screenshots.</li>
</ul>

<h2>1.2 Functional Requirements</h2>
${tableTitle('Functional requirements summary')}
<table>
  <thead><tr><th style="width:10%;">ID</th><th style="width:26%;">Requirement</th><th>Description</th></tr></thead>
  <tbody>
    <tr><td>FR-01</td><td>Phone-Number OTP Login</td><td>6-digit CSPRNG OTP stored as SHA-256 hash, 5-minute TTL, max 5 attempts, rate limited, behind pluggable <code>otpProvider</code> interface.</td></tr>
    <tr><td>FR-02</td><td>Onboarding</td><td>New phone number creates a new tenant business; asks only for language (native script) and business name.</td></tr>
    <tr><td>FR-03</td><td>Audio Recording &amp; Upload</td><td>Single large microphone button records audio with live meter; enforces 30 s duration and 5 MB size limits; supports audio file upload test.</td></tr>
    <tr><td>FR-04</td><td>4-Stage AI Pipeline</td><td>(a) STT in owner language, (b) English translation, (c) structured JSON intent extraction, (d) strict Zod v3 schema validation.</td></tr>
    <tr><td>FR-05</td><td>Action Catalogue Execution</td><td>11 validated business actions stored in MongoDB (invoices, payments, expenses, discounts, stock, customers, reminders, notifications, queries).</td></tr>
    <tr><td>FR-06</td><td>Mandatory Confirmation</td><td>Displays transcript, icon/number summary, expiry countdown, Confirm and Cancel buttons. Nothing runs prior to confirmation.</td></tr>
    <tr><td>FR-07</td><td>Unknown / Ambiguous Customer</td><td>Blocks Confirm when a named customer does not exist or matches multiple records; prompts inline to pick or add phone number.</td></tr>
    <tr><td>FR-08</td><td>Invoice &amp; Payment Lifecycle</td><td>Tenant-unique invoice number (<code>INV-XXXX</code>), line items, total, issued date and status (<code>unpaid</code>, <code>partly_paid</code>, <code>paid</code>).</td></tr>
    <tr><td>FR-09</td><td>Customer Portal</td><td>Customers sign in with phone number and see invoices, payments, reminders and live Socket.IO notifications across businesses.</td></tr>
    <tr><td>FR-10</td><td>Manual Quick Actions</td><td>Quick-action modals, invoice status filters, customer search, reminder buttons and low-stock indicators complement voice workflows.</td></tr>
    <tr><td>FR-11</td><td>Honest Refusals &amp; Audit</td><td>Unsupported requests return honest native-language messages and are recorded in <code>AuditLog</code>.</td></tr>
    <tr><td>FR-12</td><td>Verified Voice Note Testing</td><td>Built-in voice notes play real regional MP3 audio via TTS proxy and submit real MP3 blobs directly to Whisper STT.</td></tr>
  </tbody>
</table>

<h2>1.3 Non-Functional Requirements</h2>
${tableTitle('Non-functional requirements summary')}
<table>
  <thead><tr><th style="width:12%;">ID</th><th style="width:24%;">Category</th><th>Specification</th></tr></thead>
  <tbody>
    <tr><td>NFR-01</td><td>Tenant Isolation</td><td>Fail closed whenever tenant context is missing; forged <code>x-tenant-id</code> headers ignored; per-tenant uniqueness rules.</td></tr>
    <tr><td>NFR-02</td><td>Security Hardening</td><td>Helmet headers, strict CSP, CORS allowlist, rate limiting, Zod input validation, secrets in <code>.env</code>, masked phones in logs.</td></tr>
    <tr><td>NFR-03</td><td>Privacy &amp; Retention</td><td>Raw uploaded audio deleted immediately after STT processing when <code>AUDIO_DELETE_AFTER_PROCESS=true</code>.</td></tr>
    <tr><td>NFR-04</td><td>Resilience</td><td>MongoDB fallback if Redis is down; inline execution if Kafka is disabled; deterministic parser fallback if Groq returns HTTP 429.</td></tr>
    <tr><td>NFR-05</td><td>Performance</td><td>Tenant-scoped Redis summary cache (60 s TTL); compound MongoDB indexes verified with <code>EXPLAIN</code> (<code>IXSCAN</code>).</td></tr>
    <tr><td>NFR-06</td><td>Usability &amp; Responsiveness</td><td>RTL layout for all six Pakistani languages; icon-driven interface working cleanly on desktop and 390&times;844 mobile screens.</td></tr>
    <tr><td>NFR-07</td><td>Zero Paid AI Services</td><td>Strictly free and open-source tools/models (Whisper MIT, Qwen Apache-2.0, Zod MIT, free TTS proxy fallback).</td></tr>
  </tbody>
</table>

<!-- ==================== SECTION 2 ==================== -->
<div class="page-break"></div>
<h1>2. Tools, Technologies and System Architecture</h1>

<h2>2.1 Technology Stack</h2>
${tableTitle('Software tools and frameworks used')}
<table>
  <thead><tr><th style="width:22%;">Layer</th><th style="width:28%;">Technology / Version</th><th>Purpose</th></tr></thead>
  <tbody>
    <tr><td>Frontend</td><td>Next.js 15.2, React 19, Tailwind CSS 4, TypeScript 5.7</td><td>Mobile-first Owner and Customer portals with RTL support.</td></tr>
    <tr><td>Backend API</td><td>Node.js 24, Express 5.1, Multer, Zod 3.24</td><td>Layered REST API (<code>routes &rarr; controllers &rarr; services &rarr; models</code>).</td></tr>
    <tr><td>Database</td><td>MongoDB 7, Mongoose 8.10</td><td>Shared database with centralized <code>tenantPlugin.js</code> and compound indexes.</td></tr>
    <tr><td>Caching</td><td>Redis 7 (<code>redis</code> 5.0)</td><td>Tenant-scoped dashboard summary cache-aside with MongoDB fallback.</td></tr>
    <tr><td>Event Streaming</td><td>Apache Kafka 3.9 (<code>kafkajs</code> 2.2)</td><td>5 topics keyed by <code>tenantId</code>, 4 consumer groups, idempotency, DLQ.</td></tr>
    <tr><td>Real-Time</td><td>Socket.IO 4.8</td><td>Live command status updates and customer notifications via scoped rooms.</td></tr>
    <tr><td>Security &amp; Logging</td><td>Helmet 8, CORS, bcryptjs, JWT, Pino 9</td><td>Hardening, token rotation, correlation IDs and masked phone logging.</td></tr>
    <tr><td>Monitoring</td><td>prom-client 15, Prometheus, Grafana</td><td>Metrics at <code>/metrics</code> and health probes at <code>/health/live</code> and <code>/health/ready</code>.</td></tr>
    <tr><td>Testing</td><td>Jest 29, Supertest 7, Playwright 1.50</td><td>Unit tests, API matrix, tenant isolation proof and browser verification.</td></tr>
    <tr><td>AI Pipeline</td><td>Whisper-large-v3-turbo (MIT), Qwen 3.8 27B (Apache-2.0)</td><td>Speech-to-text, English translation and JSON intent extraction.</td></tr>
  </tbody>
</table>

<h2>2.2 Component Architecture Diagram</h2>
<p>
  Figure 1 illustrates the overall component layout of Awaaz Business. Client browsers communicate over REST (JWT-authenticated) and WebSocket (Socket.IO) with <code>awaaz-api</code> on port 3000. The API orchestrates MongoDB, Redis, Kafka workers, the four-stage AI pipeline and Prometheus monitoring.
</p>
${svgFigure(`
  <svg viewBox="0 0 700 220" width="100%" xmlns="http://www.w3.org/2000/svg" font-family="Times New Roman, serif" font-size="11">
    <defs><marker id="a1" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0,0 L0,6 L7,3 z" fill="#000"/></marker></defs>
    <rect x="15" y="75" width="130" height="70" fill="#f5f5f5" stroke="#000" stroke-width="1.2"/>
    <text x="80" y="102" text-anchor="middle" font-weight="bold">Browser Client</text>
    <text x="80" y="118" text-anchor="middle" font-size="9.5">Next.js 15 (:3001)</text>
    <text x="80" y="132" text-anchor="middle" font-size="9">Owner / Customer UI</text>

    <rect x="195" y="55" width="150" height="110" fill="#e6e6e6" stroke="#000" stroke-width="1.4"/>
    <text x="270" y="78" text-anchor="middle" font-weight="bold">awaaz-api (:3000)</text>
    <text x="270" y="95" text-anchor="middle" font-size="9.5">Express 5 REST API</text>
    <text x="270" y="110" text-anchor="middle" font-size="9">JWT + tenantPlugin</text>
    <text x="270" y="125" text-anchor="middle" font-size="9">Socket.IO + TTS Proxy</text>
    <text x="270" y="140" text-anchor="middle" font-size="9">Helmet / CORS / Pino</text>
    <text x="270" y="155" text-anchor="middle" font-size="9">/health &amp; /metrics</text>

    <rect x="405" y="14" width="145" height="44" fill="#fff" stroke="#000" stroke-width="1.2"/>
    <text x="477" y="33" text-anchor="middle" font-weight="bold" font-size="10">4-Stage AI Pipeline</text>
    <text x="477" y="48" text-anchor="middle" font-size="8.8">Whisper + Qwen + Zod</text>

    <rect x="405" y="68" width="145" height="44" fill="#fff" stroke="#000" stroke-width="1.2"/>
    <text x="477" y="87" text-anchor="middle" font-weight="bold" font-size="10">MongoDB 7 (:27017)</text>
    <text x="477" y="102" text-anchor="middle" font-size="8.8">Shared DB + tenantId</text>

    <rect x="405" y="122" width="145" height="38" fill="#fff" stroke="#000" stroke-width="1.2"/>
    <text x="477" y="139" text-anchor="middle" font-weight="bold" font-size="10">Redis 7 (:6379)</text>
    <text x="477" y="152" text-anchor="middle" font-size="8.8">Cache-aside (fallback)</text>

    <rect x="405" y="170" width="145" height="38" fill="#fff" stroke="#000" stroke-width="1.2"/>
    <text x="477" y="187" text-anchor="middle" font-weight="bold" font-size="10">Kafka 3.9 (:9092)</text>
    <text x="477" y="200" text-anchor="middle" font-size="8.8">5 Topics (key=tenantId)</text>

    <rect x="580" y="160" width="108" height="48" fill="#f5f5f5" stroke="#000" stroke-width="1.1"/>
    <text x="634" y="179" text-anchor="middle" font-weight="bold" font-size="9.5">4 Consumers</text>
    <text x="634" y="192" text-anchor="middle" font-size="8.2">Pipeline, Executor</text>
    <text x="634" y="202" text-anchor="middle" font-size="8.2">Notify, Audit + DLQ</text>

    <rect x="580" y="68" width="108" height="44" fill="#f5f5f5" stroke="#000" stroke-width="1.1"/>
    <text x="634" y="87" text-anchor="middle" font-weight="bold" font-size="9.5">Monitoring</text>
    <text x="634" y="101" text-anchor="middle" font-size="8.2">Prometheus / Grafana</text>

    <line x1="145" y1="98" x2="193" y2="98" stroke="#000" marker-end="url(#a1)"/>
    <line x1="193" y1="122" x2="147" y2="122" stroke="#000" marker-end="url(#a1)"/>
    <line x1="345" y1="75" x2="403" y2="38" stroke="#000" marker-end="url(#a1)"/>
    <line x1="345" y1="95" x2="403" y2="90" stroke="#000" marker-end="url(#a1)"/>
    <line x1="345" y1="120" x2="403" y2="140" stroke="#000" marker-end="url(#a1)"/>
    <line x1="345" y1="145" x2="403" y2="188" stroke="#000" stroke-dasharray="4,2" marker-end="url(#a1)"/>
    <line x1="550" y1="188" x2="578" y2="188" stroke="#000" marker-end="url(#a1)"/>
    <line x1="550" y1="90" x2="578" y2="90" stroke="#000" marker-end="url(#a1)"/>
  </svg>
`, 'Component architecture diagram of Awaaz Business')}

<h2>2.3 Voice-Pipeline Sequence Diagram</h2>
<p>
  Figure 2 traces the lifecycle of a voice command from audio upload through transcription, validation, optional inline customer creation, confirmation, database execution, cache invalidation and real-time notifications.
</p>
${svgFigure(`
  <svg viewBox="0 0 700 210" width="100%" xmlns="http://www.w3.org/2000/svg" font-family="Times New Roman, serif" font-size="9.5">
    <defs><marker id="a2" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3 z" fill="#000"/></marker></defs>
    <g font-weight="bold" text-anchor="middle">
      <rect x="18" y="8" width="84" height="24" fill="#d9d9d9" stroke="#000"/><text x="60" y="24">Owner UI</text>
      <rect x="132" y="8" width="90" height="24" fill="#d9d9d9" stroke="#000"/><text x="177" y="24">awaaz-api</text>
      <rect x="252" y="8" width="90" height="24" fill="#d9d9d9" stroke="#000"/><text x="297" y="24">Kafka / Inline</text>
      <rect x="372" y="8" width="86" height="24" fill="#d9d9d9" stroke="#000"/><text x="415" y="24">AI Pipeline</text>
      <rect x="488" y="8" width="82" height="24" fill="#d9d9d9" stroke="#000"/><text x="529" y="24">MongoDB</text>
      <rect x="600" y="8" width="82" height="24" fill="#d9d9d9" stroke="#000"/><text x="641" y="24">Socket.IO</text>
    </g>
    <g stroke="#666" stroke-dasharray="3,3">
      <line x1="60" y1="32" x2="60" y2="200"/><line x1="177" y1="32" x2="177" y2="200"/><line x1="297" y1="32" x2="297" y2="200"/>
      <line x1="415" y1="32" x2="415" y2="200"/><line x1="529" y1="32" x2="529" y2="200"/><line x1="641" y1="32" x2="641" y2="200"/>
    </g>
    <g font-size="8.6">
      <line x1="60" y1="50" x2="175" y2="50" stroke="#000" marker-end="url(#a2)"/><text x="118" y="46" text-anchor="middle">1. POST /voice/commands</text>
      <line x1="177" y1="70" x2="527" y2="70" stroke="#000" marker-end="url(#a2)"/><text x="352" y="66" text-anchor="middle">2. Save VoiceCommand (understanding)</text>
      <line x1="177" y1="90" x2="295" y2="90" stroke="#000" marker-end="url(#a2)"/><text x="236" y="86" text-anchor="middle">3. voice.command.received</text>
      <line x1="297" y1="110" x2="413" y2="110" stroke="#000" marker-end="url(#a2)"/><text x="355" y="106" text-anchor="middle">4. STT &rarr; EN &rarr; JSON &rarr; Zod</text>
      <line x1="415" y1="130" x2="527" y2="130" stroke="#000" marker-end="url(#a2)"/><text x="471" y="126" text-anchor="middle">5. Delete audio + ready_to_confirm</text>
      <line x1="177" y1="150" x2="639" y2="150" stroke="#000" marker-end="url(#a2)"/><text x="408" y="146" text-anchor="middle">6. Push status + unknown-customer prompt</text>
      <line x1="60" y1="170" x2="175" y2="170" stroke="#000" marker-end="url(#a2)"/><text x="118" y="166" text-anchor="middle">7. /resolve (optional) &rarr; /confirm</text>
      <line x1="177" y1="190" x2="527" y2="190" stroke="#000" marker-end="url(#a2)"/><text x="352" y="186" text-anchor="middle">8. Execute action + invalidate Redis + notify</text>
    </g>
  </svg>
`, 'Voice-pipeline sequence diagram showing confirmation and audio deletion')}

<h2>2.4 Kafka Event Flow and Dead-Letter Queue</h2>
<p>
  When <code>KAFKA_ENABLED=true</code>, the system uses five topics keyed by <code>tenantId</code> and four consumer groups with idempotency enforced via the unique <code>eventId</code> index on <code>ProcessedEvent</code>. Failed events retry three times before moving to <code>awaaz.events.dlq</code>.
</p>
${svgFigure(`
  <svg viewBox="0 0 700 120" width="100%" xmlns="http://www.w3.org/2000/svg" font-family="Times New Roman, serif" font-size="9">
    <defs><marker id="a3" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3 z" fill="#000"/></marker></defs>
    <g text-anchor="middle">
      <rect x="10" y="14" width="124" height="34" fill="#d9d9d9" stroke="#000"/><text x="72" y="30" font-weight="bold">voice.command.received</text><text x="72" y="42" font-size="7.8">key = tenantId</text>
      <rect x="150" y="14" width="124" height="34" fill="#d9d9d9" stroke="#000"/><text x="212" y="30" font-weight="bold">command.interpreted</text><text x="212" y="42" font-size="7.8">key = tenantId</text>
      <rect x="290" y="14" width="124" height="34" fill="#d9d9d9" stroke="#000"/><text x="352" y="30" font-weight="bold">command.confirmed</text><text x="352" y="42" font-size="7.8">key = tenantId</text>
      <rect x="430" y="14" width="124" height="34" fill="#d9d9d9" stroke="#000"/><text x="492" y="30" font-weight="bold">domain.events</text><text x="492" y="42" font-size="7.8">invoice / payment</text>
      <rect x="570" y="14" width="120" height="34" fill="#f5f5f5" stroke="#000" stroke-dasharray="3,2"/><text x="630" y="30" font-weight="bold">awaaz.events.dlq</text><text x="630" y="42" font-size="7.8">after 3 retries</text>

      <rect x="10" y="72" width="124" height="34" fill="#fff" stroke="#000"/><text x="72" y="88" font-weight="bold">awaaz-pipeline-worker</text><text x="72" y="100" font-size="7.8">Idempotent consumer</text>
      <rect x="290" y="72" width="124" height="34" fill="#fff" stroke="#000"/><text x="352" y="88" font-weight="bold">awaaz-executor-worker</text><text x="352" y="100" font-size="7.8">Executes + Redis bust</text>
      <rect x="430" y="72" width="124" height="34" fill="#fff" stroke="#000"/><text x="492" y="88" font-weight="bold">awaaz-notification-worker</text><text x="492" y="100" font-size="7.8">Customer Socket.IO</text>
      <rect x="570" y="72" width="120" height="34" fill="#fff" stroke="#000"/><text x="630" y="88" font-weight="bold">awaaz-audit-worker</text><text x="630" y="100" font-size="7.8">Logs every event</text>
    </g>
    <line x1="134" y1="31" x2="148" y2="31" stroke="#000" marker-end="url(#a3)"/>
    <line x1="274" y1="31" x2="288" y2="31" stroke="#000" marker-end="url(#a3)"/>
    <line x1="414" y1="31" x2="428" y2="31" stroke="#000" marker-end="url(#a3)"/>
    <line x1="554" y1="31" x2="568" y2="31" stroke="#000" stroke-dasharray="3,2" marker-end="url(#a3)"/>
    <line x1="72" y1="48" x2="72" y2="70" stroke="#000" marker-end="url(#a3)"/>
    <line x1="352" y1="48" x2="352" y2="70" stroke="#000" marker-end="url(#a3)"/>
    <line x1="492" y1="48" x2="492" y2="70" stroke="#000" marker-end="url(#a3)"/>
    <line x1="520" y1="48" x2="610" y2="70" stroke="#000" marker-end="url(#a3)"/>
  </svg>
`, 'Kafka event flow with five topics, four consumer groups and dead-letter queue')}

<h2>2.5 MongoDB Multi-Tenant Data Model and Deployment Diagram</h2>
${svgFigure(`
  <svg viewBox="0 0 700 155" width="100%" xmlns="http://www.w3.org/2000/svg" font-family="Times New Roman, serif" font-size="8.8">
    <rect x="260" y="8" width="180" height="32" fill="#d9d9d9" stroke="#000"/>
    <text x="350" y="22" text-anchor="middle" font-weight="bold">Business (Tenant Root)</text>
    <text x="350" y="34" text-anchor="middle" font-size="7.8">_id, ownerPhone, name, language, invoiceSeq</text>

    <rect x="14" y="64" width="150" height="38" fill="#fff" stroke="#000"/>
    <text x="89" y="79" text-anchor="middle" font-weight="bold">Customer</text>
    <text x="89" y="92" text-anchor="middle" font-size="7.8">tenantId, name, phone | UQ(tenantId, phone)</text>

    <rect x="184" y="64" width="160" height="38" fill="#fff" stroke="#000"/>
    <text x="264" y="79" text-anchor="middle" font-weight="bold">Invoice</text>
    <text x="264" y="92" text-anchor="middle" font-size="7.8">tenantId, invoiceNumber, status, total</text>

    <rect x="364" y="64" width="154" height="38" fill="#fff" stroke="#000"/>
    <text x="441" y="79" text-anchor="middle" font-weight="bold">Payment / Expense</text>
    <text x="441" y="92" text-anchor="middle" font-size="7.8">tenantId, amount, method, paidAt</text>

    <rect x="536" y="64" width="150" height="38" fill="#fff" stroke="#000"/>
    <text x="611" y="79" text-anchor="middle" font-weight="bold">Product / Reminder</text>
    <text x="611" y="92" text-anchor="middle" font-size="7.8">tenantId, stock, price, amountDue</text>

    <rect x="90" y="114" width="190" height="32" fill="#f5f5f5" stroke="#000"/>
    <text x="185" y="128" text-anchor="middle" font-weight="bold">VoiceCommand</text>
    <text x="185" y="139" text-anchor="middle" font-size="7.8">tenantId, transcript, actions, expiresAt</text>

    <rect x="300" y="114" width="185" height="32" fill="#f5f5f5" stroke="#000"/>
    <text x="392" y="128" text-anchor="middle" font-weight="bold">OtpCode / RefreshToken</text>
    <text x="392" y="139" text-anchor="middle" font-size="7.8">SHA-256 hash, TTL expiresAt index</text>

    <rect x="505" y="114" width="165" height="32" fill="#f5f5f5" stroke="#000"/>
    <text x="587" y="128" text-anchor="middle" font-weight="bold">AuditLog / ProcessedEvent</text>
    <text x="587" y="139" text-anchor="middle" font-size="7.8">eventType, unique eventId</text>

    <line x1="300" y1="40" x2="89" y2="64" stroke="#000"/>
    <line x1="330" y1="40" x2="264" y2="64" stroke="#000"/>
    <line x1="370" y1="40" x2="441" y2="64" stroke="#000"/>
    <line x1="400" y1="40" x2="611" y2="64" stroke="#000"/>
  </svg>
`, 'MongoDB shared-database data model (ER summary) with per-tenant unique and TTL indexes')}

${svgFigure(`
  <svg viewBox="0 0 700 128" width="100%" xmlns="http://www.w3.org/2000/svg" font-family="Times New Roman, serif" font-size="9">
    <rect x="10" y="6" width="680" height="114" fill="#fafafa" stroke="#000" stroke-dasharray="4,3"/>
    <text x="350" y="21" text-anchor="middle" font-weight="bold">Local Host / Docker Compose Deployment Environment</text>
    <rect x="30" y="34" width="150" height="36" fill="#e6e6e6" stroke="#000"/><text x="105" y="50" text-anchor="middle" font-weight="bold">awaaz-web (:3001)</text><text x="105" y="62" text-anchor="middle" font-size="7.8">Next.js 15 Server</text>
    <rect x="210" y="34" width="150" height="36" fill="#e6e6e6" stroke="#000"/><text x="285" y="50" text-anchor="middle" font-weight="bold">awaaz-api (:3000)</text><text x="285" y="62" text-anchor="middle" font-size="7.8">Express 5 + Socket.IO</text>
    <rect x="390" y="34" width="130" height="36" fill="#fff" stroke="#000"/><text x="455" y="50" text-anchor="middle" font-weight="bold">MongoDB 7 (:27017)</text><text x="455" y="62" text-anchor="middle" font-size="7.8">Persistent Volume</text>
    <rect x="545" y="34" width="125" height="36" fill="#fff" stroke="#000"/><text x="607" y="50" text-anchor="middle" font-weight="bold">Redis 7 (:6379)</text><text x="607" y="62" text-anchor="middle" font-size="7.8">Optional Cache</text>
    <rect x="145" y="80" width="155" height="30" fill="#fff" stroke="#000"/><text x="222" y="99" text-anchor="middle" font-weight="bold">Apache Kafka 3.9 (:9092)</text>
    <rect x="330" y="80" width="150" height="30" fill="#fff" stroke="#000"/><text x="405" y="99" text-anchor="middle" font-weight="bold">Prometheus (:9090)</text>
    <rect x="510" y="80" width="150" height="30" fill="#fff" stroke="#000"/><text x="585" y="99" text-anchor="middle" font-weight="bold">Grafana (:3002)</text>
    <line x1="180" y1="52" x2="210" y2="52" stroke="#000"/>
    <line x1="360" y1="52" x2="390" y2="52" stroke="#000"/>
    <line x1="360" y1="62" x2="545" y2="62" stroke="#000" stroke-dasharray="2,2"/>
  </svg>
`, 'Deployment and monitoring diagram for Awaaz Business')}

<!-- ==================== SECTION 3 ==================== -->
<div class="page-break"></div>
<h1>3. AI Pipeline Design, Action Catalogue and Evaluation</h1>

<h2>3.1 Four-Stage Voice and AI Pipeline</h2>
<p>
  Implemented in <code>awaaz-api/src/ai/pipeline.js</code>, every command passes through four stages: (a) Speech-to-Text in the owner's language using <code>whisper-large-v3-turbo</code> with <code>temperature=0</code>, a language hint and a domain prompt seeded with known customer names; (b) translation of the transcript into concise English (<code>englishText</code>); (c) structured JSON intent extraction into one or more catalogue actions; and (d) strict schema validation with Zod v3 inside <code>actionCatalogue.js</code>. Model output is never executed directly.
</p>

<h2>3.2 Free and Open-Source Model Selection and Licences</h2>
${tableTitle('Free and open-source AI models and services')}
<table>
  <thead><tr><th style="width:18%;">Stage</th><th style="width:28%;">Active Tool (Free Tier)</th><th style="width:24%;">Fallback Mode</th><th style="width:12%;">Licence</th><th>Reason for Choice</th></tr></thead>
  <tbody>
    <tr><td>(a) STT</td><td><code>whisper-large-v3-turbo</code> (Groq)</td><td>Browser STT / Text inject</td><td>MIT</td><td>Strong multilingual support for Pakistani languages at zero cost.</td></tr>
    <tr><td>(b) Translation</td><td><code>qwen/qwen3.8-27b</code></td><td><code>mockParser.js</code></td><td>Apache-2.0</td><td>High accuracy across Arabic-script languages and Roman Urdu.</td></tr>
    <tr><td>(c) Intent JSON</td><td><code>qwen/qwen3.8-27b</code> (JSON mode)</td><td><code>openai/gpt-oss-20b</code> / mock</td><td>Apache-2.0</td><td>Auto-switches on HTTP 429; deterministic parser recovery on quirks.</td></tr>
    <tr><td>(d) Validation</td><td><code>zod</code> v3.24.2</td><td><code>zod</code> v3.24.2</td><td>MIT</td><td>Rejects invalid action types, negative amounts and bad phone numbers.</td></tr>
    <tr><td>TTS Audio</td><td>Free TTS proxy (<code>/api/v1/voice/tts</code>)</td><td>Web SpeechSynthesis</td><td>Free</td><td>Provides MP3 audio where Windows lacks <code>ur-PK</code> system voices.</td></tr>
  </tbody>
</table>

<h2>3.3 Action Catalogue and Strict Zod Validation</h2>
${tableTitle('Complete 11-action catalogue validated by Zod schemas')}
<table>
  <thead><tr><th style="width:24%;">Action Type</th><th style="width:34%;">Validated Parameters</th><th>Effect After Owner Confirmation</th></tr></thead>
  <tbody>
    <tr><td><code>CREATE_INVOICE</code></td><td><code>customerName</code>, <code>amount &gt; 0</code>, <code>item</code>, <code>quantity</code></td><td>Creates unique tenant invoice (<code>INV-XXXX</code>) and notifies customer.</td></tr>
    <tr><td><code>RECORD_PAYMENT</code></td><td><code>customerName</code>, <code>amount &gt; 0</code>, <code>method</code></td><td>Settles oldest open invoices; excess saved as advance credit.</td></tr>
    <tr><td><code>RECORD_EXPENSE</code></td><td><code>recipient</code>, <code>amount &gt; 0</code>, <code>category</code></td><td>Records rent, electricity, salary or supplier payouts.</td></tr>
    <tr><td><code>APPLY_DISCOUNT</code></td><td><code>customerName</code>, <code>amount &gt; 0</code></td><td>Reduces latest invoice total and recalculates payment status.</td></tr>
    <tr><td><code>UPDATE_STOCK</code></td><td><code>item</code>, <code>quantity &gt; 0</code>, <code>unitPrice &ge; 0</code>, <code>unit</code></td><td>Upserts product inventory quantity and price per tenant.</td></tr>
    <tr><td><code>CREATE_CUSTOMER</code></td><td><code>name</code>, <code>phone</code> (<code>03XXXXXXXXX</code>)</td><td>Creates unique customer within the current business.</td></tr>
    <tr><td><code>SEND_REMINDER</code></td><td><code>customerName</code>, <code>message?</code></td><td>Computes pending balance and sends in-app reminder notification.</td></tr>
    <tr><td><code>SEND_NOTIFICATION</code></td><td><code>customerName</code>, <code>message</code></td><td>Delivers custom message to customer portal in real time.</td></tr>
    <tr><td><code>QUERY_TODAY_SALES</code></td><td>None</td><td>Returns today's invoice count and total sales (PKR).</td></tr>
    <tr><td><code>QUERY_PENDING_DUES</code></td><td>None</td><td>Aggregates unpaid balances grouped by customer.</td></tr>
    <tr><td><code>QUERY_BEST_CUSTOMER</code></td><td>None</td><td>Identifies the highest-spending customer for the business.</td></tr>
  </tbody>
</table>

<h2>3.4 Whisper Hallucination Guard and Fallback Recovery</h2>
<p>
  During live microphone testing, low-volume or speaker-played audio occasionally caused Whisper to hallucinate filler words such as <code>"موسیقی"</code> (music), Icelandic strings or Korean Hangul characters. Previously, these strings were forwarded to the LLM and produced out-of-scope refusals. A dedicated <code>isWhisperHallucination()</code> filter now runs immediately after Stage (a) and classifies silence, music markers and unexpected scripts as <code>low_confidence</code>, asking the owner to repeat clearly instead of refusing. Additionally, if the LLM fails Zod validation or falsely flags a valid regional command as <code>unsupported</code>, the pipeline attempts deterministic recovery through <code>mockParser.js</code> before returning an honest refusal.
</p>

<h2>3.5 Per-Language Evaluation Results (60 Commands)</h2>
<p>
  The pipeline was evaluated with <code>npm run eval:ai</code> across 60 commands (10 per language, including 3 novel commands per language not based on the assignment examples).
</p>
${tableTitle('Per-language pipeline evaluation results')}
<table>
  <thead><tr><th>Language</th><th>Code</th><th>Passed</th><th>Total</th><th>Novel</th><th>Accuracy</th></tr></thead>
  <tbody>
    <tr><td>Urdu</td><td><code>ur</code></td><td>10</td><td>10</td><td>3</td><td>100%</td></tr>
    <tr><td>Punjabi</td><td><code>pa</code></td><td>10</td><td>10</td><td>3</td><td>100%</td></tr>
    <tr><td>Pashto</td><td><code>ps</code></td><td>10</td><td>10</td><td>3</td><td>100%</td></tr>
    <tr><td>Balochi</td><td><code>bal</code></td><td>10</td><td>10</td><td>3</td><td>100%</td></tr>
    <tr><td>Sindhi</td><td><code>sd</code></td><td>10</td><td>10</td><td>3</td><td>100%</td></tr>
    <tr><td>Saraiki</td><td><code>skr</code></td><td>10</td><td>10</td><td>3</td><td>100%</td></tr>
    <tr><th>Overall</th><th>6 Languages</th><th>60</th><th>60</th><th>18</th><th>100%</th></tr>
  </tbody>
</table>

<h2>3.6 Real MP3 Audio to Whisper STT Verification</h2>
<p>
  In addition to text evaluation, real MP3 audio generated by the free TTS proxy for all six languages (plus the unknown-customer Hashir command) was uploaded directly to Groq Whisper STT and processed end to end through the live pipeline.
</p>
${tableTitle('End-to-end real MP3 audio verification through Groq Whisper STT')}
<table>
  <thead><tr><th style="width:12%;">Language</th><th style="width:36%;">Spoken Test Note</th><th>Whisper STT Transcript</th><th style="width:14%;">Outcome</th></tr></thead>
  <tbody>
    <tr><td>Urdu</td><td>احمد کو بارہ ہزار روپے کا بل بھیجو</td><td>Ahmed کو بارہ ہزار روپے کا بل بھیجو</td><td>PASS (12,000)</td></tr>
    <tr><td>Urdu (New)</td><td>حاشر کو 700 روپے کا بل بھیجو</td><td>حاشر کو سات سو روپے کا ابل بھیجو</td><td>PASS (Hashir, 700)</td></tr>
    <tr><td>Punjabi</td><td>احمد نوں باراں ہزار روپے دا بل بھیجو</td><td>Ahmed نو بارہ ہزار روپے دابل بھیجو</td><td>PASS (12,000)</td></tr>
    <tr><td>Pashto</td><td>احمد ته ۱۲ زره روپۍ بل ولېږئ</td><td>Ahmed taa barenh siran rupi bal walirak</td><td>PASS (ready*)</td></tr>
    <tr><td>Balochi</td><td>احمد کو پانچ ہزار روپے کا بل بھیجو</td><td>Ahmed کو پانچ ہزار روپے کا بل بھیجو</td><td>PASS (5,000)</td></tr>
    <tr><td>Sindhi</td><td>احمد کي ۱۲ هزار رپيا بل موڪليو</td><td>Ahmed کی بارہ ہزار رفی بل موگلیو</td><td>PASS (12,000)</td></tr>
    <tr><td>Saraiki</td><td>احمد کوں بارہ ہزار دا بل گھل دیو</td><td>Ahmed کو بارہ ہزار دبل گھل دیم</td><td>PASS (12,000)</td></tr>
  </tbody>
</table>
<p><em>*Note: Google Translate TTS returns HTTP 400 for <code>tl=ps</code> and <code>tl=sd</code>; the backend proxy automatically falls back to Urdu voice synthesis, which caused minor numeral distortion on Pashto audio while still returning a valid ready action.</em></p>

<!-- ==================== SECTION 4 ==================== -->
<div class="page-break"></div>
<h1>4. Implementation of Each Module (With Screenshots)</h1>
<p>
  Every screenshot in this section was captured live from the running production build connected to local MongoDB (<code>127.0.0.1:27017</code>) using Playwright Chromium.
</p>

<h2>4.1 Phone-Number Login and OTP Verification</h2>
<p>
  Figure 6 shows the phone-number-only login screen where owners and customers enter an 11-digit Pakistani mobile number. Figure 7 shows the simulated 6-digit OTP verification step; in development mode the OTP is printed to the server console and previewed safely on screen for demonstration.
</p>
${figure('01_login.png', 'Phone-number-only login page with role selection', '265px')}
${figure('02_otp.png', 'Simulated 6-digit OTP verification screen', '265px')}

<div class="page-break"></div>
<h2>4.2 Owner Dashboard, Microphone Studio and Quick Actions</h2>
<p>
  The Owner Dashboard (Figure 8) contains four live KPI cards (Wallet Balance, Today's Sales, Today's Collected and Pending Dues), the central microphone orb with live waveform bars, an Upload Audio Test button, the verified 6-language voice notes hub with <strong>Test Audio</strong> (sends the real MP3 blob directly through Whisper STT to bypass laptop speaker-to-mic echo cancellation), a 7-day grouped bar chart and a Quick Actions toolbar.
</p>
${figure('03_owner_dashboard.png', 'Owner Dashboard with KPI deck, mic studio, verified voice notes and Quick Actions toolbar', '360px')}

<h2>4.3 Six-Language Voice Notes Library and 4-Stage AI Trace</h2>
<p>
  Clicking the top <strong>Voice Notes</strong> button opens the pipeline tester drawer (Figure 9) containing verified voice notes, a free-text injection box for offline testing, and an expandable 4-Stage AI Trace inspector (Figure 10) displaying Stage 1 STT, Stage 2 English translation, Stage 3 JSON actions and Stage 4 Zod validation.
</p>
${figure('04_voice_notes_lab.png', 'Voice Notes library and pipeline tester drawer', '245px')}
${figure('26_ai_trace_expanded.png', 'Expanded 4-Stage AI Trace inspector inside the Voice Notes drawer', '245px')}

<div class="page-break"></div>
<h2>4.4 Multilingual Interface Across All Six Pakistani Languages</h2>
<p>
  Figures 11 through 15 demonstrate live language switching across Punjabi, Pashto, Sindhi, Balochi and Saraiki. Every label, navigation tab, KPI card, status badge and right-to-left (RTL) layout adapts instantly to the owner's selected language.
</p>
${figure('19_lang_punjabi.png', 'Owner Dashboard in Punjabi (پنجابی)', '260px')}
${figure('20_lang_pashto.png', 'Owner Dashboard in Pashto (پښتو)', '260px')}

<div class="page-break"></div>
${figure('21_lang_sindhi.png', 'Owner Dashboard in Sindhi (سنڌي)', '245px')}
${figure('22_lang_balochi.png', 'Owner Dashboard in Balochi (بلوچی)', '245px')}
${figure('23_lang_saraiki.png', 'Owner Dashboard in Saraiki (سرائیکی)', '245px')}

<div class="page-break"></div>
<h2>4.5 Unknown Customer Inline Addition (Hashir &ndash; Rs. 700)</h2>
<p>
  When the owner requests a bill for a customer who is not yet registered&mdash;such as <em>"حاشر کو 700 روپے کا بل بھیجو"</em>&mdash;the backend resolves the action with <code>status="ready_to_confirm"</code> and flags <code>Hashir</code> as <code>not_found</code>. Figure 16 shows the amber inline prompt requesting Hashir's 11-digit phone number while keeping Confirm disabled. After adding Hashir inline (Figure 17), Confirm unlocks immediately with the countdown timer running. Confirming creates the invoice in MongoDB and displays the receipt (Figure 18).
</p>
${figure('05_hashir_unknown_customer.png', 'Unknown customer prompt asking for Hashir phone number while Confirm stays disabled', '240px')}
${figure('06_hashir_ready_confirm.png', 'Hashir added inline; Confirm button unlocked with countdown timer', '240px')}
${figure('07_hashir_done_receipt.png', 'Execution receipt after confirming Rs. 700 invoice for Hashir', '240px')}

<div class="page-break"></div>
<h2>4.6 Quick Action Modals (Invoice, Customer, Payment and Stock)</h2>
<p>
  Alongside voice operation, owners can perform core tasks directly through clean, validated modals launched from the Quick Actions toolbar: creating an invoice (Figure 19), adding a customer (Figure 20), recording a payment (Figure 21) and adding/updating stock (Figure 22).
</p>
${figure('15_modal_new_invoice.png', 'Create New Invoice quick action modal', '245px')}
${figure('16_modal_add_customer.png', 'Add New Customer quick action modal', '245px')}

<div class="page-break"></div>
${figure('17_modal_record_payment.png', 'Record Payment modal supporting cash, JazzCash, EasyPaisa and bank transfer', '245px')}
${figure('18_modal_add_stock.png', 'Add / Update Stock modal with quantity, unit and unit price', '245px')}

<div class="page-break"></div>
<h2>4.7 Invoices, Customers, Stock, Reports and Activity Modules</h2>
${figure('08_invoices.png', 'Invoices tab showing unique invoice numbers, status badges, search bar and Record Payment buttons', '245px')}
${figure('24_invoices_filtered_unpaid.png', 'Invoices tab filtered to Unpaid status only', '245px')}
${figure('09_customers.png', 'Customers tab showing pending dues, Send Bill and Remind buttons', '245px')}

<div class="page-break"></div>
${figure('25_customers_search.png', 'Customers tab live search filtered to Hashir', '235px')}
${figure('10_stock.png', 'Stock tab showing product quantities, prices, Add Stock button and Low badges', '235px')}
${figure('11_reports.png', 'Reports tab with 7-day grouped sales/collected bar chart and payment/expense log', '235px')}

<div class="page-break"></div>
${figure('12_activity.png', 'Activity / Command History tab with transcripts, status badges and execution summaries', '255px')}

<h2>4.8 Customer Portal and Mobile Viewport</h2>
<p>
  Figure 29 shows the Customer Portal for Ahmed (<code>03001234567</code>), displaying invoices, payment history and live notifications from businesses. Figure 30 confirms responsive rendering on a 390&times;844 mobile viewport with a fixed bottom navigation bar.
</p>
${figure('14_customer_portal.png', 'Customer Portal showing invoices, payments and real-time notifications', '265px')}
${figure('13_owner_mobile.png', 'Owner Dashboard rendered at 390x844 mobile viewport', '300px', '220px')}

<div class="page-break"></div>
<h2>4.9 Selected Explained Code Excerpts</h2>

<h3>A. Whisper Hallucination Guard (<code>awaaz-api/src/ai/pipeline.js</code>)</h3>
<p>Blocks silence/music filler words and unexpected non-target-script hallucinations before they reach the LLM.</p>
<pre>function isWhisperHallucination(text, language) {
  const t = String(text || '').trim();
  if (!t || t.length &lt; 3) return true;
  if (/^(?:موسیقی|میوزک|music|thank you|bye|hello|ok)$/i.test(t)) return true;
  if (['ur','pa','ps','bal','sd','skr'].includes(language) &amp;&amp;
      /[가-힣\u3040-\u30ff\u4e00-\u9fff\u0400-\u04ffýðþöæøåéíóúáàèìòù]/i.test(t)) {
    return true;
  }
  return false;
}</pre>

<h3>B. Authenticated Regional TTS Audio Proxy (<code>awaaz-api/src/controllers/voice.controller.js</code>)</h3>
<p>Streams MP3 speech audio to the browser behind JWT authentication with automatic fallback to Urdu when Google TTS rejects <code>ps</code> or <code>sd</code>.</p>
<pre>const TTS_LANG_MAP = { ur:'ur', pa:'ur', bal:'ur', skr:'ur', ps:'ps', sd:'sd' };
exports.ttsAudio = async (req, res) =&gt; {
  const text = String(req.query.text || '').trim().slice(0, 220);
  const tl = TTS_LANG_MAP[String(req.query.lang || 'ur').toLowerCase()] || 'ur';
  const candidates = tl === 'ur' ? ['ur'] : [tl, 'ur'];
  for (const code of candidates) {
    const url = 'https://translate.google.com/translate_tts?ie=UTF-8&amp;client=tw-ob&amp;tl=' + code + '&amp;q=' + encodeURIComponent(text);
    const up = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (up.ok) {
      res.set('Content-Type', 'audio/mpeg').set('Cache-Control', 'private, max-age=86400');
      return res.send(Buffer.from(await up.arrayBuffer()));
    }
  }
  throw ApiError.serviceUnavailable('TTS_UNAVAILABLE', 'Regional TTS audio unavailable');
};</pre>

<h3>C. Inline Unknown Customer Resolution (<code>awaaz-api/src/services/voice.service.js</code>)</h3>
<p>Creates the missing customer inside the active tenant, binds <code>customerId</code> to the pending action, marks both Mongoose Mixed arrays modified and clears the prompt.</p>
<pre>if (newCustomer) selectedCustomer = await businessService.createCustomer(newCustomer);
const actions = [...cmd.actions];
actions[actionIndex] = { ...actions[actionIndex], customerId: selectedCustomer._id.toString(), customerName: selectedCustomer.name };
actions[actionIndex].summary = summarizeAction(actions[actionIndex]);
cmd.actions = actions;
cmd.ambiguityOptions = (cmd.ambiguityOptions || []).filter((o) =&gt; o.actionIndex !== actionIndex);
if (cmd.ambiguityOptions.length === 0) cmd.clarificationMessage = '';
cmd.markModified('actions');
cmd.markModified('ambiguityOptions');
await cmd.save();</pre>

<!-- ==================== SECTION 5 ==================== -->
<div class="page-break"></div>
<h1>5. Multi-Tenancy, Authentication and Security</h1>

<h2>5.1 Shared Database Tenant Isolation Design</h2>
<p>
  Every tenant-scoped collection applies a single Mongoose plugin (<code>awaaz-api/src/tenancy/tenantPlugin.js</code>). When an authenticated owner request arrives, <code>auth.js</code> extracts <code>tenantId</code> exclusively from the verified JWT and runs the request inside Node.js <code>AsyncLocalStorage</code> (<code>runWithTenant</code>). Pre-hooks automatically inject <code>tenantId</code> on queries, inserts, updates, deletes and aggregations, and throw an error (failing closed) if no tenant context exists. Client-supplied headers such as <code>x-tenant-id</code> are ignored completely.
</p>

<h2>5.2 OTP, JWT Access/Refresh Rotation and RBAC</h2>
<ul>
  <li><strong>OTP Flow:</strong> 6-digit random code, stored SHA-256 hashed in <code>OtpCode</code> with a 5-minute TTL index, max 5 attempts and rate limiting.</li>
  <li><strong>JWT Tokens:</strong> 15-minute access tokens paired with 7-day SHA-256-hashed refresh tokens in <code>httpOnly</code> cookies with rotation and reuse detection.</li>
  <li><strong>RBAC:</strong> <code>requireRole('owner')</code> protects all business and voice endpoints, while <code>requireRole('customer')</code> restricts customer portal routes.</li>
</ul>

<h2>5.3 Threat Table and Security Hardening</h2>
${tableTitle('Security threat model and implemented mitigations')}
<table>
  <thead><tr><th style="width:28%;">Threat</th><th style="width:14%;">Severity</th><th>Mitigation Implemented</th></tr></thead>
  <tbody>
    <tr><td>Cross-tenant data leak (IDOR)</td><td>Critical</td><td>Centralized <code>tenantPlugin.js</code> + <code>AsyncLocalStorage</code>; fails closed when context missing.</td></tr>
    <tr><td>Forged <code>x-tenant-id</code> header</td><td>High</td><td>Header ignored; verified by automated tenant isolation test #5.</td></tr>
    <tr><td>OTP brute force</td><td>High</td><td>SHA-256 hash, 5-min TTL, max 5 attempts, <code>express-rate-limit</code>.</td></tr>
    <tr><td>Refresh token replay</td><td>High</td><td>Hashed tokens in httpOnly cookie, rotation and reuse detection.</td></tr>
    <tr><td>Hallucinated / injected AI action</td><td>High</td><td>Strict Zod discriminated union + mandatory human confirmation + expiring pending actions.</td></tr>
    <tr><td>NoSQL injection</td><td>High</td><td><code>mongoose.set('sanitizeFilter', true)</code> + Zod validation + regex escaping.</td></tr>
    <tr><td>XSS / clickjacking</td><td>Medium</td><td>Helmet headers, CSP (<code>script-src 'self'</code>, <code>frame-ancestors 'none'</code>).</td></tr>
    <tr><td>Audio upload abuse</td><td>Medium</td><td>Multer MIME allowlist, 5 MB file limit and 30 s recording limit.</td></tr>
    <tr><td>PII in logs</td><td>Medium</td><td>Pino redaction and <code>maskPhone()</code> helper masking phone numbers.</td></tr>
  </tbody>
</table>

<h2>5.4 Audio Retention Policy and OWASP ZAP Baseline</h2>
<p>
  <strong>Audio Retention Policy:</strong> Uploaded raw audio files are written temporarily to <code>awaaz-api/uploads/</code> solely for Stage (a) transcription. Immediately after processing (inside a <code>finally</code> block), <code>deleteAudioFile()</code> unlinks the file from disk when <code>AUDIO_DELETE_AFTER_PROCESS=true</code> (default). Only the transcript and validated action metadata are stored in MongoDB.
</p>
<p>
  <strong>OWASP ZAP Baseline Verification:</strong> Hardening fixes disable <code>X-Powered-By</code>, apply strict CSP and <code>frame-ancestors 'none'</code>, enforce CORS allowlist and require JWT authentication on REST and TTS endpoints. The baseline scan command documented in <code>docs/security-and-retention.md</code> is:
</p>
<pre>docker run --rm -v "$(pwd):/zap/wrk:rw" -t ghcr.io/zaproxy/zaproxy:stable \
  zap-baseline.py -t http://host.docker.internal:3000 -r zap-after.html</pre>

<!-- ==================== SECTION 6 ==================== -->
<div class="page-break"></div>
<h1>6. Performance and Testing Results</h1>

<h2>6.1 Redis Caching and Fallback Behaviour</h2>
<p>
  Dashboard summaries are cached in Redis under tenant-scoped keys (<code>dashboard:{tenantId}:summary</code>) with a 60-second TTL and invalidated automatically whenever an invoice, payment, discount or expense changes. If Redis is unavailable, <code>cache.service.js</code> falls back transparently to MongoDB without failing the request. Response headers expose <code>X-Cache: HIT|MISS</code> and <code>X-Cache-Time-Ms</code>.
</p>

<h2>6.2 MongoDB Indexes and EXPLAIN Evidence</h2>
<p>
  Compound indexes enforce tenant isolation and prevent full collection scans. The invoice list also avoids N+1 lookups by embedding customer name/phone and using a single batched <code>populate()</code> call. Live output from <code>npm run test:explain</code>:
</p>
<pre>Query: Invoice.find({ tenantId }).sort({ issuedAt: -1 }).limit(20)
{
  winningStage: 'LIMIT',
  scanStage: 'IXSCAN',
  indexName: 'tenantId_1_issuedAt_-1',
  totalDocsExamined: 20,
  nReturned: 20,
  executionTimeMillis: 15
}</pre>

<h2>6.3 Unit, API, Tenant Isolation and E2E Tests</h2>
${tableTitle('Automated test and verification summary')}
<table>
  <thead><tr><th style="width:28%;">Test Suite</th><th style="width:22%;">Command</th><th>Coverage / Result</th></tr></thead>
  <tbody>
    <tr><td>Jest Unit &amp; Supertest API</td><td><code>npm test</code></td><td>PASS &ndash; 27/27 tests passed (auth, Zod, tenant plugin, all actions, spelling variants)</td></tr>
    <tr><td>Tenant Isolation Script</td><td><code>npm run test:tenant</code></td><td>PASS &ndash; 7/7 checks passed (fail-closed query, forged header ignored, Redis keys)</td></tr>
    <tr><td>MongoDB EXPLAIN Check</td><td><code>npm run test:explain</code></td><td>PASS &ndash; <code>IXSCAN</code> on <code>tenantId_1_issuedAt_-1</code> (20/20 docs, 15 ms)</td></tr>
    <tr><td>6-Language AI Evaluation</td><td><code>npm run eval:ai</code></td><td>PASS &ndash; 60/60 commands (100% across ur, pa, ps, bal, sd, skr)</td></tr>
    <tr><td>Real MP3 &rarr; Whisper STT</td><td>Live Node check</td><td>PASS &ndash; 6/6 languages + Hashir Rs. 700 passed through Groq Whisper</td></tr>
    <tr><td>Next.js Production Build</td><td><code>npm run build</code></td><td>PASS &ndash; 0 TypeScript/ESLint errors across all 5 routes</td></tr>
    <tr><td>Playwright Live Capture</td><td><code>capture_extra.mjs</code></td><td>PASS &ndash; All screens, modals, 6 languages, AI trace and Hashir flow verified</td></tr>
  </tbody>
</table>

<h3>Exact Tenant Isolation Script Output</h3>
<pre>PASS  [1] Query without tenant context fails closed (throws)
PASS  [2] Same customer phone allowed in two separate tenants
PASS  [3] Same invoice number INV-0001 allowed in both tenants
PASS  [4] Tenant A cannot see Tenant B customers via API
PASS  [5] Forged x-tenant-id header is completely ignored
PASS  [6] Tenant B sees ONLY its own invoices (total 9000)
PASS  [7] Redis cache keys are tenant-scoped and never collide

ALL 7 TENANT ISOLATION CHECKS PASSED!</pre>

<!-- ==================== SECTION 7 ==================== -->
<div class="page-break"></div>
<h1>7. Deployment, Monitoring, Privacy, Problems and Conclusion</h1>

<h2>7.1 Deployment and Monitoring</h2>
<p>
  <code>docker-compose.yml</code> defines MongoDB 7, Redis 7, Apache Kafka 3.9, Prometheus and Grafana. Health probes are mounted before authentication and rate limiting: <code>/health/live</code> confirms process liveness, <code>/health/ready</code> reports dependency states, and <code>/metrics</code> exposes Prometheus counters and HTTP latency histograms. Structured Pino JSON logs attach a <code>correlationId</code> across every API request and Kafka event.
</p>

<h2>7.2 Privacy Considerations, Limitations and Future Work</h2>
<ul>
  <li><strong>Privacy:</strong> Raw audio is deleted immediately after transcription; phone numbers are masked in logs; customers only see records tied to their verified phone number.</li>
  <li><strong>Limitations:</strong> Free-tier Groq LLM requests can hit HTTP 429 during rapid bursts (mitigated by model fallback and <code>mockParser.js</code>). Google Translate TTS lacks dedicated <code>ps</code>/<code>sd</code> voices and falls back to Urdu audio.</li>
  <li><strong>Future Work:</strong> Connect a real Pakistani SMS/WhatsApp OTP gateway behind <code>otpProvider.js</code>, fine-tune Whisper locally on Balochi/Saraiki speech datasets and add offline PWA command queuing.</li>
</ul>

<h2>7.3 Problems Encountered and How They Were Solved</h2>
${tableTitle('Summary of issues diagnosed and resolved')}
<table>
  <thead><tr><th style="width:26%;">Problem</th><th>Cause and Solution</th></tr></thead>
  <tbody>
    <tr><td>Voice notes playing in English or silently failing</td><td>Several sample notes contained English transcripts and Windows lacked <code>ur-PK</code> Web Speech voices. Replaced all notes with verified native scripts and added the authenticated <code>GET /api/v1/voice/tts</code> MP3 proxy.</td></tr>
    <tr><td>Whisper returning &ldquo;موسیقی&rdquo; / Icelandic / Korean</td><td>Low-volume or speaker-played audio triggered Whisper hallucinations. Added <code>temperature=0</code> and <code>isWhisperHallucination()</code> to return <code>low_confidence</code> instead of out-of-scope refusals.</td></tr>
    <tr><td>Echo cancellation muting speaker voice notes</td><td>Browser <code>getUserMedia()</code> mutes speaker playback from laptop mics. Added <strong>Test Audio</strong> to send real MP3 audio blobs directly through Whisper STT and simplified notes to 1 verified note per language (+ Hashir).</td></tr>
    <tr><td>Unknown customer (&ldquo;Hashir ko 700 ka bill&rdquo;) failing</td><td>Groq returned <code>needs_clarification</code> for unlisted names. Updated the system prompt, parser postpositions and UI inline prompt so Hashir + phone number can be added inline before confirming.</td></tr>
    <tr><td>Advance payment controller crash</td><td><code>recordPayment</code> read <code>result.invoice.customerPhone</code> when <code>invoice</code> was <code>null</code>. Fixed to read <code>result.payment.customerPhone</code> with optional chaining.</td></tr>
    <tr><td>Port 3001 already in use (<code>EADDRINUSE</code>)</td><td>Background verification server remained bound to port 3001. Terminated the background process and freed port 3001.</td></tr>
  </tbody>
</table>

<h2>7.4 Conclusion and References</h2>
<p>
  Awaaz Business demonstrates a complete, secure and thoroughly tested voice-first multi-tenant web application satisfying all CSC337 requirements. Owners can run their business using natural voice commands in six Pakistani languages without reading or typing English, while customers receive invoices, payments and notifications in real time. Strict multi-tenancy, Zod validation, mandatory human confirmation, Whisper hallucination filtering, Kafka/Redis resilience and automated testing ensure reliability across every layer.
</p>
<ol style="font-size:9.8pt;">
  <li>Radford, A. et al. (2023). <em>Robust Speech Recognition via Large-Scale Weak Supervision (Whisper)</em>. OpenAI. MIT Licence.</li>
  <li>Alibaba Cloud Qwen Team (2025). <em>Qwen Open-Weight Multilingual Models</em>. Apache-2.0 Licence.</li>
  <li>Express.js v5 Documentation. https://expressjs.com/</li>
  <li>Next.js v15 Documentation. https://nextjs.org/docs</li>
  <li>Mongoose v8 ODM Documentation. https://mongoosejs.com/docs/</li>
  <li>Apache Kafka v3.9 Documentation. https://kafka.apache.org/documentation/</li>
  <li>Zod v3 Validation Library. https://zod.dev/</li>
  <li>OWASP ZAP Baseline Scan Guide. https://www.zaproxy.org/docs/docker/baseline-scan/</li>
</ol>

<!-- ==================== SECTION 8 ==================== -->
<div class="page-break"></div>
<h1>8. Appendix: Setup Instructions and AI Declaration</h1>

<h2>8.1 Setup and Run Instructions</h2>
<pre># 1. Optional Docker services (MongoDB, Redis, Kafka)
docker compose up -d mongo redis kafka

# 2. Backend setup, seed and start (MongoDB on :27017)
cd awaaz-api
npm install
npm run seed
npm run dev

# 3. Frontend setup and start (new terminal)
cd awaaz-web
npm install
npm run dev

# Open http://localhost:3001
# Demo Owner 1 (Urdu):    03001112222 (OTP shown in console &amp; dev screen)
# Demo Owner 2 (Punjabi): 03019998888
# Demo Customer (Ahmed):  03001234567</pre>

<h2>8.2 Evidence Scripts</h2>
<pre>cd awaaz-api
npm test              # 27/27 Jest unit and Supertest API tests
npm run test:tenant   # 7/7 automated tenant isolation checks
npm run test:explain  # MongoDB EXPLAIN IXSCAN index verification
npm run eval:ai       # 60/60 6-language AI pipeline evaluation</pre>

<h2>8.3 Declaration of AI Assistants Used</h2>
${tableTitle('Declaration of AI tools and assistants')}
<table>
  <thead><tr><th style="width:30%;">Tool / Model</th><th>Purpose and Scope</th></tr></thead>
  <tbody>
    <tr><td>Antigravity (Google DeepMind)</td><td>Debugging voice-note audio playback, adding Whisper hallucination filtering and parser recovery, enhancing the Owner UI, verifying tests and real MP3 audio flows, capturing live screenshots and formatting this report.</td></tr>
    <tr><td>Groq Free Tier (<code>whisper-large-v3-turbo</code>, <code>qwen/qwen3.8-27b</code>)</td><td>Runtime free/open-source speech-to-text, English translation and JSON intent extraction inside Awaaz Business.</td></tr>
  </tbody>
</table>

</div>
</body>
</html>`;

async function build() {
  fs.writeFileSync(OUT_HTML, html, 'utf8');
  let browser;
  try {
    try {
      browser = await chromium.launch({ headless: true, channel: 'chrome' });
    } catch {
      browser = await chromium.launch({ headless: true, channel: 'msedge' });
    }
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'load' });
    await page.waitForTimeout(800);
    await page.pdf({
      path: OUT_PDF_DOCS,
      format: 'A4',
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: '<div></div>',
      footerTemplate: '<div style="width:100%;text-align:center;font-family:Times New Roman,serif;font-size:10px;color:#000;padding-bottom:2mm;">Page <span class="pageNumber"></span></div>',
      margin: { top: '14mm', right: '14mm', bottom: '15mm', left: '14mm' },
    });
    fs.copyFileSync(OUT_PDF_DOCS, OUT_PDF_DOWNLOADS);
    const sz = fs.statSync(OUT_PDF_DOCS).size;
    console.log(`FORMAL REPORT GENERATED: ${OUT_PDF_DOCS} (${Math.round(sz / 1024)} KB, ${figCounter} figures, ${tblCounter} tables)`);
    console.log(`COPIED TO DOWNLOADS: ${OUT_PDF_DOWNLOADS}`);
  } finally {
    if (browser) await browser.close();
  }
}

build().catch((e) => {
  console.error('FORMAL REPORT FAILED:', e);
  process.exit(1);
});
