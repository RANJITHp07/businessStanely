"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { InvoiceForm } from "@/components/invoice/InvoiceForm";
import type { Invoice } from "@/lib/invoice";

export default function EditQuotePage() {
  const { id } = useParams<{ id: string }>();
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`/api/invoices/${id}`, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load invoice");
        if (data.invoice.docType !== "quote") throw new Error("Only quotes can be edited.");
        if (data.invoice.status === "Void") throw new Error("A void quote cannot be edited.");
        setInvoice(data.invoice);
      })
      .catch((err) => setError(err.message));
  }, [id]);

  if (error) return <p className="p-6 text-red-600">{error}</p>;
  if (!invoice) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-gray-500" />
      </div>
    );
  }
  return <InvoiceForm invoice={invoice} />;
}
