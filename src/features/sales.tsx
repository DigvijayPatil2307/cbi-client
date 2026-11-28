'use client';

import { useState, type FormEvent } from 'react';
import { api } from '@/lib/api';
import { message, roundMoney, rupees, type Invoice, type Stock } from '@/lib/business';
import { useDraft } from '@/lib/use-draft';
import { useResource } from '@/lib/use-resource';
import { InvoicePreview } from './invoice-preview';
import { Picker } from '@/components/picker';
import { choices, findProducts, productOption } from '@/lib/picker-options';
import { contactError, MONEY_MAX, plainNumber, QUANTITY_MAX, requiredText } from '@/lib/form-validation';

const modes = choices(['Cash', 'UPI / QR', 'NEFT / Bank']);

type Line = { productId: number; quantity: string; saleRate: string; quote: string; gstPercent: string };
type Draft = {
  requestId: string; customerName: string; customerPhone: string; customerAddress: string;
  includesTax: boolean; initialPayment: string; mode: string; lines: Line[];
};
const empty = (): Draft => ({
  requestId: crypto.randomUUID(), customerName: '', customerPhone: '', customerAddress: '',
  includesTax: true, initialPayment: '0', mode: 'Cash', lines: [],
});

export function Sales() {
  const products = useResource<Stock[]>('inventory');
  const draft = useDraft('sale', empty);
  const [productId, setProductId] = useState('');
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const current = draft.data;
  if (!current) return <p role="status">{draft.feedback || 'Loading bill draft…'}</p>;

  const product = products.data?.find((row) => row.id === Number(productId));
  const remaining = (row: Stock) => Math.max(0, Number(row.available) - current.lines.filter((line) => line.productId === row.id)
    .reduce((sum, line) => sum + Number(line.quantity), 0));
  const priced = current.lines.map((line) => {
    const taxable = roundMoney(Number(line.quantity) * Number(line.saleRate));
    const tax = current.includesTax ? roundMoney(taxable * Number(line.gstPercent) / 200) : 0;
    return { taxable, tax, total: roundMoney(taxable + tax * 2) };
  });
  const taxable = priced.reduce((sum, line) => sum + line.taxable, 0);
  const tax = priced.reduce((sum, line) => sum + line.tax, 0);
  const total = roundMoney(taxable + tax * 2);
  const outOfRange = current.initialPayment !== '' && (!plainNumber(current.initialPayment, 2, 8) ||
    Number(current.initialPayment) > total);
  const set = (patch: Partial<Draft>) => draft.update({ ...current, ...patch });

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!product || adding || saving) return;
    const values = new FormData(event.currentTarget);
    const quantity = String(values.get('quantity'));
    const saleRate = String(values.get('saleRate'));
    setError('');
    if (!plainNumber(quantity, 6, 7) || Number(quantity) <= 0) { setError('Enter a positive quantity with up to six decimal places.'); return; }
    if (!plainNumber(saleRate, 2, 8) || Number(saleRate) <= 0) { setError('Enter a positive selling rate with up to two decimal places.'); return; }
    if (current!.lines.length >= 100) { setError('An invoice can contain up to 100 lines.'); return; }
    if (Number(quantity) > remaining(product) + 0.0000001) {
      setError('Requested quantity exceeds the ' + remaining(product).toFixed(6).replace(/\.?0+$/, '') + ' ' + product.unit + ' available.');
      return;
    }
    setAdding(true);
    try {
      const snapshot = await api<{ quote: string; gstPercent: string }>('invoices/quote/' + product.id);
      set({ lines: [...current!.lines, { productId: product.id, quantity, saleRate, ...snapshot }] });
    } catch (failure) { setError(message(failure)); }
    finally { setAdding(false); }
  }

  async function post(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!current || outOfRange || !current.lines.length || saving || adding) return;
    if (total <= 0) { setError('The invoice total must be at least ₹0.01 after rounding.'); return; }
    const invalid = requiredText(current.customerName, 'Customer name') || contactError(current.customerPhone) ||
      requiredText(current.customerAddress, 'Billing or site address');
    if (invalid) { setError(invalid); return; }
    setSaving(true);
    setError('');
    try {
      const posted = await api<Invoice>('invoices', 'POST', {
        ...current, initialPayment: current.initialPayment || '0',
        lines: current.lines.map(({ gstPercent, ...line }) => line),
      });
      draft.update(empty());
      products.refresh();
      setInvoice(posted);
    } catch (failure) { setError(message(failure)); }
    finally { setSaving(false); }
  }

  const busy = saving || adding;
  return <div className="stack">
    {(error || products.error) && <p className="error" role="alert">{error || products.error}</p>}
    <section className="panel"><h2>Customer details</h2>
      <form className="form" id="post-sale" onSubmit={post}><fieldset className="fields" disabled={busy}>
        <label>Full name <input value={current.customerName} onChange={(e) => set({ customerName: e.target.value })} maxLength={160} required /></label>
        <label>Phone <input type="tel" value={current.customerPhone} onChange={(e) => set({ customerPhone: e.target.value })} maxLength={30} required /></label>
        <label>Billing or site address <input value={current.customerAddress} onChange={(e) => set({ customerAddress: e.target.value })} maxLength={400} required /></label>
      </fieldset></form>
    </section>
    <section className="panel stack"><h2>Add products to bill</h2>
      <div className="tabs" role="group" aria-label="GST on this bill">
        <button aria-pressed={current.includesTax} disabled={busy} onClick={() => set({ includesTax: true })}>Include CGST + SGST</button>
        <button aria-pressed={!current.includesTax} disabled={busy} onClick={() => set({ includesTax: false })}>Exclude GST</button>
      </div>
      <form className="form" onSubmit={add} key={productId}><fieldset className="fields" disabled={busy}>
        <Picker label="Product and brand" placeholder="Choose product"
          options={(products.data ?? []).map((row) => ({ ...productOption(row), label: productOption(row).label + ' · ' + row.available + ' available' }))}
          value={productId} onChange={(id) => { setProductId(id); if (!products.data?.some((row) => String(row.id) === id)) products.refresh(); }} find={findProducts} />
        <label>Available in this draft <input readOnly value={product ? Number(remaining(product).toFixed(6)) + ' ' + product.unit : '—'} /></label>
        <label>Quantity <input name="quantity" type="number" min=".000001" max={QUANTITY_MAX} step=".000001" defaultValue="10" required /></label>
        <label>Sell rate (₹) <input name="saleRate" type="number" min=".01" max={MONEY_MAX} step=".01" required /></label>
      </fieldset><button disabled={busy || !product}>Add item</button></form>
      <div className="table-scroll"><table><thead><tr><th>Product</th><th>Qty</th><th>Rate</th><th>Taxable</th><th>CGST</th><th>SGST</th><th>Total</th><th>Action</th></tr></thead>
        <tbody>{current.lines.map((line, index) => <tr key={index}>
          <td>{products.data?.find((row) => row.id === line.productId)?.name || line.productId}</td><td>{line.quantity}</td>
          <td>{rupees(line.saleRate)}</td><td>{rupees(priced[index].taxable)}</td><td>{rupees(priced[index].tax)}</td><td>{rupees(priced[index].tax)}</td>
          <td>{rupees(priced[index].total)}</td><td><button disabled={busy} onClick={() => set({ lines: current.lines.filter((_, slot) => slot !== index) })}>Remove</button></td>
        </tr>)}</tbody></table></div>
      {!current.lines.length && <p>No products added yet.</p>}
    </section>
    <section className="panel"><h2>Invoice summary and settlement</h2>
      <p>Subtotal {rupees(taxable)} · CGST {rupees(tax)} · SGST {rupees(tax)} · <strong>Total {rupees(total)}</strong></p>
      <fieldset className="form fields" disabled={busy}>
        <label>Initial payment (₹) <input form="post-sale" type="number" min="0" step=".01" value={current.initialPayment}
          aria-invalid={outOfRange} aria-describedby={outOfRange ? 'initial-payment-error' : undefined} onChange={(e) => set({ initialPayment: e.target.value })} /></label>
        <Picker label="Payment mode" options={modes} value={current.mode} onChange={(mode) => set({ mode })} />
      </fieldset>
      {outOfRange && <p id="initial-payment-error" role="alert" className="error">Payment must be between ₹0.00 and {rupees(total)}. Use up to two decimal places.</p>}
      <p>Outstanding {rupees(Math.max(0, total - Number(current.initialPayment || 0)))}</p>
      <div className="row"><button disabled={busy} onClick={() => set({ initialPayment: total.toFixed(2) })}>Full pay</button>
        <button form="post-sale" className="primary" disabled={busy || outOfRange || !current.lines.length}>Save and preview invoice</button><span role="status">{draft.feedback}</span></div>
    </section>
    {invoice && <InvoicePreview invoice={invoice} close={() => setInvoice(null)} />}
  </div>;
}
