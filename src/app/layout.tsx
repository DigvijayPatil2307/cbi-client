import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './workspace.css';

export const metadata: Metadata = {
  title: 'Shree Ganesh Prasad Traders',
  description: 'Billing and stock management',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en-IN"><body>{children}</body></html>;
}
