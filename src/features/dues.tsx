'use client';

import { useRef, useState, type FormEvent } from 'react';
import { api } from '@/lib/api';
import { billCode, dateKey, message, rupees, type Invoice, type InvoiceResults } from '@/lib/business';
import { useResource } from '@/lib/use-resource';
import { InvoicePreview } from './invoice-preview';
import { Picker } from '@/components/picker';
import { choices } from '@/lib/picker-options';
import { plainNumber } from '@/lib/form-validation';

type Payment = { id: number; invoiceId: number; date: string; amount: string; mode: string; note: string;
  invoice: { customerName: string; date: string } };
const filters = [['ALL', 'All bills'], ['UNPAID', 'Unpaid'], ['PARTIAL', 'Partially paid'], ['PAID', 'Fully paid']];
const modes = choices(['Cash', 'UPI / GPay', 'NEFT / RTGS', 'Cheque']);

export function Dues({ initialInvoice }: { initialInvoice?: number }) {
  const invoices = useResource<InvoiceResults>('invoices');
  const payments = useResource<Payment[]>('payments');
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [filter, setFilter] = useState('ALL');
  const [selection, setSelection] = useState(initialInvoice ?? 0);
  const [inputAmount, setInputAmount] = useState<string | null>(null);
  const [paymentMode, setPaymentMode] = useState('Cash');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState(false);
  const requestId = useRef<string | null>(null);
  const pending = invoices.data?.invoices.filter((row) => Number(row.due) > 0) ?? [];
  const selected = pending.find((row) => row.id === selection) ?? pending[0];
  const shown = invoices.data?.invoices.filter((row) => filter === 'ALL' || row.status === filter);

  async function collect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || saving) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const entered = String(fields.get('amount') ?? '');
    if (!plainNumber(entered, 2, 8) || Number(entered) < .01 || Number(entered) > Number(selected.due)) {
      setError('Enter a payment from ₹0.01 to the outstanding balance with up to two decimal places.');
      setFeedback('');
      return;
    }
    setSaving(true);
    setError('');
    setFeedback('');
    requestId.current ??= crypto.randomUUID();
    try {
      await api('payments', 'POST', {
        requestId: requestId.current, invoiceId: selected.id, amount: fields.get('amount'), mode: fields.get('mode'), note: fields.get('note'),
      });
      requestId.current = null;
      setInputAmount(null);
      setPaymentMode('Cash');
      form.reset();
      setFeedback('Payment recorded.');
      invoices.refresh();
      payments.refresh();
    } catch (failure) { setError(message(failure)); }
    finally { setSaving(false); }
  }

  return <div className="stack">
    {(error || invoices.error || payments.error) && <p className="error" role="alert">{error || invoices.error || payments.error}</p>}
    {feedback && <p role="status">{feedback}</p>}
    <section className="panel"><h2>Customer payments and pending dues</h2>
      <div className="tabs" role="group" aria-label="Payment status">{filters.map(([value, label]) =>
        <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}</div>
      <div className="table-scroll"><table><thead><tr><th>Invoice</th><th>Customer</th><th>Total</th><th>Paid</th><th>Outstanding</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>{shown?.map((row) => <tr key={row.id}>
          <td>{row.code}<br />{dateKey(row.date)}</td><td>{row.customerName}<br />{row.customerPhone}</td>
          <td>{rupees(row.total)}</td><td>{rupees(row.paid)}</td><td>{rupees(row.due)}</td><td>{row.status}</td>
          <td><button onClick={() => setInvoice(row)}>Invoice</button></td>
        </tr>)}</tbody></table></div>
      {shown?.length === 0 && <p>No invoices match this status.</p>}
    </section>
    <div className="catalog-grid">
      <section className="panel"><h2>Record customer payment</h2>
        {selected ? <form className="form" onSubmit={collect}><fieldset disabled={saving} className="form"
          onChange={(event) => { if ((event.target as HTMLElement).tagName !== 'BUTTON') requestId.current = null; }}>
          <Picker label="Pending invoice" searchable value={String(selected.id)}
            options={pending.map((row) => ({ value: String(row.id), label: row.code + ' · ' + row.customerName + ' · ' + rupees(row.due) }))}
            onChange={(id) => { setSelection(Number(id)); setInputAmount(null); requestId.current = null; }} />
          <p>Total {rupees(selected.total)} · Outstanding {rupees(selected.due)}</p>
          <label>Amount received (₹) <input type="number" name="amount" min=".01" step=".01" max={selected.due} value={inputAmount ?? selected.due} onChange={(e) => setInputAmount(e.target.value)} required /></label>
          <Picker label="Payment mode" name="mode" options={modes} value={paymentMode}
            onChange={(mode) => { setPaymentMode(mode); requestId.current = null; }} />
          <label>Reference or note <input name="note" maxLength={240} /></label>
          <button className="primary" disabled={saving}>Record payment</button>
        </fieldset></form> : <p>No invoice has an outstanding balance.</p>}
      </section>
      <section className="panel"><h2>Recorded installments</h2>
        {payments.data?.map((payment) => <div key={payment.id} className="row payment-row"><div>
          <strong>{billCode('INV', payment.invoiceId, payment.invoice.date)}</strong> · {payment.invoice.customerName}
          <br /><small>{dateKey(payment.date)} · {payment.mode} · {payment.note}</small></div><strong>{rupees(payment.amount)}</strong></div>)}
        {payments.data?.length === 0 && <p>No payments yet.</p>}
      </section>
    </div>
    {invoice && <InvoicePreview invoice={invoice} close={() => setInvoice(null)} />}
  </div>;
}
