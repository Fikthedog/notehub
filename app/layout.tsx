import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = {
  title: 'Note Archive',
  description: 'Classroom notes and study guides for students.',
};
const themeScript = `(function(){try{var saved=localStorage.getItem('notehub-theme');var theme=saved==='light'||saved==='dark'?saved:(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');var contrast=localStorage.getItem('notehub-contrast')==='high'?'high':'normal';document.documentElement.dataset.theme=theme;document.documentElement.dataset.contrast=contrast;document.documentElement.style.colorScheme=theme}catch(e){}})()`;
export default function RootLayout({ children }: Readonly<{children:React.ReactNode}>) { return <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:themeScript}}/></head><body>{children}</body></html>; }
