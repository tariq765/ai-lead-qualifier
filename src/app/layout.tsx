import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Receptionist & Lead Qualifier | 24/7 Booking Assistant",
  description:
    "24/7 AI Receptionist that qualifies leads, captures budgets, and books appointments automatically for Real Estate, Clinics, and Agencies.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
