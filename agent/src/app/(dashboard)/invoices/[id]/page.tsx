"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "react-toastify";
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Copy,
  Download,
  Edit,
  FileCheck2,
  IndianRupee,
  Loader2,
  Mail,
  Send,
  Star,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { downloadInvoicePdf } from "@/lib/invoicePdf";
import { DocHistory } from "@/components/invoice/DocHistory";
import { InvoiceDocument } from "@/components/invoice/InvoiceDocument";
import { ScaledPreview } from "@/components/invoice/ScaledPreview";
import {
  addDays,
  formatDate,
  termLabelForDays,
  formatMoney,
  getDisplayStatus,
  PAYMENT_MODES,
  STATUS_STYLES,
  toDateInput,
  type Invoice,
  type InvoiceSettings,
} from "@/lib/invoice";

export default function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [settings, setSettings] = useState<InvoiceSettings | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pdfRef = useRef<HTMLDivElement>(null);
  const isQuote = invoice?.docType === "quote";

  const downloadPdf = async () => {
    if (!pdfRef.current || !invoice) return;
    setBusy(true);
    try {
      await downloadInvoicePdf(pdfRef.current, `${invoice.invoiceNumber}.pdf`);
    } catch {
      toast.error("Could not generate PDF");
    } finally {
      setBusy(false);
    }
  };
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [convertOpen, setConvertOpen] = useState(false);
  const [convertDue, setConvertDue] = useState("");
  const [confirm, setConfirm] = useState<"" | "void" | "delete">("");
  const [payment, setPayment] = useState({
    amount: "",
    date: toDateInput(),
    mode: "Bank Transfer",
    reference: "",
    notes: "",
  });

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/invoices/${id}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load invoice");
      setInvoice(data.invoice);
      setSettings(data.settings);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load invoice");
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const request = async (url: string, init: RequestInit, success: string) => {
    setBusy(true);
    try {
      const res = await fetch(url, {
        ...init,
        headers: { "Content-Type": "application/json" },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Something went wrong");
      toast.success(success);
      return data;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const markSent = async () => {
    const data = await request(
      `/api/invoices/${id}`,
      { method: "PUT", body: JSON.stringify({ action: "send" }) },
      isQuote ? "Quote marked as sent" : "Invoice marked as sent",
    );
    if (data) setInvoice(data);
  };

  const toggleFavourite = async () => {
    const favourite = !invoice?.isFavourite;
    const data = await request(
      `/api/invoices/${id}`,
      { method: "PUT", body: JSON.stringify({ action: "favourite", favourite }) },
      favourite ? "Added to favourites" : "Removed from favourites",
    );
    if (data) setInvoice(data);
  };

  const openConvert = () => {
    setConvertDue(addDays(toDateInput(), settings?.paymentTermsDays ?? 15));
    setConvertOpen(true);
  };

  const convertQuote = async () => {
    if (!convertDue) return toast.error("Enter a due date");
    const data = await request(
      `/api/invoices/${id}`,
      { method: "PUT", body: JSON.stringify({
          action: "convert",
          dueDate: convertDue,
          // Named only while the due date is still the template's default.
          paymentTerms:
            settings && convertDue === addDays(toDateInput(), settings.paymentTermsDays)
              ? termLabelForDays(settings.paymentTermsDays)
              : "",
        }),
      },
      "Quote converted to invoice",
    );
    if (data) {
      setInvoice(data);
      setConvertOpen(false);
    }
  };

  const voidInvoice = async () => {
    const data = await request(
      `/api/invoices/${id}`,
      { method: "PUT", body: JSON.stringify({ action: "void" }) },
      isQuote ? "Quote voided" : "Invoice voided",
    );
    if (data) setInvoice(data);
    setConfirm("");
  };

  const deleteInvoice = async () => {
    const data = await request(`/api/invoices/${id}`, { method: "DELETE" }, "Draft deleted");
    setConfirm("");
    if (data) router.push("/invoices");
  };

  const recordPayment = async () => {
    const data = await request(
      `/api/invoices/${id}/payments`,
      { method: "POST", body: JSON.stringify({ ...payment, amount: Number(payment.amount) }) },
      "Payment recorded",
    );
    if (data) {
      setInvoice(data);
      setPaymentOpen(false);
    }
  };

  // Shortcut for "paid in full today"; removing the payment below undoes it.
  const markPaid = async () => {
    if (!invoice) return;
    const data = await request(
      `/api/invoices/${id}/payments`,
      {
        method: "POST",
        body: JSON.stringify({ amount: invoice.balanceDue, date: toDateInput(), mode: "Other" }),
      },
      "Invoice marked as paid",
    );
    if (data) setInvoice(data);
  };

  const removePayment = async (index: number) => {
    const data = await request(
      `/api/invoices/${id}/payments?index=${index}`,
      { method: "DELETE" },
      "Payment removed",
    );
    if (data) setInvoice(data);
  };

  const openPayment = () => {
    if (!invoice) return;
    setPayment({
      amount: String(invoice.balanceDue),
      date: toDateInput(),
      mode: "Bank Transfer",
      reference: "",
      notes: "",
    });
    setPaymentOpen(true);
  };

  const emailInvoice = () => {
    if (!invoice) return;
    const word = isQuote ? (settings?.quoteTitle || "Quotation").toLowerCase() : "invoice";
    const subject = `${word[0].toUpperCase() + word.slice(1)} ${invoice.invoiceNumber} from ${settings?.businessName || "us"}`;
    const body = [
      `Dear ${invoice.customerName},`,
      "",
      isQuote
        ? `Please find ${word} ${invoice.invoiceNumber} for ${formatMoney(invoice.total, invoice.currency)}${invoice.validUntil ? `, valid until ${formatDate(invoice.validUntil)}` : ""}.`
        : `Please find invoice ${invoice.invoiceNumber} for ${formatMoney(invoice.total, invoice.currency)}, due on ${formatDate(invoice.dueDate)}.`,
      ...(isQuote ? [] : [`Balance due: ${formatMoney(invoice.balanceDue, invoice.currency)}.`]),
      "",
      `The ${word} PDF is attached.`,
      "",
      "Regards,",
      settings?.businessName || "",
    ].join("\n");
    window.location.href = `mailto:${invoice.customerEmail ?? ""}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  if (error) return <p className="p-6 text-red-600">{error}</p>;
  if (!invoice || !settings) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-gray-500" />
      </div>
    );
  }

  const money = (value: number) => formatMoney(value, invoice.currency);
  const status = getDisplayStatus(invoice);
  const isVoid = invoice.status === "Void";

  return (
    <div className="container mx-auto p-4 md:p-6 max-w-[1400px]">
      <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div className="flex items-start gap-3">
          <Button variant="ghost" size="icon" onClick={() => router.push("/invoices")} aria-label="Back">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold">{invoice.invoiceNumber}</h1>
              <Badge variant="outline" className={STATUS_STYLES[status]}>
                {status}
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground mt-1">
              {invoice.customerName}
              {isQuote
                ? invoice.validUntil
                  ? ` · Valid until ${formatDate(invoice.validUntil)}`
                  : ""
                : ` · Due ${formatDate(invoice.dueDate)}`}
              {!isQuote && invoice.quoteNumber ? ` · From quote ${invoice.quoteNumber}` : ""}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={toggleFavourite} disabled={busy}>
            <Star className={`h-4 w-4 mr-2 ${invoice.isFavourite ? "fill-amber-400 text-amber-500" : ""}`} />
            {invoice.isFavourite ? "Favourited" : "Favourite"}
          </Button>
          <Link href={`/invoices/create?type=quote&clone=${id}`}>
            <Button variant="outline" size="sm">
              <Copy className="h-4 w-4 mr-2" /> Clone
            </Button>
          </Link>
          {isQuote && !isVoid && (
            <Link href={`/invoices/${id}/edit`}>
              <Button variant="outline" size="sm">
                <Edit className="h-4 w-4 mr-2" /> Edit
              </Button>
            </Link>
          )}
          <Button variant="outline" size="sm" onClick={downloadPdf} disabled={busy}>
            <Download className="h-4 w-4 mr-2" /> PDF
          </Button>
          <Button variant="outline" size="sm" onClick={emailInvoice}>
            <Mail className="h-4 w-4 mr-2" /> Email
          </Button>
          {(invoice.status === "Draft" || invoice.status === "Unpaid") && (
            <Button size="sm" variant="outline" onClick={markSent} disabled={busy}>
              <Send className="h-4 w-4 mr-2" /> Mark as Sent
            </Button>
          )}
          {isQuote && !isVoid && (
            <Button size="sm" className="bg-green-600 hover:bg-green-700" onClick={openConvert} disabled={busy}>
              <FileCheck2 className="h-4 w-4 mr-2" /> Convert to Invoice
            </Button>
          )}
          {!isQuote && !isVoid && invoice.status !== "Draft" && invoice.balanceDue > 0 && (
            <Button size="sm" className="bg-green-600 hover:bg-green-700" onClick={markPaid} disabled={busy}>
              <CheckCircle2 className="h-4 w-4 mr-2" /> Mark as Paid
            </Button>
          )}
          {!isQuote && !isVoid && invoice.balanceDue > 0 && (
            <Button size="sm" onClick={openPayment} disabled={busy}>
              <IndianRupee className="h-4 w-4 mr-2" /> Record Payment
            </Button>
          )}
          {!isVoid && invoice.status !== "Draft" && invoice.amountPaid === 0 && (
            <Button size="sm" variant="outline" className="text-red-600" onClick={() => setConfirm("void")}>
              <Ban className="h-4 w-4 mr-2" /> Void
            </Button>
          )}
          {invoice.status === "Draft" && (
            <Button size="sm" variant="outline" className="text-red-600" onClick={() => setConfirm("delete")}>
              <Trash2 className="h-4 w-4 mr-2" /> Delete
            </Button>
          )}
        </div>
      </div>

      <div aria-hidden className="fixed -left-[10000px] top-0">
        <div ref={pdfRef} className="w-max bg-white">
          <InvoiceDocument
            settings={settings}
            invoice={{
              ...invoice,
              statusLabel: status === "Draft" || status === "Void" ? status : undefined,
            }}
          />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          <ScaledPreview>
            <InvoiceDocument
              settings={settings}
              invoice={{
                ...invoice,
                statusLabel: status === "Draft" || status === "Void" ? status : undefined,
              }}
            />
          </ScaledPreview>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <SummaryRow label="Total" value={money(invoice.total)} bold={isQuote} />
              {!isQuote && <SummaryRow label="Paid" value={money(invoice.amountPaid)} />}
              {!isQuote && <SummaryRow label="Balance due" value={money(invoice.balanceDue)} bold />}
              <SummaryRow label={isQuote ? "Quote date" : "Invoice date"} value={formatDate(invoice.invoiceDate)} />
              {isQuote ? (
                invoice.validUntil && <SummaryRow label="Valid until" value={formatDate(invoice.validUntil)} />
              ) : (
                <SummaryRow label="Due date" value={formatDate(invoice.dueDate)} />
              )}
              {!isQuote && invoice.quoteNumber && <SummaryRow label="Quote number" value={invoice.quoteNumber} />}
              {invoice.sentAt && <SummaryRow label="Sent on" value={formatDate(invoice.sentAt)} />}
              {invoice.voidAt && <SummaryRow label="Voided on" value={formatDate(invoice.voidAt)} />}
            </CardContent>
          </Card>

          {!isQuote && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Payments received</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {invoice.payments.length === 0 && <p className="text-muted-foreground">No payments yet.</p>}
              {invoice.payments.map((p, index) => (
                <div key={index} className="flex items-start justify-between gap-2 border-b pb-2 last:border-0">
                  <div>
                    <p className="font-medium">{money(p.amount)}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(p.date)} · {p.mode}
                      {p.reference ? ` · ${p.reference}` : ""}
                    </p>
                    {p.notes && <p className="text-xs">{p.notes}</p>}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-red-600"
                    onClick={() => removePayment(index)}
                    disabled={busy}
                    aria-label="Remove payment"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
          )}
        </div>
      </div>

      <DocHistory id={id} version={invoice} />

      <Dialog open={convertOpen} onOpenChange={setConvertOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Convert {invoice.invoiceNumber} to an invoice</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label>Due date *</Label>
            <Input
              type="date"
              value={convertDue}
              min={toDateInput()}
              onChange={(e) => setConvertDue(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              This quote becomes a tax invoice dated today with the next invoice number. It will no longer appear
              under Quotes.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConvertOpen(false)}>
              Cancel
            </Button>
            <Button onClick={convertQuote} disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Convert to invoice
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={paymentOpen} onOpenChange={setPaymentOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record payment for {invoice.invoiceNumber}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Amount received ({invoice.currency || "INR"})</Label>
              <Input
                type="number"
                min="0"
                step="any"
                value={payment.amount}
                onChange={(e) => setPayment({ ...payment, amount: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">Balance due: {money(invoice.balanceDue)}</p>
            </div>
            <div className="space-y-2">
              <Label>Payment date</Label>
              <Input
                type="date"
                value={payment.date}
                onChange={(e) => setPayment({ ...payment, date: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Payment mode</Label>
              <Select value={payment.mode} onValueChange={(mode) => setPayment({ ...payment, mode })}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAYMENT_MODES.map((mode) => (
                    <SelectItem key={mode} value={mode}>
                      {mode}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Reference / UTR</Label>
              <Input
                value={payment.reference}
                onChange={(e) => setPayment({ ...payment, reference: e.target.value })}
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>Notes</Label>
              <Input value={payment.notes} onChange={(e) => setPayment({ ...payment, notes: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPaymentOpen(false)}>
              Cancel
            </Button>
            <Button onClick={recordPayment} disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Save payment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!confirm} onOpenChange={(open) => !open && setConfirm("")}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm === "void" ? (isQuote ? "Void this quote?" : "Void this invoice?") : "Delete this draft?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "void"
                ? "The invoice stays in your records with status Void and its number is not reused. This cannot be undone."
                : "The draft will be removed permanently."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              onClick={confirm === "void" ? voidInvoice : deleteInvoice}
            >
              {confirm === "void" ? (isQuote ? "Void quote" : "Void invoice") : "Delete draft"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function SummaryRow({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className={bold ? "font-bold" : "font-medium"}>{value}</span>
    </div>
  );
}
