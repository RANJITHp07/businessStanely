"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import { ArrowLeft, Loader2, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { InvoiceDocument, type InvoiceDocumentData } from "@/components/invoice/InvoiceDocument";
import { ScaledPreview } from "@/components/invoice/ScaledPreview";
import {
  addDays,
  DEFAULT_INVOICE_SETTINGS,
  formatInvoiceNumber,
  INDIAN_STATES,
  TAX_RATES,
  TEMPLATE_STYLES,
  toDateInput,
  type InvoiceSettings,
} from "@/lib/invoice";

const MAX_IMAGE_BYTES = 500 * 1024;

const ACCENT_PRESETS = ["#1d4ed8", "#0f766e", "#7c3aed", "#b91c1c", "#c2410c", "#111827"];

export default function InvoiceSettingsPage() {
  const router = useRouter();
  const [settings, setSettings] = useState<InvoiceSettings>(DEFAULT_INVOICE_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/invoices/settings", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        setSettings({ ...DEFAULT_INVOICE_SETTINGS, ...(await res.json()) });
      })
      .catch(() => toast.error("Failed to load invoice settings"))
      .finally(() => setLoading(false));
  }, []);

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
    setSaving(true);
    try {
      const res = await fetch("/api/invoices/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save settings");
      setSettings({ ...DEFAULT_INVOICE_SETTINGS, ...data });
      toast.success("Invoice template saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-gray-500" />
      </div>
    );
  }

  const today = toDateInput();
  const sample: InvoiceDocumentData = {
    invoiceNumber: formatInvoiceNumber(settings.numberPrefix, settings.nextNumber, settings.numberPadding),
    invoiceDate: today,
    dueDate: addDays(today, settings.paymentTermsDays),
    paymentTerms: settings.paymentTermsDays ? `Net ${settings.paymentTermsDays}` : "Due on Receipt",
    customerName: "Sample Client Pvt Ltd",
    billingAddress: "12, MG Road\nKochi, Kerala 682016",
    customerGstin: "32ABCDE1234F1Z5",
    customerEmail: "accounts@sampleclient.in",
    placeOfSupply: settings.state || "Kerala",
    items: [
      {
        name: "Legal Consultation",
        description: "Advisory on company incorporation",
        sac: "998211",
        quantity: 2,
        rate: 5000,
        taxRate: settings.defaultTaxRate,
      },
      {
        name: "Contract Drafting",
        description: "Shareholders' agreement",
        sac: "998212",
        quantity: 1,
        rate: 15000,
        taxRate: settings.defaultTaxRate,
      },
    ],
    discountType: "percent",
    discountValue: 0,
    adjustment: 0,
    notes: settings.defaultNotes,
    terms: settings.defaultTerms,
  };

  return (
    <div className="container mx-auto p-4 md:p-6 max-w-[1500px]">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => router.push("/invoices")} aria-label="Back">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold">Invoice Template &amp; Settings</h1>
            <p className="text-sm text-muted-foreground">
              Used for every invoice. Changes show in the preview straight away.
            </p>
          </div>
        </div>
        <Button onClick={save} disabled={saving}>
          {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
          Save settings
        </Button>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,620px)]">
        <Card className="min-w-0">
          <CardContent className="pt-6">
            <Tabs defaultValue="firm">
              <TabsList className="flex flex-wrap h-auto">
                <TabsTrigger value="firm">Firm details</TabsTrigger>
                <TabsTrigger value="template">Template</TabsTrigger>
                <TabsTrigger value="numbering">Numbering &amp; defaults</TabsTrigger>
                <TabsTrigger value="payment">Payment details</TabsTrigger>
              </TabsList>

              <TabsContent value="firm" className="mt-6 grid gap-4 md:grid-cols-2">
                <ImageField
                  label="Logo"
                  value={settings.logo}
                  onPick={(file) => readImage("logo", file)}
                  onClear={() => set("logo", null)}
                />
                <TextField label="Business name" value={settings.businessName} onChange={(v) => set("businessName", v)} />
                <TextField label="Address line 1" value={settings.addressLine1} onChange={(v) => set("addressLine1", v)} />
                <TextField label="Address line 2" value={settings.addressLine2} onChange={(v) => set("addressLine2", v)} />
                <TextField label="City" value={settings.city} onChange={(v) => set("city", v)} />
                <TextField label="PIN code" value={settings.pincode} onChange={(v) => set("pincode", v)} />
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
                  <p className="text-xs text-muted-foreground">
                    Decides CGST + SGST (same state) or IGST (other states).
                  </p>
                </div>
                <TextField label="Country" value={settings.country} onChange={(v) => set("country", v)} />
                <TextField label="GSTIN" value={settings.gstin} onChange={(v) => set("gstin", v.toUpperCase())} />
                <TextField label="PAN" value={settings.pan} onChange={(v) => set("pan", v.toUpperCase())} />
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
                  <div className="flex flex-wrap items-center gap-2">
                    {ACCENT_PRESETS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        aria-label={`Use ${color}`}
                        onClick={() => set("accentColor", color)}
                        className={`h-8 w-8 rounded-full border-2 ${
                          settings.accentColor === color ? "border-gray-900" : "border-white shadow"
                        }`}
                        style={{ backgroundColor: color }}
                      />
                    ))}
                    <Input
                      type="color"
                      className="h-9 w-14 p-1"
                      value={settings.accentColor}
                      onChange={(e) => set("accentColor", e.target.value)}
                    />
                  </div>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <TextField
                    label="Document title"
                    value={settings.documentTitle}
                    onChange={(v) => set("documentTitle", v)}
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
                  <Label>Default terms &amp; conditions</Label>
                  <Textarea rows={4} value={settings.defaultTerms} onChange={(e) => set("defaultTerms", e.target.value)} />
                </div>
              </TabsContent>

              <TabsContent value="payment" className="mt-6 grid gap-4 md:grid-cols-2">
                <TextField label="Account name" value={settings.bankAccountName} onChange={(v) => set("bankAccountName", v)} />
                <TextField label="Bank name" value={settings.bankName} onChange={(v) => set("bankName", v)} />
                <TextField
                  label="Account number"
                  value={settings.bankAccountNumber}
                  onChange={(v) => set("bankAccountNumber", v)}
                />
                <TextField label="IFSC" value={settings.bankIfsc} onChange={(v) => set("bankIfsc", v.toUpperCase())} />
                <TextField label="Branch" value={settings.bankBranch} onChange={(v) => set("bankBranch", v)} />
                <TextField label="UPI ID" value={settings.upiId} onChange={(v) => set("upiId", v)} />
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        <div className="min-w-0">
          <div className="xl:sticky xl:top-24 space-y-2">
            <p className="text-sm font-medium text-muted-foreground">Preview with sample data</p>
            <ScaledPreview>
              <InvoiceDocument settings={settings} invoice={sample} />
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
      <div className="flex items-center gap-3">
        {value ? (
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={value} alt={label} className="h-14 max-w-[140px] rounded border object-contain bg-white" />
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
        <Button type="button" variant="outline" size="sm" asChild>
          <label className="cursor-pointer">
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
