"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-toastify";
import { ArrowLeft, Loader2, Plus, Trash2, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { InvoiceDocument } from "@/components/invoice/InvoiceDocument";
import { sampleInvoice } from "@/components/invoice/sampleInvoice";
import { ScaledPreview } from "@/components/invoice/ScaledPreview";
import {
  DEFAULT_INVOICE_SETTINGS,
  formatInvoiceNumber,
  nextQuoteNumberOf,
  INDIAN_STATES,
  LABELS,
  MAX_CUSTOM_COLUMNS,
  REMOVABLE_COLUMNS,
  type LabelKey,
  pickSettings,
  TAX_DISPLAYS,
  TAX_RATES,
  TEMPLATE_STYLES,
  type InvoiceSettings,
  type InvoiceTemplate,
} from "@/lib/invoice";

const MAX_IMAGE_BYTES = 500 * 1024;

const ACCENT_PRESETS = ["#1d4ed8", "#0f766e", "#7c3aed", "#b91c1c", "#c2410c", "#111827"];

/** Edit one company's template; the id "new" creates one. */
export default function InvoiceTemplateEditorPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const isNew = id === "new";
  const [name, setName] = useState("");
  const [settings, setSettings] = useState<InvoiceSettings>(DEFAULT_INVOICE_SETTINGS);
  const [savedNextNumber, setSavedNextNumber] = useState<number>();
  const [savedQuoteNext, setSavedQuoteNext] = useState<number>();
  const [loading, setLoading] = useState(true);
  const [sharedColors, setSharedColors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/invoices/templates", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return;
        const templates: InvoiceTemplate[] = await res.json();
        setSharedColors(templates.flatMap((t) => t.savedColors ?? []));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (isNew) {
      // A new company needs its own series, so the prefix starts empty.
      setSettings({ ...DEFAULT_INVOICE_SETTINGS, numberPrefix: "", quotePrefix: "" });
      setLoading(false);
      return;
    }
    fetch("/api/invoices/templates", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const templates: InvoiceTemplate[] = await res.json();
        const template = templates.find((t) => t.id === id && !t.deletedAt);
        if (!template) throw new Error();
        setName(template.name);
        setSettings(pickSettings(template));
        setSavedNextNumber(template.nextNumber);
        setSavedQuoteNext(template.quoteNextNumber ?? 1);
        setLoading(false);
      })
      .catch(() => {
        toast.error("Failed to load template");
        router.push("/invoices/templates");
      });
  }, [id, isNew, router]);

  const deleteColor = async (color: string) => {
    const res = await fetch(`/api/invoices/templates/colors?color=${encodeURIComponent(color)}`, {
      method: "DELETE",
    }).catch(() => null);
    if (!res?.ok) return toast.error("Failed to delete colour");
    setSharedColors((prev) => prev.filter((c) => c !== color));
    setSettings((prev) => ({ ...prev, savedColors: (prev.savedColors ?? []).filter((c) => c !== color) }));
    toast.success("Colour deleted");
  };

  const set = <K extends keyof InvoiceSettings>(key: K, value: InvoiceSettings[K]) =>
    setSettings((prev) => ({ ...prev, [key]: value }));

  const readImage = (key: "logo" | "signature", file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast.error("Please choose an image file");
    if (file.size > MAX_IMAGE_BYTES) return toast.error("Image must be under 500 KB");
    const reader = new FileReader();
    reader.onload = () => set(key, reader.result as string);
    reader.readAsDataURL(file);
  };

  const save = async () => {
    if (!name.trim()) return toast.error("Template name is required");
    if (!settings.numberPrefix.trim()) return toast.error("Invoice prefix is required (Numbering tab)");
    if (!settings.quotePrefix?.trim()) return toast.error("Quote prefix is required (Numbering tab)");
    setSaving(true);
    try {
      const res = await fetch(isNew ? "/api/invoices/templates" : `/api/invoices/templates/${id}`, {
        method: isNew ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        // An untouched counter is left out so saving never rewinds the series.
        body: JSON.stringify({
          ...settings,
          name,
          nextNumber: settings.nextNumber === savedNextNumber ? undefined : settings.nextNumber,
          quoteNextNumber:
            (settings.quoteNextNumber ?? 1) === savedQuoteNext ? undefined : settings.quoteNextNumber,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save template");
      toast.success("Template saved");
      router.replace("/invoices/templates");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong");
      setSaving(false);
    }
  };

  const columns = settings.customColumns ?? [];

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-gray-500" />
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4 md:p-6 max-w-[1500px]">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => router.push("/invoices/templates")} aria-label="Back">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold">{isNew ? "New Template" : "Edit Template"}</h1>
            <p className="text-sm text-muted-foreground">
              Changes apply to new invoices only.
            </p>
          </div>
        </div>
        <Button onClick={save} disabled={saving}>
          {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
          Save template
        </Button>
      </div>

      <div className="grid gap-6 lg:h-[calc(100vh-11rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)] xl:grid-cols-[minmax(0,1fr)_minmax(0,500px)]">
        <Card className="min-w-0 lg:h-full lg:overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <CardContent className="pt-6">
            <div className="space-y-2 mb-6">
              <Label>Template name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <Tabs defaultValue="firm">
              <TabsList className="flex flex-wrap h-auto">
                <TabsTrigger value="firm">Firm details</TabsTrigger>
                <TabsTrigger value="template">Template</TabsTrigger>
                <TabsTrigger value="numbering">Numbering &amp; defaults</TabsTrigger>
                <TabsTrigger value="payment">Payment details</TabsTrigger>
                <TabsTrigger value="table">Table &amp; headings</TabsTrigger>
              </TabsList>

              <TabsContent value="firm" className="mt-6 grid gap-4 md:grid-cols-2">
                <ImageField
                  label="Logo"
                  value={settings.logo}
                  onPick={(file) => readImage("logo", file)}
                  onClear={() => set("logo", null)}
                />
                <TextField label="Business name" value={settings.businessName} onChange={(v) => set("businessName", v)} />
                <div className="space-y-2 col-span-2">
                  <Label>Address</Label>
                  <Textarea
                    rows={3}
                    value={[settings.addressLine1, settings.addressLine2].filter(Boolean).join("\n")}
                    onChange={(e) => {
                      set("addressLine1", e.target.value);
                      set("addressLine2", "");
                    }}
                  />
                </div>
                <TextField label="District" value={settings.city} onChange={(v) => set("city", v)} />
                <div className="space-y-2">
                  <Label>State</Label>
                  <Select value={settings.state} onValueChange={(v) => set("state", v)}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select state" />
                    </SelectTrigger>
                    <SelectContent>
                      {INDIAN_STATES.map((state) => (
                        <SelectItem key={state} value={state}>
                          {state}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <TextField label="Country" value={settings.country} onChange={(v) => set("country", v)} />
                <TextField label="PIN code" value={settings.pincode} onChange={(v) => set("pincode", v)} />
                <TextField label="GSTIN" value={settings.gstin} onChange={(v) => set("gstin", v.toUpperCase())} />
                <TextField label="PAN" value={settings.pan} onChange={(v) => set("pan", v.toUpperCase())} />
                <TextField label="LUT number (ARN)" value={settings.lutNumber} onChange={(v) => set("lutNumber", v.toUpperCase())} />
                <TextField label="Phone" value={settings.phone} onChange={(v) => set("phone", v)} />
                <TextField label="Email" value={settings.email} onChange={(v) => set("email", v)} />
                <TextField label="Website" value={settings.website} onChange={(v) => set("website", v)} />
              </TabsContent>

              <TabsContent value="template" className="mt-6 space-y-6">
                <div className="space-y-2">
                  <Label>Layout</Label>
                  <div className="grid grid-cols-3 gap-3">
                    {TEMPLATE_STYLES.map((style) => (
                      <button
                        key={style.value}
                        type="button"
                        onClick={() => set("templateStyle", style.value)}
                        className={`rounded-lg border-2 p-3 text-sm font-medium transition ${
                          settings.templateStyle === style.value
                            ? "border-primary bg-primary/5"
                            : "border-gray-200 hover:border-gray-300"
                        }`}
                      >
                        {style.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Accent colour</Label>
                  <p className="text-xs text-muted-foreground">
                    Pick a colour, press Save colour, then Save template to keep it.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    {[...new Set([...ACCENT_PRESETS, ...sharedColors, ...(settings.savedColors ?? [])])].map((color) => (
                      <span key={color} className="relative">
                        <button
                          type="button"
                          aria-label={`Use ${color}`}
                          onClick={() => set("accentColor", color)}
                          className={`block h-8 w-8 rounded-full border-2 ${
                            settings.accentColor === color ? "border-gray-900" : "border-white shadow"
                          }`}
                          style={{ backgroundColor: color }}
                        />
                        {/* Built-in colours stay; only saved ones can go. */}
                        {!ACCENT_PRESETS.includes(color) && (
                          <button
                            type="button"
                            aria-label={`Delete ${color}`}
                            title="Delete colour"
                            onClick={() => deleteColor(color)}
                            className="absolute -right-1.5 -top-1.5 rounded-full bg-red-600 p-0.5 text-white"
                          >
                            <X className="h-2.5 w-2.5" />
                          </button>
                        )}
                      </span>
                    ))}
                    <Input
                      type="color"
                      className="h-9 w-14 p-1"
                      value={settings.accentColor}
                      onChange={(e) => set("accentColor", e.target.value)}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={[...ACCENT_PRESETS, ...sharedColors, ...(settings.savedColors ?? [])].includes(
                        settings.accentColor,
                      )}
                      onClick={() => set("savedColors", [...(settings.savedColors ?? []), settings.accentColor])}
                    >
                      Save colour
                    </Button>
                  </div>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <TextField
                    label="Invoice title"
                    value={settings.documentTitle}
                    onChange={(v) => set("documentTitle", v)}
                  />
                  <TextField
                    label="Quote title (e.g. QUOTATION, PROPOSAL)"
                    value={settings.quoteTitle ?? ""}
                    onChange={(v) => set("quoteTitle", v)}
                  />
                  <TextField
                    label="Signatory label"
                    value={settings.signatoryLabel}
                    onChange={(v) => set("signatoryLabel", v)}
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <CheckField label="Show logo" checked={settings.showLogo} onChange={(v) => set("showLogo", v)} />
                  <CheckField
                    label="Show HSN/SAC column"
                    checked={settings.showSacColumn}
                    onChange={(v) => set("showSacColumn", v)}
                  />
                  <CheckField
                    label="Show payment details"
                    checked={settings.showBankDetails}
                    onChange={(v) => set("showBankDetails", v)}
                  />
                  <CheckField
                    label="Show signature box"
                    checked={settings.showSignature}
                    onChange={(v) => set("showSignature", v)}
                  />
                </div>
                <ImageField
                  label="Signature / stamp"
                  value={settings.signature}
                  onPick={(file) => readImage("signature", file)}
                  onClear={() => set("signature", null)}
                />
                <div className="space-y-2">
                  <Label>Footer text</Label>
                  <Input value={settings.footerText} onChange={(e) => set("footerText", e.target.value)} />
                </div>
              </TabsContent>

              <TabsContent value="numbering" className="mt-6 grid gap-4 md:grid-cols-2">
                <TextField label="Invoice prefix" value={settings.numberPrefix} onChange={(v) => set("numberPrefix", v)} />
                <NumberField
                  label="Next number"
                  value={settings.nextNumber}
                  min={1}
                  onChange={(v) => set("nextNumber", v)}
                />
                <NumberField
                  label="Number of digits"
                  value={settings.numberPadding}
                  min={0}
                  max={10}
                  onChange={(v) => set("numberPadding", v)}
                />
                <div className="space-y-2">
                  <Label>Next invoice will be</Label>
                  <p className="h-9 flex items-center font-semibold">
                    {formatInvoiceNumber(settings.numberPrefix, settings.nextNumber, settings.numberPadding)}
                  </p>
                </div>
                <p className="text-sm font-medium md:col-span-2 mt-2">Quotes have their own series</p>
                <TextField
                  label="Quote prefix"
                  value={settings.quotePrefix ?? ""}
                  onChange={(v) => set("quotePrefix", v)}
                />
                <NumberField
                  label="Next quote number"
                  value={settings.quoteNextNumber ?? 1}
                  min={1}
                  onChange={(v) => set("quoteNextNumber", v)}
                />
                <div className="space-y-2">
                  <Label>Next quote will be</Label>
                  <p className="h-9 flex items-center font-semibold">{nextQuoteNumberOf(settings)}</p>
                </div>
                <div className="md:col-span-2">
                  <CheckField
                    label="No GST (no tax on invoices from this template)"
                    checked={!!settings.noGst}
                    onChange={(v) => set("noGst", v)}
                  />
                </div>
                {!settings.noGst && (
                <div className="space-y-2">
                  <Label>Default GST rate</Label>
                  <Select
                    value={String(settings.defaultTaxRate)}
                    onValueChange={(v) => set("defaultTaxRate", Number(v))}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TAX_RATES.map((rate) => (
                        <SelectItem key={rate} value={String(rate)}>
                          {rate}%
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                )}
                <TextField
                  label="Default HSN/SAC"
                  value={settings.defaultSac ?? ""}
                  onChange={(v) => set("defaultSac", v)}
                />
                {!settings.noGst && (
                <div className="space-y-2">
                  <Label>GST type</Label>
                  <Select value={settings.taxDisplay ?? "split"} onValueChange={(v) => set("taxDisplay", v)}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TAX_DISPLAYS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                )}
                <NumberField
                  label="Default payment terms (days)"
                  value={settings.paymentTermsDays}
                  min={0}
                  max={365}
                  onChange={(v) => set("paymentTermsDays", v)}
                />
                <div className="space-y-2 md:col-span-2">
                  <Label>Default customer notes</Label>
                  <Textarea rows={3} value={settings.defaultNotes} onChange={(e) => set("defaultNotes", e.target.value)} />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label>Default quote notes</Label>
                  <Textarea
                    rows={3}
                    value={settings.defaultQuoteNotes ?? ""}
                    onChange={(e) => set("defaultQuoteNotes", e.target.value)}
                  />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label>Default terms &amp; conditions</Label>
                  <Textarea rows={4} value={settings.defaultTerms} onChange={(e) => set("defaultTerms", e.target.value)} />
                </div>
              </TabsContent>

              <TabsContent value="payment" className="mt-6 grid gap-4 md:grid-cols-2">
                <TextField label="Name" value={settings.bankAccountName} onChange={(v) => set("bankAccountName", v)} />
                <div className="space-y-2">
                  <Label>Category of account</Label>
                  <Select value={settings.bankAccountType || undefined} onValueChange={(v) => set("bankAccountType", v)}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Savings or Current" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Savings">Savings</SelectItem>
                      <SelectItem value="Current">Current</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <TextField label="Bank name" value={settings.bankName} onChange={(v) => set("bankName", v)} />
                <TextField
                  label="Account number"
                  value={settings.bankAccountNumber}
                  onChange={(v) => set("bankAccountNumber", v)}
                />
                <TextField label="IFSC" value={settings.bankIfsc} onChange={(v) => set("bankIfsc", v.toUpperCase())} />
                <TextField label="Branch" value={settings.bankBranch} onChange={(v) => set("bankBranch", v)} />
                <TextField label="UPI ID" value={settings.upiId} onChange={(v) => set("upiId", v)} />
                <p className="text-sm font-medium md:col-span-2 mt-2">For foreign invoices</p>
                <TextField label="SWIFT / BIC code" value={settings.swiftCode} onChange={(v) => set("swiftCode", v.toUpperCase())} />
                <TextField label="IBAN" value={settings.iban} onChange={(v) => set("iban", v.toUpperCase())} />
                <TextField label="Bank address" value={settings.bankAddress} onChange={(v) => set("bankAddress", v)} />
              </TabsContent>

              <TabsContent value="table" className="mt-6 space-y-6">
                <div className="space-y-2">
                  <Label>Standard columns</Label>
                  {REMOVABLE_COLUMNS.map(({ key, label }) => {
                    const hidden = settings.hiddenColumns ?? [];
                    const removed = key === "sac" ? !settings.showSacColumn : hidden.includes(key);
                    const toggle = () =>
                      key === "sac"
                        ? set("showSacColumn", removed)
                        : set("hiddenColumns", removed ? hidden.filter((k) => k !== key) : [...hidden, key]);
                    return (
                      <div key={key} className="flex items-center justify-between gap-2 rounded-md border px-3 py-1.5">
                        <span className={`text-sm ${removed ? "text-muted-foreground line-through" : ""}`}>{label}</span>
                        <Button type="button" variant="ghost" size="sm" className={removed ? "" : "text-red-600"} onClick={toggle}>
                          {removed ? "Restore" : <Trash2 className="h-4 w-4" aria-label={`Delete ${label}`} />}
                        </Button>
                      </div>
                    );
                  })}
                </div>
                <div className="space-y-2">
                  <Label>Extra item columns (up to {MAX_CUSTOM_COLUMNS})</Label>
                  {columns.map((column) => (
                    <div key={column.id} className="flex gap-2">
                      <Input
                        value={column.label}
                        placeholder="Column name, e.g. Matter No."
                        onChange={(e) =>
                          set(
                            "customColumns",
                            columns.map((c) => (c.id === column.id ? { ...c, label: e.target.value } : c)),
                          )
                        }
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="text-red-600"
                        aria-label="Remove column"
                        onClick={() => set("customColumns", columns.filter((c) => c.id !== column.id))}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={columns.length >= MAX_CUSTOM_COLUMNS}
                    onClick={() =>
                      set("customColumns", [...columns, { id: Date.now().toString(36), label: "New column" }])
                    }
                  >
                    <Plus className="h-4 w-4 mr-2" /> Add column
                  </Button>
                </div>
                <div className="space-y-2">
                  <Label>Rename headings</Label>
                  <p className="text-xs text-muted-foreground">Leave blank to keep the standard wording.</p>
                  <div className="grid gap-4 md:grid-cols-2">
                    {(Object.keys(LABELS) as LabelKey[]).map((key) => (
                      <div key={key} className="space-y-1 min-w-0">
                        <Label className="text-xs text-muted-foreground">{LABELS[key]}</Label>
                        <Input
                          maxLength={40}
                          placeholder={LABELS[key]}
                          value={settings.labels?.[key] ?? ""}
                          onChange={(e) => set("labels", { ...settings.labels, [key]: e.target.value })}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        <div className="min-w-0 lg:h-full lg:overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="space-y-2">
            <p className="text-sm font-medium text-muted-foreground">Preview with sample data</p>
            <ScaledPreview>
              <InvoiceDocument settings={settings} invoice={sampleInvoice(settings)} />
            </ScaledPreview>
          </div>
        </div>
      </div>
    </div>
  );
}

function TextField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-2 min-w-0">
      <Label>{label}</Label>
      <Input value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function NumberField({
  label,
  value,
  onChange,
  min,
  max,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
}) {
  return (
    <div className="space-y-2 min-w-0">
      <Label>{label}</Label>
      <Input
        type="number"
        min={min}
        max={max}
        value={Number.isFinite(value) ? value : ""}
        onChange={(e) => onChange(Math.floor(Number(e.target.value)))}
      />
    </div>
  );
}

function CheckField({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <Checkbox checked={checked} onCheckedChange={(v) => onChange(v === true)} />
      {label}
    </label>
  );
}

function ImageField({
  label,
  value,
  onPick,
  onClear,
}: {
  label: string;
  value?: string | null;
  onPick: (file?: File) => void;
  onClear: () => void;
}) {
  return (
    <div className="space-y-2 min-w-0">
      <Label>{label}</Label>
      <div className="flex flex-wrap items-center gap-3">
        {value ? (
          <div className="relative shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={value} alt={label} className="h-14 max-w-[110px] rounded border object-contain bg-white" />
            <button
              type="button"
              onClick={onClear}
              className="absolute -right-2 -top-2 rounded-full bg-red-600 p-0.5 text-white"
              aria-label={`Remove ${label.toLowerCase()}`}
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ) : (
          <div className="h-14 w-24 rounded border border-dashed" />
        )}
        <Button type="button" variant="outline" size="sm" className="shrink-0" asChild>
          <label className="cursor-pointer whitespace-nowrap">
            <Upload className="h-4 w-4 mr-2" /> Upload
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={(e) => {
                onPick(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">PNG or JPG, under 500 KB.</p>
    </div>
  );
}
