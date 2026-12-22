"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { InvoiceForm } from "@/components/invoice/InvoiceForm";

function CreateDocument() {
  const type = useSearchParams().get("type");
  // key: switching between quote and invoice must start a fresh form.
  return <InvoiceForm key={type ?? "invoice"} docType={type === "quote" ? "quote" : "invoice"} />;
}

export default function CreateInvoicePage() {
  return (
    <Suspense fallback={null}>
      <CreateDocument />
    </Suspense>
  );
}
