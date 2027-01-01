"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { InvoiceForm } from "@/components/invoice/InvoiceForm";
import type { Invoice } from "@/lib/invoice";

function CreateDocument() {
  const params = useSearchParams();
  const type = params.get("type");
  const cloneId = params.get("clone");
  // A copy always starts as a quote, even when copied from an invoice.
  const docType = cloneId || type === "quote" ? "quote" : "invoice";
  // key: switching between quote and invoice must start a fresh form.
  return cloneId ? (
    <CloneDocument key={`${docType}-${cloneId}`} id={cloneId} docType={docType} />
  ) : (
    <InvoiceForm key={docType} docType={docType} />
  );
}

function CloneDocument({ id, docType }: { id: string; docType: "quote" | "invoice" }) {
  const [source, setSource] = useState<Invoice | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`/api/invoices/${id}`, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load the document to copy");
        setSource(data.invoice);
      })
      .catch((err) => setError(err.message));
  }, [id]);

  if (error) return <p className="p-6 text-red-600">{error}</p>;
  if (!source) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-gray-500" />
      </div>
    );
  }
  return <InvoiceForm source={source} docType={docType} />;
}

export default function CreateInvoicePage() {
  return (
    <Suspense fallback={null}>
      <CreateDocument />
    </Suspense>
  );
}
