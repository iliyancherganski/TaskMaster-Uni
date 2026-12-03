import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TaskMaster Uni — Бази от данни (PostgreSQL + Raw SQL)",
  description:
    "Опростена система за управление на проекти и задачи за курсов проект по Бази от данни — PostgreSQL, нормализирана 3NF схема, чисти параметризирани SQL заявки и съхранени процедури без ORM.",
  icons: {
    icon: "/logo.png",
    apple: "/logo.png",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="bg">
      <body className="font-sans min-h-screen bg-background text-foreground antialiased">
        {children}
      </body>
    </html>
  );
}
