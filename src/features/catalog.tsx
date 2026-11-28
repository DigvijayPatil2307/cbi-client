'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { api } from '@/lib/api';
import { Picker } from '@/components/picker';
import { choices } from '@/lib/picker-options';
import { contactError, gstinError, requiredText } from '@/lib/form-validation';

const units = choices(['Bags', 'Kilograms', 'Grams', 'Pieces', 'Liters', 'Boxes', 'Meters']);

type Product = { id: number; name: string; brand: string; unit: string; packageDetails: string };
type Supplier = { id: number; name: string; phone: string; gstin: string | null; location: string | null };
type Tab = 'products' | 'suppliers';

export function Catalog() {
  const [tab, setTab] = useState<Tab>('products');
  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  async function refresh() {
    setLoading(true);
    try {
      const [productList, supplierList] = await Promise.all([api<Product[]>('products'), api<Supplier[]>('suppliers')]);
      setProducts(productList);
      setSuppliers(supplierList);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not load the catalog.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void refresh(); }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    setSaving(true);
    setError('');
    setFeedback('');
    try {
      const values = Object.fromEntries(new FormData(form));
      const get = (name: string) => String(values[name] ?? '');
      const invalid = requiredText(get('name'), tab === 'products' ? 'Product name' : 'Supplier company name') ||
        (tab === 'products' ? requiredText(get('brand'), 'Brand') : contactError(get('phone')) || gstinError(get('gstin')));
      if (invalid) throw new Error(invalid);
      if (tab === 'products') {
        const product = await api<Product>(tab, 'POST', values);
        setProducts((current) => [...current, product]);
        setFeedback('Product added.');
      } else {
        const supplier = await api<Supplier>(tab, 'POST', values);
        setSuppliers((current) => [...current, supplier]);
        setFeedback('Supplier added.');
      }
      form.reset();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save.');
    } finally {
      setSaving(false);
    }
  }

  function switchTab(next: Tab) {
    setTab(next);
    setError('');
    setFeedback('');
  }

  const isProduct = tab === 'products';
  return <section>
    <div className="tabs" role="group" aria-label="Catalog view">
      <button disabled={saving} aria-pressed={isProduct} onClick={() => switchTab('products')}>Products & Brands</button>
      <button disabled={saving} aria-pressed={!isProduct} onClick={() => switchTab('suppliers')}>Suppliers Directory</button>
    </div>
    <div className="catalog-grid">
      <section className="panel">
        <h2>{isProduct ? 'Add product' : 'Register supplier'}</h2>
        <form onSubmit={save} className="form" key={tab}>
          <label>{isProduct ? 'Product name' : 'Supplier company name'} <input name="name" required maxLength={isProduct ? 120 : 160} /></label>
          {isProduct ? <>
            <label>Brand <input name="brand" required maxLength={120} /></label>
            <Picker label="Unit" name="unit" options={units} />
            <label>Package details <input name="packageDetails" maxLength={160} /></label>
          </> : <>
            <label>Phone <input name="phone" type="tel" required maxLength={30} /></label>
            <label>GSTIN <input name="gstin" maxLength={30} autoCapitalize="characters" placeholder="Optional, 15 characters" /></label>
            <label>City / Address <input name="location" maxLength={240} /></label>
          </>}
          {error && <p className="error" role="alert">{error}</p>}
          {feedback && <p role="status">{feedback}</p>}
          <button className="primary" disabled={saving}>{saving ? 'Saving…' : isProduct ? 'Save product' : 'Register supplier'}</button>
        </form>
      </section>
      <section className="panel table-panel">
        <h2>{isProduct ? 'Product catalog' : 'Registered suppliers'}</h2>
        {loading ? <p role="status">Loading catalog…</p>
          : isProduct ? <div className="table-scroll"><table><thead><tr><th>Product</th><th>Brand</th><th>Unit</th><th>Package</th></tr></thead>
            <tbody>{products.length ? products.map((p) => <tr key={p.id}><td>{p.name}</td><td>{p.brand}</td><td>{p.unit}</td><td>{p.packageDetails}</td></tr>) : <tr><td colSpan={4}>No products yet.</td></tr>}</tbody></table></div>
          : <div className="table-scroll"><table><thead><tr><th>Supplier</th><th>Phone</th><th>GSTIN</th><th>Location</th></tr></thead>
            <tbody>{suppliers.length ? suppliers.map((s) => <tr key={s.id}><td>{s.name}</td><td>{s.phone}</td><td>{s.gstin || 'Unregistered'}</td><td>{s.location || '—'}</td></tr>) : <tr><td colSpan={4}>No suppliers yet.</td></tr>}</tbody></table></div>}
      </section>
    </div>
  </section>;
}
