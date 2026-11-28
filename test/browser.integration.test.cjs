const assert = require('node:assert/strict');
const test = require('node:test');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const { browserPath, openChrome, waitFor } = require('./chrome.cjs');
const { startFixture } = require('./fixture-api.cjs');

function controls(browser) {
  const click = (text) => browser.evaluate((label) => {
    const button = [...document.querySelectorAll('button')].find((item) =>
      item.textContent.trim() === label && item.getClientRects().length && !item.disabled);
    if (!button) throw new Error('Could not find an enabled button: ' + label);
    button.click();
  }, text);
  const fill = (name, value) => browser.evaluate((label, nextValue) => {
    const field = [...document.querySelectorAll('label')].find((item) => item.firstChild.textContent.trim() === label)
      ?.querySelector('input,select') ?? document.querySelector('[aria-label="' + label + '"]');
    if (!field) throw new Error('Could not find field: ' + label);
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value').set.call(field, nextValue);
    field.dispatchEvent(new Event(field.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  }, name, value);
  const see = (text) => waitFor(() => browser.evaluate((value) => document.body?.innerText.includes(value), text), text);
  const pick = async (label, option, query) => {
    await browser.evaluate((name) => {
      const picker = [...document.querySelectorAll('.picker')].find((item) => item.querySelector('.picker-label')?.textContent === name);
      if (!picker) throw new Error('Could not find picker: ' + name);
      picker.querySelector('.picker-trigger').click();
    }, label);
    if (query) await fill('Search ' + label.toLowerCase(), query);
    await waitFor(() => browser.evaluate((value) => {
      const match = [...document.querySelectorAll('[role=option]')].find((row) => row.textContent.trim().includes(value));
      if (!match) return false;
      match.click();
      return true;
    }, option), option);
  };
  return { click, fill, see, pick };
}

async function startWorkspace(t) {
  const fixture = await startFixture();
  t.after(() => fixture.close());
  return { fixture, url: await startClient(t, fixture.url) };
}

async function startClient(t, apiUrl) {
  const server = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'start', '--hostname', '127.0.0.1', '--port', '0'], {
    env: { ...process.env, SERVER_API_URL: apiUrl, NEXT_TELEMETRY_DISABLED: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  let output = '';
  let launchError;
  server.on('error', (error) => { launchError = error; });
  for (const stream of [server.stdout, server.stderr]) {
    stream.on('data', (chunk) => { output = (output + chunk).slice(-8000); });
  }
  t.after(async () => {
    if (!server.pid || server.exitCode !== null || server.signalCode !== null) return;
    const exited = once(server, 'exit');
    server.kill();
    await exited;
  });
  return waitFor(() => {
    if (launchError) throw launchError;
    if (server.exitCode !== null) throw new Error('Next.js exited during startup: ' + output);
    return output.includes('Ready') && output.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
  }, 'Next.js test server startup');
}

test('Next.js forwards session status and cookies through the API proxy', { timeout: 45_000 }, async (t) => {
  const { url } = await startWorkspace(t);
  const base = url + '/api/backend/';
  assert.equal((await fetch(base + 'auth/session')).status, 401);
  const login = await fetch(base + 'auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@example.test', password: 'fixture-password' }),
  });
  assert.equal(login.status, 200);
  const setCookie = login.headers.get('set-cookie');
  assert.match(setCookie, /HttpOnly/i);
  const cookie = setCookie.split(';')[0];
  const active = await fetch(base + 'auth/session', { headers: { Cookie: cookie } });
  assert.equal(active.status, 200);
  assert.equal((await active.json()).data.email, 'admin@example.test');
  const logout = await fetch(base + 'auth/logout', { method: 'POST', headers: { Cookie: cookie } });
  assert.equal(logout.status, 200);
  assert.match(logout.headers.get('set-cookie'), /Max-Age=0/i);
});

