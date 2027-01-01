"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { LayoutTemplate, Package, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DocPanel, useDocs, withStatus, type InvoiceRow } from "@/components/invoice/DocPanel";
import { formatINR } from "@/lib/invoice";

export default function InvoicesPage() {
  const { docs, loading, toggleFavourite } = useDocs();
  const [creator, setCreator] = useState("all");

  // Only the admin panel's API names advisors, so the agent panel has no filter.
  const advisors = useMemo(
    () =>
      [...new Map(docs.flatMap((d) => (d.advisorId ? [[d.advisorId, d.advisorName ?? ""]] : [])))].sort((a, b) =>
        a[1].localeCompare(b[1]),
      ),
    [docs],
  );
  const allDocs = useMemo(
    () => (creator === "all" ? docs : docs.filter((d) => (d.advisorId ?? "admin") === creator)),
    [docs, creator],
  );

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
    <div className="container mx-auto p-4 md:p-6 max-w-[1600px] space-y-6">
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
              <Package className="h-4 w-4 mr-2" /> Service Store
            </Button>
          </Link>
          <Link href="/invoices/templates">
            <Button variant="outline">
              <LayoutTemplate className="h-4 w-4 mr-2" /> Master Template
            </Button>
          </Link>
          <Link href="/invoices/master-favourites">
            <Button variant="outline">
              <Star className="h-4 w-4 mr-2" /> Master Favourite
            </Button>
          </Link>
        </div>
      </div>

      {advisors.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-medium">Created by</span>
          <Select value={creator} onValueChange={setCreator}>
            <SelectTrigger className="w-full sm:w-64" aria-label="Created by">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Everyone</SelectItem>
              <SelectItem value="admin">Admin</SelectItem>
              {advisors.map(([id, name]) => (
                <SelectItem key={id} value={id}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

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

      <div className="grid gap-4 lg:grid-cols-2 items-start">
        <DocPanel kind="quote" rows={quotes} loading={loading} onFavourite={toggleFavourite} />
        <DocPanel kind="invoice" rows={invoices} loading={loading} onFavourite={toggleFavourite} />
      </div>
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
