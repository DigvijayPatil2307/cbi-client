const { createServer } = require('node:http');
const { once } = require('node:events');

async function startFixture() {
  const day = '2026-11-28';
  const product = { id: 1, name: 'Fixture Cement', brand: 'Fixture', unit: 'Bags', packageDetails: '50 kg',
    referenceRate: '100', gstPercent: '18', incoming: '3', outgoing: '0', available: '3', minimumStock: '2', lowStock: false };
  const invoice = { id: 1, code: 'INV-2026-00001', date: day, customerName: 'Fixture Buyer', customerPhone: '0012345',
    customerAddress: 'Fixture Site', includesTax: false, status: 'PARTIAL', paid: '100', due: '150',
    total: '250', taxable: '250', cgst: '0', sgst: '0',
    lines: [{ id: 1, productName: product.name, brand: product.brand, unit: product.unit,
      quantity: '2', saleRate: '125', total: '250', gstPercent: '18' }] };
  const state = { drafts: {}, sale: null, purchases: [], paid: false, expenses: [], products: [product], payments: [], otpRequested: false };
  let profile = { email: 'admin@example.test', displayName: 'Store Admin', phone: '', role: 'Store admin', photo: null };
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    const route = url.pathname.replace('/api/v1/', '');
    const method = request.method;
    const publicPaths = ['auth/login', 'auth/forgot-password', 'auth/reset-password'];
    const send = (data, status = 200) => {
      response.writeHead(status, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify(status >= 400 ? { error: { message: data } } : { data }));
    };
    if (!publicPaths.includes(route) && !request.headers.cookie?.includes('sg_admin_session=fixture')) {
      return send('Please sign in.', 401);
    }
    let raw = '';
    for await (const chunk of request) raw += chunk;
    const body = raw ? JSON.parse(raw) : {};
    if (route === 'auth/login') {
      response.setHeader('Set-Cookie', 'sg_admin_session=fixture; Path=/; HttpOnly; SameSite=Lax');
      return send({ email: body.email });
    }
    if (route === 'auth/session') return send({ email: 'admin@example.test' });
    if (route === 'profile') {
      if (method === 'PATCH') profile = { ...profile, ...body };
      return send(profile);
    }
    if (route === 'auth/logout') {
      response.setHeader('Set-Cookie', 'sg_admin_session=; Path=/; HttpOnly; Max-Age=0');
      return send({ signedOut: true });
    }
    if (route === 'auth/forgot-password') { state.otpRequested = true; return send({}); }
    if (route === 'auth/reset-password') return send({}, body.code === '123456' ? 200 : 400);
    if (route === 'products') {
      if (method === 'POST') return send(state.products[state.products.push({ id: 2, ...body }) - 1], 201);
      const query = (url.searchParams.get('search') ?? '').toLowerCase();
      return send(state.products.filter((row) => [row.name, row.brand, row.unit].some((value) => value.toLowerCase().includes(query))));
    }
    if (route === 'suppliers') {
      const suppliers = [{ id: 1, name: 'Fixture supplier', phone: '0034123456', gstin: null }];
      return send(suppliers.filter((row) => row.name.toLowerCase().includes((url.searchParams.get('search') ?? '').toLowerCase())));
    }
    if (route === 'inventory') return send([product]);
    if (route === 'inventory/movements') return send([]);
    if (route === 'inventory/1/threshold') { product.minimumStock = body.minimumStock; return send(product); }
    if (route.startsWith('drafts/')) {
      if (method === 'GET') return send(state.drafts[route] ?? null);
      state.drafts[route] = { revision: body.revision + 1, data: body.data };
      return send(state.drafts[route]);
    }
    if (route === 'purchases') {
      if (method === 'POST') {
        state.purchases.push({ id: 1, supplierName: 'Fixture supplier', date: day, total: '100',
          lines: body.lines.map((line, index) => ({ id: index + 1, productName: product.name, brand: product.brand,
            unit: product.unit, quantity: line.quantity, netRate: line.enteredRate, offerPercent: line.offerPercent,
            base: '100', gst: '0', transport: '0', hamali: '0', landedRate: '100', total: '100' })) });
        return send(state.purchases[0], 201);
      }
      return send(state.purchases);
    }
    if (route === 'invoices/quote/1') return send({ quote: 'fixture-quote', gstPercent: '18' });
    if (route === 'invoices') {
      if (method === 'POST') { state.sale = body; return send(invoice, 201); }
      const query = url.searchParams.get('search');
      const matches = !query || invoice.customerAddress.toLowerCase().includes(query.toLowerCase());
      return send({ invoices: matches && state.sale ? [state.paid ? { ...invoice, paid: '250', due: '0', status: 'PAID' } : invoice] : [], total: state.sale ? 1 : 0 });
    }
    if (route === 'invoices/1/pdf') {
      response.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="invoice.pdf"' });
      return response.end('%PDF-fixture');
    }
    if (route === 'payments') {
      if (method === 'POST') {
        state.paid = true;
        state.payments.push({ ...body, id: 2, date: day, invoice });
        return send(state.payments[0], 201);
      }
      return send(state.payments);
    }
    if (route === 'expenses') {
      if (method === 'POST') {
        state.expenses.push({ ...body, category: body.customCategory, id: 1 });
        return send(state.expenses[0], 201);
      }
      return send({ expenses: state.expenses, total: state.expenses[0]?.amount ?? '0' });
    }
    if (route === 'reports/profit') {
      const data = { sales: '250', cost: '200', expenses: '15', net: '35', bills: 1 };
      return send({ today: day, days: { [day]: data }, months: { '2026-11': data }, gross: { ...data, net: '50' }, bills: [] });
    }
    if (route === 'dashboard') {
      return send({ stock: [product], due: state.sale && !state.paid ? '150' : '0', collected: state.paid ? '250' : '0',
        expenses: '0', expenseCount: 0, pending: state.sale && !state.paid ? [invoice] : [] });
    }
    return send('Unknown fixture API path.', 404);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { state, url: 'http://127.0.0.1:' + server.address().port + '/api/v1',
    close: () => new Promise((resolve) => server.close(resolve)) };
}
module.exports = { startFixture };