test('mobile browser uses NestJS and isolated PostgreSQL for catalog, stock and billing', {
  timeout: 240_000,
  skip: (!process.env.CBI_TEST_DATABASE_URL || process.env.CBI_TEST_ALLOW_WRITES !== '1')
    ? 'Requires an isolated PostgreSQL URL and explicit test write permission.'
    : (process.env.CBI_SKIP_CHROME === '1' || !browserPath()) && 'Chrome is unavailable or excluded.',
}, async (t) => {
  const { startTestApi } = require('../../cbi-server/test/isolated-api.cjs');
  const api = await startTestApi();
  t.after(() => api.close());
  const url = await startClient(t, await api.getUrl() + '/api/v1');
  const browser = await openChrome(browserPath(), url);
  t.after(() => browser.close());
  const { click, fill, see, pick } = controls(browser);
  const suffix = randomUUID().slice(0, 8);
  const product = 'Cement ' + suffix;
  const supplier = 'Supplier ' + suffix;
  const buyer = 'Buyer ' + suffix;
  const navigate = async (view) => {
    await click('Menu');
    await click(view);
  };

  await browser.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 800, deviceScaleFactor: 1, mobile: true });
  await see('Admin sign in');
  await fill('Email', 'cbi-test@example.test');
  await fill('Password', 'test-only-database-password');
  await click('Sign in');
  await see('Outstanding customer dues');

  await navigate('Products & Suppliers');
  await fill('Product name', product);
  await fill('Brand', 'E2E');
  await pick('Unit', 'Bags');
  await click('Save product');
  await see(product);
  await click('Suppliers Directory');
  await fill('Supplier company name', supplier);
  await fill('Phone', '0012345');
  await click('Register supplier');
  await see(supplier);

  const invalidPurchase = await browser.evaluate(async (requestId) => {
    const response = await fetch('/api/backend/purchases', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requestId, lines: [] }),
    });
    return response.status;
  }, randomUUID());
  assert.equal(invalidPurchase, 400);
  await navigate('Purchases');
  await see('Record incoming purchase');
  await pick('Supplier', supplier, suffix);
  await pick('Product and brand', product, suffix);
  await fill('Quantity', '5');
  await fill('Purchase rate (₹)', '50');
  await click('Add product to purchase');
  await see('Draft saved');
  await click('Post purchase');
  await see('posted and stock updated');

  await navigate('Inventory & Stock');
  await see(product);
  await navigate('Create Bill');
  await see('Customer details');
  await fill('Full name', buyer);
  await fill('Phone', '0012345');
  await fill('Billing or site address', 'Test site');
  await pick('Product and brand', product, suffix);
  await fill('Quantity', '2');
  await fill('Sell rate (₹)', '125');
  await click('Add item');
  await click('Exclude GST');
  await fill('Initial payment (₹)', '100');
  await click('Save and preview invoice');
  await see('Download PDF');
  assert.equal(await browser.evaluate(async () => {
    const response = await fetch(document.querySelector('a[download]').href);
    return response.headers.get('content-type');
  }), 'application/pdf');
  await click('Close');

  await navigate('Billing History');
  await fill('Search all fields', suffix);
  await see(buyer);
  await navigate('Payments & Dues');
  await see('Record customer payment');
  await pick('Pending invoice', buyer, suffix);
  await fill('Amount received (₹)', '1');
  await click('Record payment');
  await see('Payment recorded.');
  await navigate('Shop Expenses');
  await pick('Category', 'Custom category');
  await fill('Amount (₹)', '5');
  await fill('Description or voucher note', 'Browser test ' + suffix);
  await fill('Custom category name', 'Test supplies');
  await click('Record expense');
  await see('Expense voucher recorded.');
  await navigate('Profit & Reports');
  await see('Daily profit and loss calendar');
  await see('All-time bill-level gross margin');
  await click('Menu');
  await click('Sign out');
  await see('Admin sign in');
});

