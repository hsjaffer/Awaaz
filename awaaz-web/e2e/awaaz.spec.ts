// e2e/awaaz.spec.ts - Task 5 Playwright E2E test: login -> mock voice command -> confirm -> see invoice
import { test, expect } from '@playwright/test';

test('owner logs in, issues mock voice invoice command, confirms and sees invoice', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel(/Phone Number/i).fill('03001112222');
  await page.getByRole('button', { name: /Send OTP/i }).click();

  // DEV OTP is prefilled in dev mode
  await expect(page.getByText(/DEV OTP/i)).toBeVisible();
  await page.getByRole('button', { name: /Verify & Login/i }).click();

  // Handle onboarding if this is a brand-new phone number
  if (page.url().includes('/onboarding')) {
    await expect(page.getByText('اردو')).toBeVisible();
  }

  await expect(page).toHaveURL(/\/owner/);

  // Open the Demo / Offline Test Mode drawer (no mic needed)
  await page.getByRole('button', { name: /Demo & Test Mode/i }).click();
  await page.getByRole('button', { name: /5,000/i }).click();

  // Confirmation card should appear with large Confirm and Cancel buttons
  await expect(page.getByRole('button', { name: /تصدیق کریں|پکا کرو/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /منسوخ کریں|رد کرو/i })).toBeVisible();

  // Confirm and verify the invoice tab shows the created invoice
  await page.getByRole('button', { name: /تصدیق کریں|پکا کرو/i }).click();
  await expect(page.getByText(/مکمل ہو گیا|کم ہو گیا/i)).toBeVisible();

  await page.getByRole('button', { name: /^بل$/i }).click();
  await expect(page.getByText(/INV-0001/i).first()).toBeVisible();
});
