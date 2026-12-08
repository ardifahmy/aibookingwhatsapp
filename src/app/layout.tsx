import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Booking WhatsApp — Otomatisasi Jadwal Bisnis",
  description:
    "Asisten AI WhatsApp multi-tenant untuk cek slot kosong, buat booking otomatis, dan pengingat H-1.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="antialiased bg-slate-50 text-slate-900">
        {children}
      </body>
    </html>
  );
}
