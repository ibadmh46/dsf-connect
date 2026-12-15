import type { Metadata, Viewport } from 'next';
import { Hind_Siliguri } from 'next/font/google';
import './globals.css';

const hindSiliguri = Hind_Siliguri({
  subsets: ['bengali', 'latin'],
  weight: ['400', '500', '600', '700'],
});

export const viewport: Viewport = {
  themeColor: '#060807',
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL('https://dsf-connect.vercel.app'),
  manifest: '/manifest.json',
  title: 'DSF Connect • দরবার স্পেশাল ফোর্স',
  description:
    'বিশ্ব জাকের মঞ্জিল, আটরশি • দরবার স্পেশাল ফোর্স (DSF)-এর অফিসিয়াল ডিউটি, লাইভ ম্যাপ, জরুরি বার্তা ও উপস্থিতি পোর্টাল।',
  icons: {
    icon: '/dsf-logo.jpg',
    shortcut: '/dsf-logo.jpg',
    apple: '/dsf-logo.jpg',
  },
  openGraph: {
    title: 'DSF Connect • দরবার স্পেশাল ফোর্স',
    description:
      'বিশ্ব জাকের মঞ্জিল, আটরশি • দরবার স্পেশাল ফোর্স (DSF)-এর ডিজিটাল কমান্ড ও সদস্য পোর্টাল।',
    url: 'https://dsf-connect.vercel.app',
    siteName: 'DSF Connect',
    images: [
      {
        url: '/dsf-logo.jpg',
        width: 800,
        height: 800,
        alt: 'DSF Logo',
      },
    ],
    locale: 'bn_BD',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'DSF Connect • দরবার স্পেশাল ফোর্স',
    description: 'বিশ্ব জাকের মঞ্জিল, আটরশি • দরবার স্পেশাল ফোর্স (DSF)',
    images: ['/dsf-logo.jpg'],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="bn" className="dark">
      <body className={`${hindSiliguri.className} bg-[#060807] text-white antialiased`}>
        {children}
      </body>
    </html>
  );
}