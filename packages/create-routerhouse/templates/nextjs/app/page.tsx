import Script from 'next/script';
import { QuoteBox } from './quote-box';

// The widget does the whole swap in the visitor's own wallet. The quote box underneath shows the server route
// (your key stays on the server) with every venue RouterHouse compared.
export default function Page() {
  return (
    <main>
      <Script src="/routerhouse-widget-0.1.0.js" strategy="afterInteractive" />
      {/* @ts-expect-error custom element from the widget script */}
      <routerhouse-swap chain="8453" sell="ETH" buy="USDC" theme="dark" />
      <QuoteBox />
    </main>
  );
}
