'use client';

import { useState } from 'react';
import { dateKey, rupees, type Invoice, type InvoiceResults } from '@/lib/business';
import { useResource } from '@/lib/use-resource';
import { InvoicePreview } from './invoice-preview';

export function BillingHistory({ initialSearch }: { initialSearch: string }) {
  const [search, setSearch] = useState(initialSearch);
  const [fields, setFields] = useState({ name: '', phone: '', address: '' });
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const { data, error } = useResource<InvoiceResults>('invoices?' + new URLSearchParams({ ...fields, search }));

  return <div className="stack">
    <section className="panel"><h2>Search historical invoices</h2>
      <div className="fields form">
        <label>Search all fields <input maxLength={400} value={search} onChange={(e) => setSearch(e.target.value)} /></label>
        <label>Customer name <input maxLength={400} value={fields.name} onChange={(e) => setFields({ ...fields, name: e.target.value })} /></label>
        <label>Phone <input type="tel" maxLength={400} value={fields.phone} onChange={(e) => setFields({ ...fields, phone: e.target.value })} /></label>
        <label>Address <input maxLength={400} value={fields.address} onChange={(e) => setFields({ ...fields, address: e.target.value })} /></label>
        <button onClick={() => { setSearch(''); setFields({ name: '', phone: '', address: '' }); }}>Clear filters</button>
      </div>
    </section>
    <section className="panel">
      {error && <p className="error" role="alert">{error}</p>}
      {data && <p role="status">Showing {data.invoices.length} of {data.total} invoices</p>}
      <div className="table-scroll"><table><thead><tr><th>Invoice</th><th>Customer</th><th>Products and rates</th><th>GST</th><th>Total</th><th>Paid</th><th>Due</th><th>Action</th></tr></thead>
        <tbody>{data?.invoices.map((row) => <tr key={row.id}>
          <td>{row.code}<br />{dateKey(row.date)}</td><td>{row.customerName}<br />{row.customerPhone}<br />{row.customerAddress}</td>
          <td>{row.lines.map((line) => <div key={line.id}>{line.productName} · {line.brand} · {line.quantity} {line.unit} @ {rupees(line.saleRate)}</div>)}</td>
          <td>{rupees(Number(row.cgst) + Number(row.sgst))}</td><td>{rupees(row.total)}</td><td>{rupees(row.paid)}</td><td>{rupees(row.due)}</td>
          <td><button onClick={() => setInvoice(row)}>Invoice</button></td>
        </tr>)}</tbody></table></div>
      {data?.invoices.length === 0 && <p>No matching invoices.</p>}
    </section>
    {invoice && <InvoicePreview invoice={invoice} close={() => setInvoice(null)} />}
  </div>;
}
