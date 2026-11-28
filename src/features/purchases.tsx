'use client';

import { useState, type FormEvent } from 'react';
import { api } from '@/lib/api';
import { billCode, dateKey, message, roundMoney, rupees, storeToday, type CatalogProduct, type Supplier } from '@/lib/business';
import { useDraft } from '@/lib/use-draft';
import { useResource } from '@/lib/use-resource';
import { Picker } from '@/components/picker';
import { choices, findProducts, findSuppliers, productOption, supplierOption } from '@/lib/picker-options';
import { MONEY_MAX, QUANTITY_MAX, plainNumber } from '@/lib/form-validation';

const gstOptions = choices(['28', '18', '12', '5', '0']);

type Line = { productId: number; quantity: string; enteredRate: string; offerPercent: string; gstPercent: number };
type Draft = { requestId: string; supplierId: string; date: string; transport: string; hamali: string; lines: Line[] };
type Purchase = {
  id: number; date: string; supplierName: string; total: string;
  lines: { id: number; productName: string; brand: string; unit: string; quantity: string; netRate: string; offerPercent: string; base: string; gst: string; transport: string; hamali: string; landedRate: string; total: string }[];
};

const empty = (): Draft => ({ requestId: crypto.randomUUID(), supplierId: '', date: storeToday(), transport: '0', hamali: '0', lines: [] });
const prices = (line: Line) => {
  const net = roundMoney(Number(line.enteredRate) * (1 - Number(line.offerPercent) / 100));
  const base = roundMoney(Number(line.quantity) * net);
  return { net, base, gst: roundMoney(base * line.gstPercent / 100) };
};

