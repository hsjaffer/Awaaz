import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/hamna/Downloads/awaaz-business/awaaz-web/node_modules/@playwright/test');

const ROOT = 'C:/Users/hamna/Downloads/awaaz-business';
const SS_DIR = path.join(ROOT, 'docs', 'screenshots');
fs.mkdirSync(SS_DIR, { recursive: true });

async function waitForUrl(url, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.ok) return true;
    } catch {}
    await new Promise((r) => setTimeout(r, 600));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function main() {
  console.log('Starting backend (3000) and frontend (3001)...');
  const api = spawn('node', ['src/server.js'], { cwd: path.join(ROOT, 'awaaz-api'), stdio: 'pipe', env: { ...process.env } });
  const web = spawn('node', ['node_modules/next/dist/bin/next', 'start', '-p', '3001'], {
    cwd: path.join(ROOT, 'awaaz-web'),
    stdio: 'pipe',
    env: { ...process.env },
  });

  const logs = { api: '', web: '' };
  api.stdout.on('data', (d) => (logs.api += d.toString()));
  api.stderr.on('data', (d) => (logs.api += d.toString()));
  web.stdout.on('data', (d) => (logs.web += d.toString()));
  web.stderr.on('data', (d) => (logs.web += d.toString()));

  let browser;
  try {
    await waitForUrl('http://localhost:3000/health/ready');
    console.log('API ready!');
    await waitForUrl('http://localhost:3001');
    console.log('Web ready!');

    try {
      browser = await chromium.launch({ headless: true, channel: 'chrome' });
    } catch {
      browser = await chromium.launch({ headless: true, channel: 'msedge' });
    }
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 } });
    const page = await ctx.newPage();

    // 1. Login Screen
    await page.goto('http://localhost:3001', { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(SS_DIR, '01_login.png'), fullPage: false });
    console.log('Saved 01_login.png');

    // Fill Owner phone number & request OTP
    const phoneInput = page.locator('input[type="tel"], input[placeholder*="0300"]').first();
    await phoneInput.fill('03001112222');
    await page.locator('button[type="submit"]').first().click();
    await page.waitForTimeout(1500);

    // 2. OTP Screen
    await page.screenshot({ path: path.join(SS_DIR, '02_otp.png'), fullPage: false });
    console.log('Saved 02_otp.png');

    // Extract dev OTP shown on screen
    const bodyText = await page.innerText('body');
    const otpMatch = bodyText.match(/\b(\d{6})\b/);
    const otp = otpMatch ? otpMatch[1] : null;
    if (!otp) {
      throw new Error('Could not find dev OTP on screen! Text: ' + bodyText.slice(0, 300));
    }
    console.log('Using dev OTP:', otp);

    const otpInput = page.locator('input[inputmode="numeric"], input[maxlength="6"], input[type="text"]').first();
    await otpInput.fill(otp);
    await page.locator('button[type="submit"]').first().click();
    await page.waitForURL('**/owner**', { timeout: 15000 });
    await page.waitForTimeout(1800);

    // 3. Owner Dashboard
    await page.screenshot({ path: path.join(SS_DIR, '03_owner_dashboard.png'), fullPage: false });
    console.log('Saved 03_owner_dashboard.png');

    // Verify TTS endpoint live with owner JWT token
    const token = await page.evaluate(() => localStorage.getItem('awaaz_access_token'));
    const ttsRes = await fetch(
      'http://localhost:3000/api/v1/voice/tts?lang=ur&text=' + encodeURIComponent('حاشر کو 700 روپے کا بل بھیجو'),
      { headers: { Authorization: `Bearer ${token}` } }
    );
    console.log('TTS Check:', ttsRes.status, ttsRes.headers.get('content-type'), (await ttsRes.arrayBuffer()).byteLength, 'bytes');

    // 4. Open 6-Language Voice Notes Library
    await page.locator('button[aria-label="Demo & Test Mode"]').click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(SS_DIR, '04_voice_notes_lab.png'), fullPage: false });
    console.log('Saved 04_voice_notes_lab.png');

    // 5. Run the exact unknown customer test: "حاشر کو 700 روپے کا بل بھیجو"
    const hashirCard = page.locator('div', { hasText: 'حاشر کو 700 روپے کا بل بھیجو' }).filter({ has: page.locator('button:has-text("Run")') }).last();
    await hashirCard.locator('button:has-text("Run")').click();
    await page.waitForTimeout(4500);

    // Ensure lab drawer is closed so confirmation card is front and center
    const addPhoneInput = page.locator('input[placeholder*="Hashir"]').first();
    if (await addPhoneInput.isVisible().catch(() => false)) {
      await addPhoneInput.scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(SS_DIR, '05_hashir_unknown_customer.png'), fullPage: false });
      console.log('Saved 05_hashir_unknown_customer.png');

      // 6. Add Hashir inline with his phone number!
      const uniqueSuffix = String(Math.floor(1000000 + Math.random() * 8999999));
      const hashirPhone = `0305${uniqueSuffix}`;
      await addPhoneInput.fill(hashirPhone);
      await page.waitForTimeout(300);
      await page.locator('button:has-text("Add Hashir")').first().click();
      await page.waitForTimeout(1500);
      await page.screenshot({ path: path.join(SS_DIR, '06_hashir_ready_confirm.png'), fullPage: false });
      console.log('Saved 06_hashir_ready_confirm.png');

      // 7. Confirm and capture Execution Receipt
      await page.locator('button:has-text("تصدیق کریں")').first().click();
      await page.waitForTimeout(1800);
      await page.screenshot({ path: path.join(SS_DIR, '07_hashir_done_receipt.png'), fullPage: false });
      console.log('Saved 07_hashir_done_receipt.png');
    } else {
      await page.screenshot({ path: path.join(SS_DIR, '05_hashir_unknown_customer.png'), fullPage: false });
      console.log('WARN: Hashir inline phone input not visible!');
    }

    await page.evaluate(() => window.scrollTo(0, 0));

    // 8. Invoices Tab
    await page.locator('nav button').nth(1).click();
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(SS_DIR, '08_invoices.png'), fullPage: false });
    console.log('Saved 08_invoices.png');

    // 9. Customers Tab (shows Hashir!)
    await page.locator('nav button').nth(2).click();
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(SS_DIR, '09_customers.png'), fullPage: false });
    console.log('Saved 09_customers.png');

    // 10. Stock Tab
    await page.locator('nav button').nth(3).click();
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(SS_DIR, '10_stock.png'), fullPage: false });
    console.log('Saved 10_stock.png');

    // 11. Reports Tab
    await page.locator('nav button').nth(4).click();
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(SS_DIR, '11_reports.png'), fullPage: false });
    console.log('Saved 11_reports.png');

    // 12. Activity Tab
    await page.locator('nav button').nth(5).click();
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(SS_DIR, '12_activity.png'), fullPage: false });
    console.log('Saved 12_activity.png');

    // 13. Mobile viewport (390x844) of Owner Voice Studio
    await page.locator('nav button').nth(0).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(SS_DIR, '13_owner_mobile.png'), fullPage: false });
    console.log('Saved 13_owner_mobile.png');

    // 14. Customer Portal (fresh context, desktop)
    const custCtx = await browser.newContext({ viewport: { width: 1366, height: 860 } });
    const cPage = await custCtx.newPage();
    await cPage.goto('http://localhost:3001', { waitUntil: 'networkidle' });
    await cPage.waitForTimeout(500);
    // Switch role to customer if toggle exists
    const custBtn = cPage.locator('button', { hasText: /Customer|گاہک/i }).first();
    if (await custBtn.isVisible().catch(() => false)) {
      await custBtn.click();
      await cPage.waitForTimeout(300);
    }
    const cPhone = cPage.locator('input[type="tel"], input[placeholder*="0300"]').first();
    await cPhone.fill('03001234567');
    await cPage.locator('button[type="submit"]').first().click();
    await cPage.waitForTimeout(1500);
    const cText = await cPage.innerText('body');
    const cOtp = (cText.match(/\b(\d{6})\b/) || [])[1];
    if (cOtp) {
      await cPage.locator('input[inputmode="numeric"], input[maxlength="6"], input[type="text"]').first().fill(cOtp);
      await cPage.locator('button[type="submit"]').first().click();
      await cPage.waitForTimeout(2000);
      await cPage.screenshot({ path: path.join(SS_DIR, '14_customer_portal.png'), fullPage: false });
      console.log('Saved 14_customer_portal.png');
    }

    await custCtx.close();
    console.log('ALL SCREENSHOTS CAPTURED SUCCESSFULLY!');
  } finally {
    if (browser) await browser.close();
    api.kill();
    web.kill();
  }
}

main().catch((err) => {
  console.error('CAPTURE FAILED:', err);
  process.exit(1);
});
