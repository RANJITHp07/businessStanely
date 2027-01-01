"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DocPanel, useDocs, withStatus } from "@/components/invoice/DocPanel";

export default function MasterFavouritesPage() {
  const { docs, loading, toggleFavourite } = useDocs();
  const marked = withStatus(docs.filter((d) => d.isFavourite));

  return (
    <div className="container mx-auto p-4 md:p-6 max-w-[1600px] space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/invoices">
          <Button variant="ghost" size="icon" aria-label="Back">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold">Master Favourite</h1>
          <p className="text-sm text-muted-foreground">Quotes and invoices you have starred.</p>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2 items-start">
      {(["quote", "invoice"] as const).map((kind) => (
        <DocPanel
          key={kind}
          kind={kind}
          rows={marked.filter((d) => (d.docType === "quote") === (kind === "quote"))}
          loading={loading}
          onFavourite={toggleFavourite}
          canCreate={false}
        />
      ))}
      </div>
    </div>
  );
}
