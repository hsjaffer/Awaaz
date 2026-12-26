import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/hamna/Downloads/awaaz-business/awaaz-web/node_modules/@playwright/test');

const ROOT = 'C:/Users/hamna/Downloads/awaaz-business';
const SS_DIR = path.join(ROOT, 'docs', 'screenshots');
fs.mkdirSync(SS_DIR, { recursive: true });

async function isUp(url) {
  try {
    const r = await fetch(url);
    return r.ok;
  } catch {
    return false;
  }
}

async function waitForUrl(url, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await isUp(url)) return true;
    await new Promise((r) => setTimeout(r, 600));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function main() {
  let api = null, web = null;
  if (!(await isUp('http://localhost:3000/health/ready'))) {
    api = spawn('node', ['src/server.js'], { cwd: path.join(ROOT, 'awaaz-api'), stdio: 'ignore' });
    await waitForUrl('http://localhost:3000/health/ready');
  }
  if (!(await isUp('http://localhost:3001'))) {
    web = spawn('node', ['node_modules/next/dist/bin/next', 'start', '-p', '3001'], {
      cwd: path.join(ROOT, 'awaaz-web'),
      stdio: 'ignore',
    });
    await waitForUrl('http://localhost:3001');
  }

  let browser;
  try {
    try {
      browser = await chromium.launch({ headless: true, channel: 'chrome' });
    } catch {
      browser = await chromium.launch({ headless: true, channel: 'msedge' });
    }
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 } });
    const page = await ctx.newPage();

    await page.goto('http://localhost:3001', { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);
    await page.locator('input[type="tel"], input[placeholder*="0300"]').first().fill('03001112222');
    await page.locator('button[type="submit"]').first().click();
    await page.waitForTimeout(1200);
    const bodyText = await page.innerText('body');
    const otp = (bodyText.match(/\b(\d{6})\b/) || [])[1];
    if (!otp) throw new Error('No OTP found');
    await page.locator('input[inputmode="numeric"], input[maxlength="6"], input[type="text"]').first().fill(otp);
    await page.locator('button[type="submit"]').first().click();
    await page.waitForURL('**/owner**', { timeout: 15000 });
    await page.waitForTimeout(1800);

    // Updated Owner Dashboard (with Quick Actions toolbar + 1 verified note per lang + Test Audio!)
    await page.screenshot({ path: path.join(SS_DIR, '03_owner_dashboard.png'), fullPage: false });
    console.log('Saved updated 03_owner_dashboard.png');

    // Quick Modals
    await page.evaluate(() => window.scrollTo(0, 600));
    await page.waitForTimeout(300);
    await page.locator('button:has-text("+ New Invoice")').click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(SS_DIR, '15_modal_new_invoice.png'), fullPage: false });
    await page.locator('button:has-text("Cancel")').click();

    await page.locator('button:has-text("+ Add Customer")').first().click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(SS_DIR, '16_modal_add_customer.png'), fullPage: false });
    await page.locator('button:has-text("Cancel")').click();

    await page.locator('button:has-text("+ Record Payment")').click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(SS_DIR, '17_modal_record_payment.png'), fullPage: false });
    await page.locator('button:has-text("Cancel")').click();

    await page.locator('button:has-text("+ Add Stock")').click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(SS_DIR, '18_modal_add_stock.png'), fullPage: false });
    await page.locator('button:has-text("Cancel")').click();
    console.log('Saved 15-18 modals');

    // Expanded 4-Stage AI Trace inside Voice Notes drawer
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.locator('button[aria-label="Demo & Test Mode"]').click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(SS_DIR, '04_voice_notes_lab.png'), fullPage: false });
    const traceBtn = page.locator('button:has-text("4-Stage AI Trace")').first();
    if (await traceBtn.isVisible().catch(() => false)) {
      await traceBtn.click();
      await page.waitForTimeout(400);
      await traceBtn.scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(SS_DIR, '26_ai_trace_expanded.png'), fullPage: false });
      console.log('Saved 26_ai_trace_expanded.png');
    }
    await page.locator('button[aria-label="Demo & Test Mode"]').click();
    await page.waitForTimeout(300);

    // Language Switching Screenshots (Punjabi, Pashto, Balochi, Sindhi, Saraiki)
    const langSelect = page.locator('select[aria-label="Language"]').first();
    for (const [code, fname] of [
      ['pa', '19_lang_punjabi.png'],
      ['ps', '20_lang_pashto.png'],
      ['sd', '21_lang_sindhi.png'],
      ['bal', '22_lang_balochi.png'],
      ['skr', '23_lang_saraiki.png'],
    ]) {
      await langSelect.selectOption(code);
      await page.waitForTimeout(550);
      await page.screenshot({ path: path.join(SS_DIR, fname), fullPage: false });
      console.log('Saved', fname);
    }
    // Reset back to Urdu
    await langSelect.selectOption('ur');
    await page.waitForTimeout(400);

    // Updated Invoices tab + Unpaid filter
    await page.locator('nav button').nth(1).click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(SS_DIR, '08_invoices.png'), fullPage: false });
    await page.locator('button:has-text("Unpaid")').first().click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(SS_DIR, '24_invoices_filtered_unpaid.png'), fullPage: false });

    // Updated Customers tab + Search Hashir
    await page.locator('nav button').nth(2).click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(SS_DIR, '09_customers.png'), fullPage: false });
    await page.locator('input[placeholder*="Search customer"]').fill('Hashir');
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SS_DIR, '25_customers_search.png'), fullPage: false });

    // Updated Stock tab
    await page.locator('nav button').nth(3).click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(SS_DIR, '10_stock.png'), fullPage: false });

    console.log('EXTRA SCREENSHOTS COMPLETE!');
  } finally {
    if (browser) await browser.close();
    if (api) api.kill();
    if (web) web.kill();
  }
}

main().catch((e) => {
  console.error('EXTRA CAPTURE FAILED:', e);
  process.exit(1);
});
