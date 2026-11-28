'use client';

import { useEffect, useRef } from 'react';
import { dateKey, rupees, type Invoice } from '@/lib/business';

export function InvoicePreview({ invoice, close }: { invoice: Invoice; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const modal = dialog.current;
    modal?.showModal();
    return () => { modal?.close(); };
  }, []);
  return <dialog ref={dialog} className="invoice-dialog" onCancel={(event) => { event.preventDefault(); close(); }} aria-labelledby="invoice-title">
    <div className="invoice-actions">
      <button onClick={close}>Close</button>
      <button onClick={() => window.print()}>Print</button>
      <a className="button primary" href={'/api/backend/invoices/' + invoice.id + '/pdf'} download={invoice.code + '.pdf'}>Download PDF</a>
    </div>
    <article className="printable-invoice">
      <header className="invoice-header"><div><h2 lang="mr">श्री गणेश प्रसाद ट्रेडर्स</h2>
        <p lang="mr">बांधकामासाठी लागणारे सर्व प्रकारचे केमिकल्स मिळतील.</p>
        <p>9168928781</p><small>Kerakoll · Dr. Fixit · JK Cement TileMaxX · Araldite · MAPIS · Redwop</small></div>
        <h2 id="invoice-title">INVOICE</h2></header>
      <div className="invoice-meta"><strong>{invoice.code}</strong><span>{dateKey(invoice.date)}</span><span>{invoice.status === 'PAID' ? 'Fully paid' : invoice.status === 'PARTIAL' ? 'Partially paid' : 'Unpaid / credit'}</span></div>
      <div className="invoice-parties">
        <div><h3>Invoice to</h3><strong>{invoice.customerName}</strong><br />{invoice.customerPhone}<br />{invoice.customerAddress}</div>
        <div><h3>Payment summary</h3><div>Paid {rupees(invoice.paid)}</div><div>Due {rupees(invoice.due)}</div></div>
      </div>
      <table><thead><tr><th>Item description</th><th>Quantity</th><th>Rate</th><th>Amount</th></tr></thead>
        <tbody>{invoice.lines.map((line) => <tr key={line.id}><td><strong>{line.productName}</strong><br /><small>{line.brand} · {invoice.includesTax ? 'GST ' + line.gstPercent + '%' : 'GST excluded'}</small></td>
          <td>{line.quantity} {line.unit}</td><td>{rupees(line.saleRate)}</td><td>{rupees(line.total)}</td></tr>)}</tbody>
      </table>
      <dl className="invoice-totals"><dt>Subtotal</dt><dd>{rupees(invoice.taxable)}</dd><dt>CGST</dt><dd>{rupees(invoice.cgst)}</dd><dt>SGST</dt><dd>{rupees(invoice.sgst)}</dd><dt>Total</dt><dd>{rupees(invoice.total)}</dd></dl>
      <footer><strong>Terms and conditions</strong>
        <ol><li>Full payment is required within 7 days from invoice date.</li><li>Goods once sold will not be returned without prior authorization.</li><li>Statutory CGST and SGST are applied where applicable.</li></ol>
        <p lang="mr">श्री गणेश प्रसाद ट्रेडर्स</p><strong>Authorized signatory</strong>
      </footer>
    </article>
  </dialog>;
}