export function Purchases() {
  const products = useResource<CatalogProduct[]>('products');
  const suppliers = useResource<Supplier[]>('suppliers');
  const history = useResource<Purchase[]>('purchases');
  const draft = useDraft('purchase', empty);
  const [productId, setProductId] = useState('');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState(false);
  const current = draft.data;
  if (!current) return <p role="status">{draft.feedback || 'Loading purchase draft…'}</p>;

  const product = products.data?.find((row) => row.id === Number(productId));
  const set = (patch: Partial<Draft>) => draft.update({ ...current, ...patch });
  const totals = current.lines.map(prices);
  const base = totals.reduce((sum, line) => sum + line.base, 0);
  const gst = totals.reduce((sum, line) => sum + line.gst, 0);
  const charges = Number(current.transport) + Number(current.hamali);

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!current || saving) return;
    setError('');
    if (!product) { setError('Choose a product.'); return; }
    const values = new FormData(event.currentTarget);
    const quantity = String(values.get('quantity') ?? '');
    const enteredRate = String(values.get('enteredRate') ?? '');
    const offerPercent = String(values.get('offerPercent') || '0');
    if (!plainNumber(quantity, 6, 7) || Number(quantity) <= 0) { setError('Enter a positive quantity with up to six decimal places.'); return; }
    if (!plainNumber(enteredRate, 2, 8)) { setError('Enter a purchase rate with up to two decimal places. Zero is allowed.'); return; }
    if (!plainNumber(offerPercent, 2, 3) || Number(offerPercent) > 100) { setError('Enter an offer from 0 to 100% with up to two decimal places.'); return; }
    if (current.lines.length >= 100) { setError('A purchase can contain up to 100 lines.'); return; }
    set({ lines: [...current.lines, {
      productId: product.id, quantity, enteredRate, offerPercent, gstPercent: Number(values.get('gstPercent')),
    }] });
  }

  async function post(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!current || saving) return;
    if (!suppliers.data?.some((entry) => String(entry.id) === current.supplierId)) { setError('Choose a supplier.'); return; }
    if ([current.transport, current.hamali].some((value) => value && !plainNumber(value, 2, 8))) {
      setError('Enter transportation and hamali as nonnegative amounts with up to two decimal places.');
      return;
    }
    setSaving(true);
    setError('');
    setFeedback('');
    try {
      const purchase = await api<Purchase>('purchases', 'POST', {
        ...current, supplierId: Number(current.supplierId), transport: current.transport || '0', hamali: current.hamali || '0',
      });
      draft.update(empty());
      history.refresh();
      products.refresh();
      setFeedback(billCode('PUR', purchase.id, purchase.date) + ' posted and stock updated.');
    } catch (failure) { setError(message(failure)); }
    finally { setSaving(false); }
  }

  return <div className="stack">
    {(error || products.error || suppliers.error || history.error) && <p role="alert" className="error">{error || products.error || suppliers.error || history.error}</p>}
    {feedback && <p role="status">{feedback}</p>}
    <section className="panel stack"><h2>Record incoming purchase</h2>
      <form className="form" id="purchase-post" onSubmit={post}>
        <fieldset className="fields" disabled={saving}>
          <label>Purchase date <input type="date" max={storeToday()} value={current.date} onChange={(e) => set({ date: e.target.value })} required /></label>
          <Picker label="Supplier" placeholder="Choose supplier" options={(suppliers.data ?? []).map(supplierOption)}
            value={current.supplierId} onChange={(id) => {
              set({ supplierId: id }); if (!suppliers.data?.some((row) => String(row.id) === id)) suppliers.refresh();
            }} find={findSuppliers} />
        </fieldset>
      </form>
      <form className="form" onSubmit={add} key={productId}>
        <div className="fields">
          <Picker label="Product and brand" placeholder="Choose product" options={(products.data ?? []).map(productOption)}
            value={productId} onChange={(id) => {
              setProductId(id); if (!products.data?.some((row) => String(row.id) === id)) products.refresh();
            }} find={findProducts} />
          <label>Quantity <input type="number" name="quantity" min=".000001" max={QUANTITY_MAX} step=".000001" defaultValue="1" required /></label>
          <label>Purchase rate (₹) <input type="number" name="enteredRate" min="0" max={MONEY_MAX} step=".01" defaultValue={product && Number(product.referenceRate) ? product.referenceRate : ''} required /></label>
          <label>Offer (%) <input type="number" name="offerPercent" min="0" max="100" step=".01" defaultValue="0" /></label>
          <Picker label="GST (%)" name="gstPercent" defaultValue={product?.gstPercent ?? '18'} options={gstOptions} />
        </div>
        <button disabled={saving}>Add product to purchase</button>
      </form>
      <div className="table-scroll"><table><thead><tr><th>Product</th><th>Quantity</th><th>Net rate</th><th>Base</th><th>GST</th><th>Action</th></tr></thead>
        <tbody>{current.lines.map((line, index) => <tr key={index}><td>{products.data?.find((item) => item.id === line.productId)?.name ?? line.productId}</td>
          <td>{line.quantity}</td><td>{rupees(totals[index].net)}</td><td>{rupees(totals[index].base)}</td><td>{rupees(totals[index].gst)}</td>
          <td><button disabled={saving} onClick={() => set({ lines: current.lines.filter((_, slot) => slot !== index) })}>Remove</button></td></tr>)}</tbody>
      </table></div>
      {!current.lines.length && <p>No purchase lines added.</p>}
      <fieldset className="fields form" disabled={saving}>
        <label>Transportation (₹) <input form="purchase-post" type="number" min="0" max={MONEY_MAX} step=".01" value={current.transport} onChange={(e) => set({ transport: e.target.value })} /></label>
        <label>Hamali (₹) <input form="purchase-post" type="number" min="0" max={MONEY_MAX} step=".01" value={current.hamali} onChange={(e) => set({ hamali: e.target.value })} /></label>
      </fieldset>
      <p>Base {rupees(base)} · GST {rupees(gst)} · Charges {rupees(charges)} · <strong>Total {rupees(base + gst + charges)}</strong></p>
      <div className="row"><button form="purchase-post" className="primary" disabled={saving || !current.lines.length}>Post purchase</button><span role="status">{draft.feedback}</span></div>
    </section>
    <section className="panel"><h2>Recorded purchases</h2>
      <div className="table-scroll"><table><thead><tr><th>Purchase</th><th>Supplier</th><th>Product</th><th>Quantity</th><th>Net rate · offer</th><th>Base · GST</th><th>Transport · hamali</th><th>Landed/unit</th><th>Total</th></tr></thead>
        <tbody>{history.data?.flatMap((purchase) => purchase.lines.map((line) => <tr key={line.id}>
          <td>{billCode('PUR', purchase.id, purchase.date)} · {dateKey(purchase.date)}</td><td>{purchase.supplierName}</td><td>{line.productName} · {line.brand}</td>
          <td>{line.quantity} {line.unit}</td><td>{rupees(line.netRate)} · {line.offerPercent}%</td><td>{rupees(line.base)} · {rupees(line.gst)}</td>
          <td>{rupees(line.transport)} · {rupees(line.hamali)}</td><td>{rupees(line.landedRate)}</td><td>{rupees(line.total)}</td>
        </tr>))}</tbody></table></div>
      {history.data?.length === 0 && <p>No purchases yet.</p>}
    </section>
  </div>;
}
