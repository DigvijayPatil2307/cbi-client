import { api } from './api';
import type { CatalogProduct, Supplier } from './business';

export const choices = (labels: readonly string[]) => labels.map((label) => ({ label, value: label }));
export const productOption = (row: CatalogProduct) => ({ value: String(row.id), label: row.name + ' · ' + row.brand + ' (' + row.unit + ')' });
export const supplierOption = (row: Supplier) => ({ value: String(row.id), label: row.name });
export const findProducts = async (query: string) =>
  (await api<CatalogProduct[]>('products?search=' + encodeURIComponent(query))).map(productOption);
export const findSuppliers = async (query: string) =>
  (await api<Supplier[]>('suppliers?search=' + encodeURIComponent(query))).map(supplierOption);
