"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "react-toastify";
import { Copy, FileText, Loader2, Plus, Search, LayoutTemplate, Package, Star } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  formatDate,
  formatINR,
  formatMoney,
  getDisplayStatus,
  STATUS_STYLES,
  type InvoiceStatus,
} from "@/lib/invoice";

interface InvoiceRow {
  id: string;
  currency?: string | null;
  cgst?: number;
  sgst?: number;
  igst?: number;
  exchangeRate?: number | null;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate?: string | null;
  docType?: string | null;
  validUntil?: string | null;
  status: string;
  isFavourite?: boolean | null;
  customerName: string;
  customerEmail?: string | null;
  total: number;
  amountPaid: number;
  balanceDue: number;
  payments: { amount: number; date: string }[];
}

const STATUS_FILTERS: ("All" | InvoiceStatus)[] = [
  "All",
  "Draft",
  "Unpaid",
  "Sent",
  "Partially Paid",
  "Overdue",
  "Paid",
  "Void",
];

const QUOTE_STATUS_FILTERS = ["All", "Draft", "Sent", "Void"];

export default function InvoicesPage() {
  const [allDocs, setDocs] = useState<InvoiceRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/invoices", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : []))
      .then(setDocs)
      .catch(() => setDocs([]))
      .finally(() => setLoading(false));
  }, []);

  const toggleFavourite = async (id: string, favourite: boolean) => {
    const apply = (value: boolean) =>
      setDocs((prev) => prev.map((d) => (d.id === id ? { ...d, isFavourite: value } : d)));
    apply(favourite);
    const res = await fetch(`/api/invoices/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "favourite", favourite }),
    }).catch(() => null);
    if (!res?.ok) {
      apply(!favourite);
      toast.error("Could not update favourite");
    }
  };

  const withStatus = (list: InvoiceRow[]) => list.map((d) => ({ ...d, displayStatus: getDisplayStatus(d) }));
  const quotes = useMemo(() => withStatus(allDocs.filter((d) => d.docType === "quote")), [allDocs]);
  const invoices = useMemo(() => withStatus(allDocs.filter((d) => d.docType !== "quote")), [allDocs]);

  const summary = useMemo(() => {
    const now = new Date();
    // Cards are in rupees, so foreign amounts convert at the invoice's rate.
    const inr = (row: InvoiceRow, value: number) => value * (row.exchangeRate || 1);
    const open = invoices.filter((r) => r.displayStatus !== "Draft" && r.displayStatus !== "Void");
    return {
      outstanding: open.reduce((sum, r) => sum + inr(r, r.balanceDue), 0),
      overdue: invoices
        .filter((r) => r.displayStatus === "Overdue")
        .reduce((sum, r) => sum + inr(r, r.balanceDue), 0),
      overdueCount: invoices.filter((r) => r.displayStatus === "Overdue").length,
      collectedThisMonth: invoices
        .flatMap((r) => (r.payments ?? []).map((p) => ({ ...p, amount: inr(r, p.amount) })))
        .filter((p) => {
          const d = new Date(p.date);
          return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
        })
        .reduce((sum, p) => sum + p.amount, 0),
      drafts: invoices.filter((r) => r.displayStatus === "Draft").length,
    };
  }, [invoices]);

  return (
    <div className="container mx-auto p-4 md:p-6 max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Quotes &amp; Invoices</h1>
          <p className="text-sm text-muted-foreground">
            Prepare quotes, convert accepted ones to invoices, and track payments.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/invoices/products">
            <Button variant="outline">
              <Package className="h-4 w-4 mr-2" /> Product Templates
            </Button>
          </Link>
          <Link href="/invoices/templates">
            <Button variant="outline">
              <LayoutTemplate className="h-4 w-4 mr-2" /> Templates
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        <SummaryCard label="Total outstanding" value={formatINR(summary.outstanding)} />
        <SummaryCard
          label={`Overdue (${summary.overdueCount})`}
          value={formatINR(summary.overdue)}
          tone="text-red-600"
        />
        <SummaryCard
          label="Received this month"
          value={formatINR(summary.collectedThisMonth)}
          tone="text-green-700"
        />
        <SummaryCard label="Drafts" value={String(summary.drafts)} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2 items-start">
        <DocPanel kind="quote" rows={quotes} loading={loading} onFavourite={toggleFavourite} />
        <DocPanel kind="invoice" rows={invoices} loading={loading} onFavourite={toggleFavourite} />
      </div>
    </div>
  );
}

type Row = InvoiceRow & { displayStatus: InvoiceStatus };

/** One half of the landing page: the quotes or the invoices. */
function DocPanel({
  kind,
  rows,
  loading,
  onFavourite,
}: {
  kind: "quote" | "invoice";
  rows: Row[];
  loading: boolean;
  onFavourite: (id: string, favourite: boolean) => void;
}) {
  const router = useRouter();
  const isQuote = kind === "quote";
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  const filtered = rows.filter((row) => {
    if (statusFilter !== "All" && row.displayStatus !== statusFilter) return false;
    const term = search.trim().toLowerCase();
    if (!term) return true;
    return (
      row.invoiceNumber.toLowerCase().includes(term) ||
      row.customerName.toLowerCase().includes(term) ||
      (row.customerEmail ?? "").toLowerCase().includes(term)
    );
  });
  const createHref = isQuote ? "/invoices/create?type=quote" : "/invoices/create";
  const cloneHref = (id: string) => `/invoices/create?${isQuote ? "type=quote&" : ""}clone=${id}`;
  const favourites = rows.filter((row) => row.isFavourite);
  const [chooseOpen, setChooseOpen] = useState(false);
  // Only ask when there is a favourite to start from.
  const startNew = () => (favourites.length ? setChooseOpen(true) : router.push(createHref));

  return (
    <Card>
      <CardContent className="pt-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">
            {isQuote ? "Quotes" : "Invoices"} <span className="text-muted-foreground">({rows.length})</span>
          </h2>
          <Button size="sm" onClick={startNew} disabled={loading}>
            <Plus className="h-4 w-4 mr-2" /> {isQuote ? "New Quote" : "New Invoice"}
          </Button>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder={isQuote ? "Search quote number or customer" : "Search invoice number or customer"}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-full sm:w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(isQuote ? QUOTE_STATUS_FILTERS : STATUS_FILTERS).map((status) => (
                <SelectItem key={status} value={status}>
                  {status === "All" ? "All statuses" : status}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-gray-500" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-12 text-center text-muted-foreground">
            <FileText className="h-10 w-10" />
            <p>
              {rows.length === 0
                ? isQuote
                  ? "No quotes yet."
                  : "No invoices yet."
                : `No ${isQuote ? "quotes" : "invoices"} match your filters.`}
            </p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>{isQuote ? "Quote #" : "Invoice #"}</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-20" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((row) => (
                <TableRow
                  key={row.id}
                  className="cursor-pointer"
                  onClick={() => router.push(`/invoices/${row.id}`)}
                >
                  <TableCell>{formatDate(row.invoiceDate)}</TableCell>
                  <TableCell className="font-medium text-blue-700">{row.invoiceNumber}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className={STATUS_STYLES[row.displayStatus]}>
                      {row.displayStatus}
                    </Badge>
                  </TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <div className="flex justify-end">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => onFavourite(row.id, !row.isFavourite)}
                        aria-label={row.isFavourite ? "Remove from favourites" : "Add to favourites"}
                        title={row.isFavourite ? "Remove from favourites" : "Add to favourites"}
                      >
                        <Star className={`h-4 w-4 ${row.isFavourite ? "fill-amber-400 text-amber-500" : ""}`} />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => router.push(cloneHref(row.id))}
                        aria-label="Clone"
                        title="Clone"
                      >
                        <Copy className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>

      <Dialog open={chooseOpen} onOpenChange={setChooseOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isQuote ? "New quote" : "New invoice"}</DialogTitle>
          </DialogHeader>
          <Button variant="outline" onClick={() => router.push(createHref)}>
            <Plus className="h-4 w-4 mr-2" /> Blank {isQuote ? "quote" : "invoice"}
          </Button>
          <p className="text-sm font-medium">Or start from a favourite</p>
          <div className="max-h-72 space-y-2 overflow-y-auto">
            {favourites.map((row) => (
              <button
                key={row.id}
                type="button"
                className="flex w-full items-center justify-between gap-3 rounded-md border p-3 text-left text-sm hover:bg-muted"
                onClick={() => router.push(cloneHref(row.id))}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{row.customerName}</span>
                  <span className="text-xs text-muted-foreground">{row.invoiceNumber}</span>
                </span>
                <span className="font-medium">{formatMoney(row.total, row.currency ?? undefined)}</span>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function SummaryCard({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <Card>
      <CardContent className="pt-6">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className={`text-xl font-bold mt-1 ${tone ?? ""}`}>{value}</p>
      </CardContent>
    </Card>
  );
}
