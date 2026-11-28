'use client';

import { useState } from 'react';
import { billCode, dateKey, rupees, storeToday } from '@/lib/business';
import { useResource } from '@/lib/use-resource';

type Profit = { sales: string; cost: string; expenses: string; net: string; bills: number };
type Report = {
  today: string;
  days: Record<string, Profit>;
  months: Record<string, Profit>;
  gross: Profit;
  bills: { id: number; date: string; customerName: string; taxable: string; cost: string; margin: string;
    lines: { id: number; productName: string; unit: string; quantity: string; saleRate: string; referenceRate: string; spread: string }[] }[];
};

const zero: Profit = { sales: '0', cost: '0', expenses: '0', net: '0', bills: 0 };
const formatMonth = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const monthDate = (key: string) => new Date(key + '-01T00:00:00Z');

function shiftMonth(key: string, offset: number) {
  const date = monthDate(key);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
}

export function ProfitReports() {
  const report = useResource<Report>('reports/profit');
  const [selected, setSelected] = useState<string | null>(null);
  const [range, setRange] = useState(1);
  const picked = selected ?? report.data?.today ?? storeToday();
  const month = picked.slice(0, 7);
  if (!report.data) return report.error ? <p role="alert" className="error">{report.error}</p> : <p>Loading profitability…</p>;
  const { days, months, bills, gross } = report.data;
  const initialDate = monthDate(month);
  const across = initialDate.getUTCDay();
  const dayCount = new Date(Date.UTC(initialDate.getUTCFullYear(), initialDate.getUTCMonth() + 1, 0)).getUTCDate();
  const day = days[picked] ?? zero;
  const portfolio = Array.from({ length: range }, (_, index) => {
    const key = shiftMonth(month, index - range + 1);
    return { key, ...(months[key] ?? zero) };
  });
  const total = (field: 'sales' | 'cost' | 'expenses' | 'net') => portfolio.reduce((sum, row) => sum + Number(row[field]), 0);

  return <div className="stack">
    <section className="panel"><div className="row"><h2>Daily profit and loss calendar</h2>
      <div className="row"><button aria-label="Previous month" onClick={() => setSelected(shiftMonth(month, -1) + '-01')}>‹</button>
      <strong>{formatMonth.format(initialDate)}</strong><button aria-label="Next month" onClick={() => setSelected(shiftMonth(month, 1) + '-01')}>›</button></div></div>
      <div className="calendar">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((label) => <strong key={label}>{label}</strong>)}
        {Array.from({ length: across }, (_, index) => <span key={'empty' + index} />)}
        {Array.from({ length: dayCount }, (_, index) => {
          const key = month + '-' + String(index + 1).padStart(2, '0');
          const values = days[key];
          return <button key={key} aria-pressed={key === picked} onClick={() => setSelected(key)}
            className={Number(values?.net ?? 0) < 0 ? 'loss-day' : Number(values?.net ?? 0) > 0 ? 'profit-day' : ''}>
            <span>{index + 1}</span><small>{values ? rupees(values.net) : '—'}</small></button>;
        })}
      </div>
      <h3>{picked}</h3>
      <p>Taxable sales {rupees(day.sales)} · Reference cost {rupees(day.cost)} · Expenses {rupees(day.expenses)} · <strong>Net {rupees(day.net)}</strong> · {day.bills} invoices</p>
    </section>
    <section className="panel"><h2>Profit portfolio</h2>
      <div className="tabs" role="group" aria-label="Portfolio range">{[1, 3, 6, 12].map((count) =>
        <button key={count} aria-pressed={range === count} onClick={() => setRange(count)}>{count === 12 ? '1 year' : count + (count === 1 ? ' month' : ' months')}</button>)}</div>
      <p>Sales {rupees(total('sales'))} · Costs and expenses {rupees(total('cost') + total('expenses'))} · <strong>Net {rupees(total('net'))}</strong></p>
      <div className="table-scroll"><table><thead><tr><th>Month</th><th>Sales</th><th>Product cost</th><th>Expenses</th><th>Net</th></tr></thead>
        <tbody>{portfolio.map((row) => <tr key={row.key}><td>{formatMonth.format(monthDate(row.key))}</td><td>{rupees(row.sales)}</td><td>{rupees(row.cost)}</td><td>{rupees(row.expenses)}</td><td>{rupees(row.net)}</td></tr>)}</tbody>
      </table></div>
    </section>
    <section className="panel"><h2>All-time bill-level gross margin</h2>
      <p>Taxable revenue {rupees(gross.sales)} · Reference cost {rupees(gross.cost)} · <strong>Gross margin {rupees(gross.net)}</strong></p>
      <div className="table-scroll"><table><thead><tr><th>Invoice</th><th>Customer</th><th>Line breakdown</th><th>Taxable sale</th><th>Reference cost</th><th>Gross margin</th></tr></thead>
        <tbody>{bills.map((bill) => <tr key={bill.id}><td>{billCode('INV', bill.id, bill.date)} · {dateKey(bill.date)}</td><td>{bill.customerName}</td>
          <td>{bill.lines.map((line) => <div key={line.id}>{line.productName} · {line.quantity} {line.unit} · Buy {rupees(line.referenceRate)} · Sell {rupees(line.saleRate)} · Spread {rupees(line.spread)}/unit</div>)}</td>
          <td>{rupees(bill.taxable)}</td><td>{rupees(bill.cost)}</td><td>{rupees(bill.margin)}</td></tr>)}</tbody>
      </table></div>{!bills.length && <p>No invoices yet.</p>}
    </section>
  </div>;
}
