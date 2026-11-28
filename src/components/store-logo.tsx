'use client';

import { useState } from 'react';

export function StoreLogo() {
  const [unavailable, setUnavailable] = useState(false);
  if (unavailable) return null;
  return <img className="store-logo" src="/api/backend/branding/logo" alt="Shree Ganesh Prasad Traders"
    width={1600} height={534} onError={() => setUnavailable(true)} />;
}
