"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { FileText, Loader2, Plus, Search, LayoutTemplate } from "lucide-react";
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
  dueDate: string;
  status: string;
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

export default function InvoicesPage() {
  const router = useRouter();
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("All");

  useEffect(() => {
    fetch("/api/invoices", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : []))
      .then(setInvoices)
      .catch(() => setInvoices([]))
      .finally(() => setLoading(false));
  }, []);

  const rows = useMemo(
    () => invoices.map((invoice) => ({ ...invoice, displayStatus: getDisplayStatus(invoice) })),
    [invoices],
  );

  const summary = useMemo(() => {
    const now = new Date();
    // Cards are in rupees, so foreign amounts convert at the invoice's rate.
    const inr = (row: InvoiceRow, value: number) => value * (row.exchangeRate || 1);
    const open = rows.filter((r) => r.displayStatus !== "Draft" && r.displayStatus !== "Void");
    return {
      outstanding: open.reduce((sum, r) => sum + inr(r, r.balanceDue), 0),
      overdue: rows
        .filter((r) => r.displayStatus === "Overdue")
        .reduce((sum, r) => sum + inr(r, r.balanceDue), 0),
      overdueCount: rows.filter((r) => r.displayStatus === "Overdue").length,
      collectedThisMonth: rows
        .flatMap((r) => (r.payments ?? []).map((p) => ({ ...p, amount: inr(r, p.amount) })))
        .filter((p) => {
          const d = new Date(p.date);
          return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
        })
        .reduce((sum, p) => sum + p.amount, 0),
      drafts: rows.filter((r) => r.displayStatus === "Draft").length,
    };
  }, [rows]);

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

  return (
    <div className="container mx-auto p-4 md:p-6 max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Invoices</h1>
          <p className="text-sm text-muted-foreground">Create, send and track client invoices.</p>
        </div>
        <div className="flex gap-2">
          <Link href="/invoices/templates">
            <Button variant="outline">
              <LayoutTemplate className="h-4 w-4 mr-2" /> Templates
            </Button>
          </Link>
          <Link href="/invoices/create">
            <Button>
              <Plus className="h-4 w-4 mr-2" /> New Invoice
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

      <Card>
        <CardContent className="pt-6 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Search by invoice number or customer"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_FILTERS.map((status) => (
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
              <p>{invoices.length === 0 ? "No invoices yet." : "No invoices match your filters."}</p>
              {invoices.length === 0 && (
                <Link href="/invoices/create">
                  <Button size="sm">Create your first invoice</Button>
                </Link>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Invoice #</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Due date</TableHead>
                    <TableHead>Currency</TableHead>
                    <TableHead className="text-right">CGST</TableHead>
                    <TableHead className="text-right">SGST</TableHead>
                    <TableHead className="text-right">IGST</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead className="text-right">Balance due</TableHead>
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
                      <TableCell>{row.customerName}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className={STATUS_STYLES[row.displayStatus]}>
                          {row.displayStatus}
                        </Badge>
                      </TableCell>
                      <TableCell>{formatDate(row.dueDate)}</TableCell>
                      <TableCell>{row.currency || "INR"}</TableCell>
                      <TableCell className="text-right">{formatMoney(row.cgst ?? 0, row.currency)}</TableCell>
                      <TableCell className="text-right">{formatMoney(row.sgst ?? 0, row.currency)}</TableCell>
                      <TableCell className="text-right">{formatMoney(row.igst ?? 0, row.currency)}</TableCell>
                      <TableCell className="text-right">{formatMoney(row.total, row.currency)}</TableCell>
                      <TableCell className="text-right font-medium">{formatMoney(row.balanceDue, row.currency)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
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
