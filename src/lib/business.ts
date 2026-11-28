export type CatalogProduct = { id: number; name: string; brand: string; unit: string; referenceRate: string; gstPercent: string };
export type Stock = CatalogProduct & { incoming: string; outgoing: string; available: string; minimumStock: string; lowStock: boolean };
export type Supplier = { id: number; name: string };
export type Invoice = {
  id: number; code: string; date: string; customerName: string; customerPhone: string; customerAddress: string;
  includesTax: boolean; status: string; paid: string; due: string; total: string; taxable: string; cgst: string; sgst: string;
  lines: { id: number; productName: string; brand: string; unit: string; quantity: string; saleRate: string; gstPercent: string; total: string }[];
};
export type InvoiceResults = { invoices: Invoice[]; total: number };

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
export const rupees = (input: string | number) => currency.format(Number(input));
export const dateKey = (input: string) => input.slice(0, 10);
export const billCode = (prefix: string, id: number, date: string) => prefix + '-' + date.slice(0, 4) + '-' + String(id).padStart(5, '0');

export function storeToday() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Kolkata',
  }).formatToParts(new Date());
  return ['year', 'month', 'day'].map((key) => parts.find((part) => part.type === key)?.value).join('-');
}

export function roundMoney(amount: number) {
  return Math.round((amount + Number.EPSILON * Math.abs(amount)) * 100) / 100;
}

export function message(failure: unknown) {
  return failure instanceof Error ? failure.message : 'Could not complete the request.';
}