test('browser workflows cover admin, catalog, drafts, billing, payments, inventory, expenses and reports', {
  timeout: 120_000,
  skip: (process.env.CBI_SKIP_CHROME === '1' || !browserPath()) && 'Chrome is unavailable or excluded by CBI_SKIP_CHROME.',
}, async (t) => {
  const { fixture, url } = await startWorkspace(t);
  const browser = await openChrome(browserPath(), url);
  t.after(() => browser.close());
  const { click, fill, see, pick } = controls(browser);
  const desktop = { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false };
  await browser.send('Emulation.setDeviceMetricsOverride', desktop);

  await see('Admin sign in');
  await click('Forgot password?');
  await fill('Email', 'admin@example.test');
  await click('Send code');
  await see('Set a new password');
  assert.equal(fixture.state.otpRequested, true);
  await fill('Six-digit code', '123456');
  await fill('New password', 'example-test-password');
  await fill('Confirm password', 'example-test-password');
  await click('Reset password');
  await see('Password updated');
  await fill('Password', 'example-test-password');
  await click('Sign in');
  await see('Business Overview');
  await see('Outstanding customer dues');

  await click('Products & Suppliers');
  await see('Fixture Cement');
  await fill('Product name', 'New fixture product');
  await fill('Brand', 'Test brand');
  await pick('Unit', 'Grams');
  await click('Save product');
  await see('New fixture product');
  await click('Suppliers Directory');
  await see('Fixture supplier');

  await click('Purchases');
  await see('Record incoming purchase');
  await pick('Supplier', 'Fixture supplier', 'supplier');
  await pick('Product and brand', 'Fixture Cement', 'cement');
  await fill('Quantity', '1.25');
  await fill('Purchase rate (₹)', '0');
  await click('Add product to purchase');
  await see('Draft saved');
  const firstPage = await browser.evaluate(() => performance.timeOrigin);
  await browser.send('Page.reload');
  await waitFor(() => browser.evaluate((previous) => performance.timeOrigin !== previous, firstPage), 'purchase page reload');
  await see('1.25');
  await click('Post purchase');
  await see('posted and stock updated');
  assert.equal(fixture.state.purchases[0].lines[0].quantity, '1.25');

  await click('Inventory & Stock');
  await see('Stock movement audit log');
  await fill('Minimum stock for Fixture Cement', '1.25');
  await click('Save');
  await see('Saved');

  await click('Create Bill');
  await see('Customer details');
  await fill('Full name', 'Fixture Buyer');
  await fill('Phone', '0012345');
  await fill('Billing or site address', 'Fixture Site');
  await pick('Product and brand', 'Fixture Cement', 'cement');
  await fill('Quantity', '4');
  await fill('Sell rate (₹)', '125');
  await click('Add item');
  await see('Requested quantity exceeds');
  await fill('Quantity', '2');
  await click('Add item');
  await see('₹295.00');
  await click('Exclude GST');
  await fill('Initial payment (₹)', '250.01');
  await see('Payment must be between');
  await fill('Initial payment (₹)', '100');
  await click('Save and preview invoice');
  await see('Download PDF');
  assert.equal(fixture.state.sale.includesTax, false);
  assert.equal(fixture.state.sale.initialPayment, '100');
  await browser.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 800, deviceScaleFactor: 1, mobile: true });
  assert.equal(await browser.evaluate(() => {
    const dialog = document.querySelector('dialog');
    return dialog.open && dialog.getBoundingClientRect().width <= window.innerWidth;
  }), true);
  const pdfHeaders = await browser.evaluate(async () => {
    const link = document.querySelector('a[download]');
    const response = await fetch(link.href);
    return [response.status, response.headers.get('content-type')];
  });
  assert.deepEqual(pdfHeaders, [200, 'application/pdf']);
  await browser.send('Emulation.setEmulatedMedia', { media: 'print' });
  assert.equal(await browser.evaluate(() => {
    const sheet = document.querySelector('.printable-invoice');
    const sidebar = document.querySelector('.sidebar');
    return getComputedStyle(sheet).visibility === 'visible' &&
      (getComputedStyle(sidebar).visibility === 'hidden' || getComputedStyle(sidebar).display === 'none');
  }), true);
  const printed = await browser.send('Page.printToPDF', { printBackground: true });
  assert.equal(Buffer.from(printed.data, 'base64').subarray(0, 5).toString(), '%PDF-');
  await browser.send('Emulation.setEmulatedMedia', { media: 'screen' });
  await click('Close');
  await browser.send('Emulation.setDeviceMetricsOverride', desktop);

  await click('Billing History');
  await fill('Search all fields', 'not found');
  await see('No matching invoices.');
  await fill('Search all fields', 'fixture site');
  await see('Fixture Buyer');
  await click('Payments & Dues');
  await see('Record customer payment');
  await see('Outstanding ₹150.00');
  await fill('Amount received (₹)', '0.01');
  await click('Record payment');
  await see('Payment recorded.');
  assert.equal(fixture.state.payments[0].amount, '0.01');

  await click('Shop Expenses');
  await see('Record shop expense');
  await pick('Category', 'Custom category');
  await fill('Amount (₹)', '15');
  await fill('Description or voucher note', 'Tea and supplies');
  await fill('Custom category name', 'Refreshments');
  await click('Record expense');
  await see('Expense voucher recorded.');
  await see('Refreshments');

  await click('Profit & Reports');
  await see('Daily profit and loss calendar');
  await browser.evaluate(() => document.querySelector('button[aria-label="Next month"]').click());
  await see('2026-12-01');
  await click('3 months');
  await see('November 2026');
  await see('All-time bill-level gross margin');
  await browser.evaluate(() => document.querySelector('.profile-link').click());
  await see('Personal details');
  await fill('Display name', 'Fixture store admin');
  await fill('Contact phone', '0012345');
  await click('Save profile');
  await see('Profile saved.');
  assert.equal(await browser.evaluate(() => document.querySelector('.profile-link').textContent.includes('Fixture store admin')), true);

  const choosePhoto = (valid) => browser.evaluate(async (usePng) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 8;
    const blob = usePng ? await new Promise((resolve) => canvas.toBlob(resolve, 'image/png')) : 'invalid image';
    const file = new File([blob], usePng ? 'avatar.png' : 'avatar.txt', { type: usePng ? 'image/png' : 'text/plain' });
    const transfer = new DataTransfer();
    transfer.items.add(file);
    const input = document.querySelector('input[type=file]');
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, valid);
  await choosePhoto(false);
  await see('Choose a JPEG, PNG or WebP image');
  await choosePhoto(true);
  await see('Remove photo');
  await click('Save profile');
  await see('Profile saved.');
  const savedPhoto = () => browser.evaluate(async () => (await (await fetch('/api/backend/profile')).json()).data.photo);
  assert.ok(await savedPhoto());
  await click('Remove photo');
  await click('Save profile');
  await see('Profile saved.');
  assert.equal(await savedPhoto(), null);
  await click('Sign out');
  await see('Admin sign in');
  assert.equal(await browser.evaluate(async () => (await fetch('/api/backend/auth/session')).status), 401);
});
