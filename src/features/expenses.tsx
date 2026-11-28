'use client';

import { useRef, useState, type FormEvent } from 'react';
import { api } from '@/lib/api';
import { dateKey, message, rupees, storeToday } from '@/lib/business';
import { useResource } from '@/lib/use-resource';
import { Picker } from '@/components/picker';
import { MONEY_MAX, plainNumber, requiredText } from '@/lib/form-validation';

type Expense = { id: number; date: string; category: string; description: string; amount: string };
const categories = ['Shop Rent', 'Electricity', 'Labor Salaries', 'Office & Tea', 'CUSTOM'];

export function Expenses() {
  const ledger = useResource<{ expenses: Expense[]; total: string }>('expenses');
  const [category, setCategory] = useState(categories[0]);
  const custom = category === 'CUSTOM';
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [posting, setPosting] = useState(false);
  const requestId = useRef<string | null>(null);

  async function post(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (posting) return;
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const invalid = requiredText(String(values.description ?? ''), 'Description') ||
      (custom ? requiredText(String(values.customCategory ?? ''), 'Custom category name') : '');
    const amount = String(values.amount ?? '');
    if (invalid || !plainNumber(amount, 2, 8) || Number(amount) < 1) {
      setError(invalid || 'Enter an amount of at least ₹1.00 with up to two decimal places.');
      setFeedback('');
      return;
    }
    setPosting(true);
    setError('');
    setFeedback('');
    requestId.current ??= crypto.randomUUID();
    try {
      await api('expenses', 'POST', { customCategory: '', ...values, requestId: requestId.current });
      requestId.current = null;
      form.reset();
      setCategory(categories[0]);
      ledger.refresh();
      setFeedback('Expense voucher recorded.');
    } catch (failure) { setError(message(failure)); }
    finally { setPosting(false); }
  }

  return <div className="catalog-grid">
    <section className="panel"><h2>Record shop expense</h2>
      <form className="form" onSubmit={post} onChange={() => { requestId.current = null; }}>
        <fieldset className="form" disabled={posting}>
          <Picker label="Category" name="category" value={category}
            options={categories.map((category) => ({ value: category, label: category === 'CUSTOM' ? 'Custom category' : category }))}
            onChange={(next) => { setCategory(next); requestId.current = null; }} />
          {custom && <label>Custom category name <input name="customCategory" required maxLength={100} /></label>}
          <label>Date <input type="date" name="date" required defaultValue={storeToday()} max={storeToday()} /></label>
          <label>Amount (₹) <input type="number" name="amount" required min="1" max={MONEY_MAX} step=".01" /></label>
          <label>Description or voucher note <input name="description" required maxLength={400} /></label>
          {error && <p className="error" role="alert">{error}</p>}
          {feedback && <p role="status">{feedback}</p>}
          <button className="primary" disabled={posting}>Record expense</button>
        </fieldset>
      </form>
    </section>
    <section className="panel"><h2>Shop expense ledger</h2>
      {ledger.error && <p className="error" role="alert">{ledger.error}</p>}
      <div className="table-scroll"><table><thead><tr><th>Voucher</th><th>Date</th><th>Category</th><th>Description</th><th>Amount</th></tr></thead>
        <tbody>{ledger.data?.expenses.map((row) => <tr key={row.id}><td>EXP-{row.id}</td><td>{dateKey(row.date)}</td><td>{row.category}</td><td>{row.description}</td><td>{rupees(row.amount)}</td></tr>)}</tbody>
      </table></div>
      {ledger.data && (ledger.data.expenses.length ? <p>Total {rupees(ledger.data.total)}</p> : <p>No expenses recorded.</p>)}
    </section>
  </div>;
}
