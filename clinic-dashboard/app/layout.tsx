import type { Metadata } from "next";
import "./globals.css";
import "./desk.css";

export const metadata: Metadata = {
  title: "Cedar Grove | Reception Desk",
  description: "Maya's reception desk: conversations, appointments, and patient follow-up. Fictional clinic demo.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
