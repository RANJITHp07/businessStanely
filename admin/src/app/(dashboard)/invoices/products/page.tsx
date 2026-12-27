"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "react-toastify";
import { ArrowLeft, Edit, Loader2, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { ProductTemplate } from "@/lib/productTemplate";

interface Row {
  name: string;
  description: string;
  sac: string;
  rate: string;
  taxRate: string;
}

const emptyRow = (): Row => ({ name: "", description: "", sac: "", rate: "", taxRate: "" });

export default function ProductTemplatesPage() {
  const [templates, setTemplates] = useState<ProductTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<{ id: string; name: string; terms: string; items: Row[] } | null>(null);
  const [saving, setSaving] = useState(false);

  const load = () =>
    fetch("/api/product-templates", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        setTemplates(await res.json());
      })
      .catch(() => toast.error("Failed to load product templates"))
      .finally(() => setLoading(false));

  useEffect(() => {
    load();
  }, []);

  const open = (template?: ProductTemplate) =>
    setEditing({
      id: template?.id ?? "",
      name: template?.name ?? "",
      terms: template?.terms ?? "",
      items: template?.items.map((item) => ({
        name: item.name,
        description: item.description ?? "",
        sac: item.sac ?? "",
        rate: item.rate == null ? "" : String(item.rate),
        taxRate: item.taxRate == null ? "" : String(item.taxRate),
      })) ?? [emptyRow()],
    });

  const setRow = (index: number, field: keyof Row, value: string) =>
    setEditing(
      (prev) =>
        prev && { ...prev, items: prev.items.map((row, i) => (i === index ? { ...row, [field]: value } : row)) },
    );

  const save = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      const res = await fetch(editing.id ? `/api/product-templates/${editing.id}` : "/api/product-templates", {
        method: editing.id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editing),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save");
      toast.success("Product template saved");
      setEditing(null);
      load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (template: ProductTemplate) => {
    if (!window.confirm(`Delete "${template.name}"? Existing quotes and invoices do not change.`)) return;
    const res = await fetch(`/api/product-templates/${template.id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) return toast.error("Failed to delete");
    toast.success("Product template deleted");
    load();
  };

  return (
    <div className="container mx-auto p-4 md:p-6 max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <Link href="/invoices">
            <Button variant="ghost" size="icon" aria-label="Back">
              <ArrowLeft className="h-5 w-5" />
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold">Product Templates</h1>
            <p className="text-sm text-muted-foreground">
              A product or a package. Picking it in a quote or invoice fills the items and their terms.
            </p>
          </div>
        </div>
        <Button onClick={() => open()}>
          <Plus className="h-4 w-4 mr-2" /> New Product Template
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-gray-500" />
        </div>
      ) : templates.length === 0 ? (
        <p className="py-12 text-center text-muted-foreground">No product templates yet.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {templates.map((template) => (
            <Card key={template.id}>
              <CardContent className="flex items-start justify-between gap-3 pt-6">
                <div className="min-w-0">
                  <p className="font-semibold">{template.name}</p>
                  <p className="text-sm text-muted-foreground">{template.items.map((i) => i.name).join(", ")}</p>
                </div>
                <div className="flex">
                  <Button variant="ghost" size="icon" onClick={() => open(template)} aria-label="Edit">
                    <Edit className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-red-600"
                    onClick={() => remove(template)}
                    aria-label="Delete"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={(value) => !value && setEditing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing?.id ? "Edit product template" : "New product template"}</DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Template name *</Label>
                <Input
                  placeholder="e.g. ITR Filing, Tax Package"
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                />
              </div>
              {editing.items.map((row, index) => (
                <div key={index} className="space-y-3 rounded-lg border p-3">
                  <div className="flex gap-2">
                    <Input
                      placeholder="Product name *"
                      value={row.name}
                      onChange={(e) => setRow(index, "name", e.target.value)}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={editing.items.length === 1}
                      onClick={() => setEditing({ ...editing, items: editing.items.filter((_, i) => i !== index) })}
                      aria-label="Remove product"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="Rate (optional)"
                      value={row.rate}
                      onChange={(e) => setRow(index, "rate", e.target.value)}
                    />
                    <Input placeholder="HSN/SAC" value={row.sac} onChange={(e) => setRow(index, "sac", e.target.value)} />
                    <Input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="GST %"
                      value={row.taxRate}
                      onChange={(e) => setRow(index, "taxRate", e.target.value)}
                    />
                  </div>
                  <Textarea
                    rows={2}
                    placeholder="Description (optional)"
                    value={row.description}
                    onChange={(e) => setRow(index, "description", e.target.value)}
                  />
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEditing({ ...editing, items: [...editing.items, emptyRow()] })}
              >
                <Plus className="h-4 w-4 mr-2" /> Add product
              </Button>
              <div className="space-y-2">
                <Label>Terms and conditions</Label>
                <Textarea
                  rows={5}
                  placeholder="One point per line"
                  value={editing.terms}
                  onChange={(e) => setEditing({ ...editing, terms: e.target.value })}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
