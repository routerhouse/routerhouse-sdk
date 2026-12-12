import './globals.css';

export const metadata = { title: 'Swap with RouterHouse', icons: { icon: 'data:,' } };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en" data-theme="dark"><body>{children}</body></html>);
}
