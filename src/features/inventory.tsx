'use client';

import { useState, type FormEvent } from 'react';
import { api } from '@/lib/api';
import { billCode, dateKey, message, rupees, type Stock } from '@/lib/business';
import { useResource } from '@/lib/use-resource';
import { THRESHOLD_MAX, plainNumber } from '@/lib/form-validation';

type Movement = {
  id: number; date: string; direction: string; quantity: string;
  product: { name: string; brand: string; unit: string };
  purchaseLine: { purchaseId: number } | null; invoiceLine: { invoiceId: number } | null;
};

export function StockTable({ rows, editable = false, changed }: { rows: Stock[]; editable?: boolean; changed?: () => void }) {
  return <div className="table-scroll"><table>
    <thead><tr><th>Product and brand</th><th>Incoming</th><th>Outgoing</th><th>Available</th><th>Minimum</th><th>Status</th></tr></thead>
    <tbody>{rows.map((row) => <tr key={row.id}>
      <td>{row.name} · {row.brand}</td><td>+{row.incoming}</td><td>−{row.outgoing}</td><td>{row.available} {row.unit}</td>
      <td>{editable ? <Threshold row={row} changed={changed} /> : row.minimumStock}</td>
      <td><span className={row.lowStock ? 'warning-text' : 'success-text'}>{row.lowStock ? 'Low stock' : 'Healthy'}</span></td>
    </tr>)}
    {!rows.length && <tr><td colSpan={6}>No products yet.</td></tr>}</tbody>
  </table></div>;
}

function Threshold({ row, changed }: { row: Stock; changed?: () => void }) {
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const minimumStock = new FormData(event.currentTarget).get('minimumStock');
    if (typeof minimumStock !== 'string' || !plainNumber(minimumStock, 6, 8)) {
      setFeedback('Enter a nonnegative threshold with up to six decimal places.');
      return;
    }
    setSaving(true);
    try {
      await api('inventory/' + row.id + '/threshold', 'PATCH', { minimumStock });
      setFeedback('Saved');
      changed?.();
    } catch (failure) { setFeedback(message(failure)); }
    finally { setSaving(false); }
  }
  return <form className="inline" onSubmit={submit}>
    <input type="number" name="minimumStock" min="0" max={THRESHOLD_MAX} step="0.000001" defaultValue={row.minimumStock} required aria-label={'Minimum stock for ' + row.name} />
    <button disabled={saving}>Save</button><span role="status">{feedback}</span>
  </form>;
}

export function Inventory() {
  const stock = useResource<Stock[]>('inventory');
  const ledger = useResource<Movement[]>('inventory/movements');
  return <div className="stack">
    {(stock.error || ledger.error) && <p role="alert" className="error">{stock.error || ledger.error}</p>}
    <section className="panel"><h2>Product stock balances</h2>{stock.data ? <StockTable rows={stock.data} editable changed={stock.refresh} /> : <p>Loading balances…</p>}</section>
    <section className="panel">
      <h2>Stock movement audit log</h2>
      <div className="table-scroll"><table><thead><tr><th>Movement</th><th>Date</th><th>Type</th><th>Origin</th><th>Product</th><th>Quantity</th></tr></thead>
        <tbody>{ledger.data?.map((row) => <tr key={row.id}>
          <td>MOV-{row.id}</td><td>{dateKey(row.date)}</td><td>{row.direction}</td>
          <td>{row.purchaseLine ? billCode('PUR', row.purchaseLine.purchaseId, row.date) : row.invoiceLine ? billCode('INV', row.invoiceLine.invoiceId, row.date) : '—'}</td>
          <td>{row.product.name} · {row.product.brand}</td><td>{row.direction === 'IN' ? '+' : '−'}{row.quantity} {row.product.unit}</td>
        </tr>)}</tbody></table></div>
      {ledger.data?.length === 0 && <p>No stock movements yet.</p>}
    </section>
  </div>;
}

type Overview = {
  stock: Stock[]; due: string; collected: string; expenses: string; expenseCount: number;
  pending: { id: number; code: string; customerName: string; due: string }[];
};

export function Dashboard({ open }: { open: (view: 'Payments & Dues' | 'Purchases' | 'Inventory & Stock' | 'Shop Expenses', invoice?: number) => void }) {
  const { data, error, refresh } = useResource<Overview>('dashboard');
  if (!data) return error ? <div className="panel"><p role="alert">{error}</p><button onClick={refresh}>Retry</button></div> : <p>Loading overview…</p>;
  const low = data.stock.filter((row) => row.lowStock);
  return <div className="stack">
    {low.length > 0 && <section className="panel alert-panel"><h2>Low-stock alert</h2>
      <p>{low.map((row) => row.name + ' (' + row.available + '/' + row.minimumStock + ' ' + row.unit + ')').join(' · ')}</p>
      <button onClick={() => open('Purchases')}>Record purchase</button></section>}
    <div className="kpis">
      <section className="panel"><h2>Outstanding customer dues</h2><strong>{rupees(data.due)}</strong><p>Collected {rupees(data.collected)}</p><button onClick={() => open('Payments & Dues')}>Record payment</button></section>
      <section className="panel"><h2>Product stock health</h2><strong>{data.stock.length} products</strong><p>{low.length} at or below minimum</p><button onClick={() => open('Inventory & Stock')}>Stock ledger</button></section>
      <section className="panel"><h2>Shop expenses</h2><strong>{rupees(data.expenses)}</strong><p>{data.expenseCount} vouchers</p><button onClick={() => open('Shop Expenses')}>Manage expenses</button></section>
    </div>
    <section className="panel"><h2>Live stock position</h2><StockTable rows={data.stock} /></section>
    <section className="panel"><h2>Outstanding customer balances</h2>
      {data.pending.length ? data.pending.map((row) => <div key={row.id} className="row"><span>{row.code} · {row.customerName}</span><strong>{rupees(row.due)}</strong><button onClick={() => open('Payments & Dues', row.id)}>Collect</button></div>) : <p>No outstanding balances.</p>}
    </section>
  </div>;
}
