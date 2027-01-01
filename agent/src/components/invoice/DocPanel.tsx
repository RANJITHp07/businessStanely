"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import { Copy, FileText, Loader2, Pencil, Plus, Search, Star } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatMoney, getDisplayStatus, STATUS_STYLES, type InvoiceStatus } from "@/lib/invoice";

export interface InvoiceRow {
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
  /** Set on documents a client advisor created (admin panel only). */
  advisorId?: string | null;
  advisorName?: string | null;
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

/** Every quote and invoice the signed-in user can see, with star toggling. */
export function useDocs() {
  const [docs, setDocs] = useState<InvoiceRow[]>([]);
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

  return { docs, loading, toggleFavourite };
}

export const withStatus = (list: InvoiceRow[]) => list.map((d) => ({ ...d, displayStatus: getDisplayStatus(d) }));

type Row = InvoiceRow & { displayStatus: InvoiceStatus };

/** A list of quotes or of invoices. */
export function DocPanel({
  kind,
  rows,
  loading,
  onFavourite,
  canCreate = true,
}: {
  kind: "quote" | "invoice";
  rows: Row[];
  loading: boolean;
  onFavourite: (id: string, favourite: boolean) => void;
  canCreate?: boolean;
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
  // A copy always starts as a quote; it is converted to an invoice by hand.
  const cloneHref = (id: string) => `/invoices/create?type=quote&clone=${id}`;
  const favourites = rows.filter((row) => row.isFavourite);
  const [chooseOpen, setChooseOpen] = useState(false);
  // Only ask when there is a favourite to start from.
  const startNew = () => (favourites.length ? setChooseOpen(true) : router.push(createHref));

  return (
    <Card className="min-w-0">
      <CardContent className="px-3 pt-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">
            {isQuote ? "Quotes" : "Invoices"} <span className="text-muted-foreground">({rows.length})</span>
          </h2>
          {canCreate && (
            <Button size="sm" onClick={startNew} disabled={loading}>
              <Plus className="h-4 w-4 mr-2" /> {isQuote ? "New Quote" : "New Invoice"}
            </Button>
          )}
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
          <Table className="[&_td]:px-1.5 [&_th]:px-1.5">
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>{isQuote ? "Quote #" : "Invoice #"}</TableHead>
                <TableHead>Client</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-24" />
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
                  <TableCell className="whitespace-normal">{row.customerName}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className={STATUS_STYLES[row.displayStatus]}>
                      {row.displayStatus}
                    </Badge>
                  </TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <div className="flex justify-end">
                      {isQuote && row.status !== "Void" && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => router.push(`/invoices/${row.id}/edit`)}
                          aria-label="Edit"
                          title="Edit"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => onFavourite(row.id, !row.isFavourite)}
                        aria-label={row.isFavourite ? "Remove from favourites" : "Add to favourites"}
                        title={row.isFavourite ? "Remove from favourites" : "Add to favourites"}
                      >
                        <Star className={`h-4 w-4 ${row.isFavourite ? "fill-amber-400 text-amber-500" : ""}`} />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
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
