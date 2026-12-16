"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Loader2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InvoiceDocument } from "@/components/invoice/InvoiceDocument";
import { getDisplayStatus, type Invoice, type InvoiceSettings } from "@/lib/invoice";

/** Opened in a new tab from the invoice page; prints itself once loaded. */
export default function InvoicePrintPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<{ invoice: Invoice; settings: InvoiceSettings } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`/api/invoices/${id}`, { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error((await res.json()).error || "Failed to load invoice");
        return res.json();
      })
      .then(setData)
      .catch((err) => setError(err.message));
  }, [id]);

  useEffect(() => {
    if (!data) return;
    document.title = data.invoice.invoiceNumber;
    // Let images (logo, signature) paint before the print dialog opens.
    const timer = setTimeout(() => window.print(), 600);
    return () => clearTimeout(timer);
  }, [data]);

  if (error) return <p className="m-auto text-red-600">{error}</p>;
  if (!data) return <Loader2 className="m-auto h-8 w-8 animate-spin text-gray-500" />;

  const status = getDisplayStatus(data.invoice);
  return (
    <div className="w-full min-h-screen overflow-auto bg-gray-100 print:min-h-0 print:overflow-visible print:bg-white">
      <div className="flex justify-center gap-2 py-4 print:hidden">
        <Button onClick={() => window.print()}>
          <Printer className="h-4 w-4 mr-2" /> Print / Save as PDF
        </Button>
      </div>
      <div className="invoice-print-sheet mx-auto mb-8 w-max shadow-md print:mb-0 print:shadow-none">
        <InvoiceDocument
          settings={data.settings}
          invoice={{
            ...data.invoice,
            statusLabel: status === "Draft" || status === "Void" ? status : undefined,
          }}
        />
      </div>
    </div>
  );
}
