"use client";

import { AuthGuard } from "@/components/AuthGuard";

// Outside the dashboard layout on purpose: the printed PDF has no sidebar or
// header, and a long invoice flows onto further pages.
export default function InvoicePrintLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <AuthGuard>{children}</AuthGuard>;
}
