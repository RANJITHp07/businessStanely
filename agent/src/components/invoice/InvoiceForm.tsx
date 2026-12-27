"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "react-toastify";
import { Loader2, Pencil, Plus, Trash2, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import SearchableSelect from "@/components/SearchableSelect";
import { ClientDialog, clientDisplayName, type ClientRecord } from "@/components/invoice/ClientDialog";
import { InvoiceDocument } from "@/components/invoice/InvoiceDocument";
import { ScaledPreview } from "@/components/invoice/ScaledPreview";
import {
  addDays,
  calculateInvoiceTotals,
  CURRENCIES,
  EXPORT_PLACE,
  EXPORT_TYPES,
  formatMoney,
  labelOf,
  nextQuoteNumberOf,
  DEFAULT_INVOICE_SETTINGS,
  formatInvoiceNumber,
  INDIAN_STATES,
  TAX_RATES,
  toDateInput,
  type Invoice,
  type InvoiceSettings,
  type InvoiceTemplate,
} from "@/lib/invoice";
import { findProducts, productKey, productNames, syncTerms, type ProductTemplate } from "@/lib/productTemplate";

interface ItemRow {
  name: string;
  description: string;
  sac: string;
  quantity: string;
  rate: string;
  taxRate: string;
  extra: Record<string, string>;
  /** Product last filled into this row, and the terms it brought. */
  product?: string;
  productTerms?: string;
}

const termBlocks = (rows: ItemRow[]) => [...new Set(rows.map((row) => row.productTerms ?? "").filter(Boolean))];

interface ClientOption {
  id: string;
  name: string;
  email?: string;
}

const PAYMENT_TERM_OPTIONS = [
  { label: "Due on Receipt", days: 0 },
  { label: "Net 7", days: 7 },
  { label: "Net 15", days: 15 },
  { label: "Net 30", days: 30 },
  { label: "Net 45", days: 45 },
  { label: "Net 60", days: 60 },
];

const termLabelForDays = (days: number) =>
  PAYMENT_TERM_OPTIONS.find((t) => t.days === days)?.label ?? `Net ${days}`;

const emptyItem = (taxRate: number, sac = ""): ItemRow => ({
  name: "",
  description: "",
  sac,
  quantity: "1",
  rate: "",
  taxRate: String(taxRate),
  extra: {},
});

const nextNumberOf = (t: InvoiceTemplate) =>
  formatInvoiceNumber(t.numberPrefix, t.nextNumber, t.numberPadding);

/** Create (no `invoice`) or edit an invoice. A new one can start as a copy of `source`. */
export function InvoiceForm({
  invoice,
  source,
  docType,
}: {
  invoice?: Invoice;
  source?: Invoice;
  docType?: "quote" | "invoice";
}) {
  const from = invoice ?? source;
  const router = useRouter();
  const isEdit = !!invoice;
  const quote = invoice ? invoice.docType === "quote" : docType === "quote";
  const docWord = quote ? "Quote" : "Invoice";
  const notesFor = (t: Pick<InvoiceSettings, "defaultNotes" | "defaultQuoteNotes">) =>
    quote ? (t.defaultQuoteNotes ?? "") : t.defaultNotes;
  const numberFor = (t: InvoiceTemplate) => (quote ? nextQuoteNumberOf(t) : nextNumberOf(t));
  const [templates, setTemplates] = useState<InvoiceTemplate[]>([]);
  const [templateId, setTemplateId] = useState(invoice?.templateId ?? "");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<"" | "draft" | "unpaid" | "sent">("");
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [services, setServices] = useState<string[]>([]);
  const [clientDialog, setClientDialog] = useState<"" | "add" | "edit">("");
  const [clientRecord, setClientRecord] = useState<ClientRecord | null>(null);

  const [invoiceNumber, setInvoiceNumber] = useState(invoice?.invoiceNumber ?? "");
  const [invoiceDate, setInvoiceDate] = useState(toDateInput(invoice?.invoiceDate));
  const [dueDate, setDueDate] = useState(invoice?.dueDate ? toDateInput(invoice.dueDate) : "");
  const [validUntil, setValidUntil] = useState(invoice?.validUntil ? toDateInput(invoice.validUntil) : "");
  const [paymentTerms, setPaymentTerms] = useState(from?.paymentTerms ?? "");
  const [reference, setReference] = useState(invoice?.reference ?? "");
  const [clientId, setClientId] = useState(from?.clientId ?? "");
  const [customerName, setCustomerName] = useState(from?.customerName ?? "");
  const [customerEmail, setCustomerEmail] = useState(from?.customerEmail ?? "");
  const [customerPhone, setCustomerPhone] = useState(from?.customerPhone ?? "");
  const [billingAddress, setBillingAddress] = useState(from?.billingAddress ?? "");
  const [shipSame, setShipSame] = useState(
    !from?.shippingAddress || from.shippingAddress === from.billingAddress,
  );
  const [showShipTo, setShowShipTo] = useState(from ? !!from.shippingAddress : true);
  const [shippingAddress, setShippingAddress] = useState(from?.shippingAddress ?? "");
  const [customerGstin, setCustomerGstin] = useState(from?.customerGstin ?? "");
  const [placeOfSupply, setPlaceOfSupply] = useState(from?.placeOfSupply ?? "");
  const [currency, setCurrency] = useState(from?.currency || "INR");
  const [exchangeRate, setExchangeRate] = useState(
    from?.currency && from.currency !== "INR" ? String(from.exchangeRate ?? "") : "",
  );
  const [exportType, setExportType] = useState(from?.exportType || "lut");
  const [customerCountry, setCustomerCountry] = useState(from?.customerCountry ?? "");
  const [items, setItems] = useState<ItemRow[]>(
    from?.items.map((item) => ({
      name: item.name,
      description: item.description ?? "",
      sac: item.sac ?? "",
      quantity: String(item.quantity),
      rate: String(item.rate),
      taxRate: String(item.taxRate),
      extra: item.extra ?? {},
    })) ?? [],
  );
  const [discountType, setDiscountType] = useState(from?.discountType ?? "percent");
  const [discountValue, setDiscountValue] = useState(String(from?.discountValue ?? 0));
  const [adjustment, setAdjustment] = useState(String(from?.adjustment ?? 0));
  const [discountLabel, setDiscountLabel] = useState(from?.discountLabel ?? "");
  const [adjustmentLabel, setAdjustmentLabel] = useState(from?.adjustmentLabel ?? "");
  const [notes, setNotes] = useState(from?.notes ?? "");
  const [terms, setTerms] = useState(from?.terms ?? "");
  const [products, setProducts] = useState<ProductTemplate[]>([]);
  // Product terms already reflected in the terms box.
  const addedTerms = useRef<string[]>([]);

  useEffect(() => {
    const load = async () => {
      try {
        const [clientsRes, servicesRes, templatesRes, productsRes] = await Promise.all([
          fetch("/api/clients?view=options", { cache: "no-store" }),
          fetch("/api/task-categories?lite=true", { cache: "no-store" }),
          fetch("/api/invoices/templates", { cache: "no-store" }),
          fetch("/api/product-templates", { cache: "no-store" }),
        ]);
        if (productsRes.ok) {
          const list: ProductTemplate[] = await productsRes.json();
          setProducts(list);
          // A saved or copied document already has its terms: only note which
          // product they came from, so removing that item removes them.
          if (from) {
            const known = from.items.map((item) => {
              const match = findProducts(list, item.name);
              return match.length === 1 ? (match[0].terms ?? "") : "";
            });
            addedTerms.current = [...new Set(known.filter(Boolean))];
            setItems((prev) =>
              prev.map((row, i) => ({ ...row, product: productKey(row.name), productTerms: known[i] ?? "" })),
            );
          }
        }
        if (clientsRes.ok) setClients(await clientsRes.json());
        if (servicesRes.ok) {
          const data = await servicesRes.json();
          const list = Array.isArray(data) ? data : data.categories ?? [];
          setServices([...new Set<string>(list.map((c: { name?: string }) => c.name).filter(Boolean))]);
        }

        if (!templatesRes.ok) throw new Error("Failed to load invoice templates");
        // An existing invoice keeps what it was created with, so only new ones pick.
        const all: InvoiceTemplate[] = await templatesRes.json();
        const usable = all.filter((t) => !t.deletedAt);
        setTemplates(invoice ? all : usable);
        const selected = invoice
          ? (all.find((t) => t.id === invoice.templateId) ?? all[0])
          : (usable.find((t) => t.id === source?.templateId) ?? usable[0]);
        if (!selected) return;
        setTemplateId(selected.id);

        // A copy keeps the source's content with a new number and dates.
        if (!invoice && source) {
          const today = toDateInput();
          const gap = source.dueDate
            ? Math.round((Date.parse(source.dueDate) - Date.parse(source.invoiceDate)) / 86_400_000)
            : selected.paymentTermsDays;
          setInvoiceNumber(numberFor(selected));
          if (quote) setValidUntil(addDays(today, 30));
          setDueDate(addDays(today, Math.max(0, gap)));
        } else if (!invoice) {
          // New invoices start from the template's defaults.
          const today = toDateInput();
          setInvoiceNumber(numberFor(selected));
          if (quote) setValidUntil(addDays(today, 30));
          setPaymentTerms(termLabelForDays(selected.paymentTermsDays));
          setDueDate(addDays(today, selected.paymentTermsDays));
          setPlaceOfSupply(selected.state);
          setItems([emptyItem(selected.defaultTaxRate, selected.defaultSac ?? "")]);
          setNotes(notesFor(selected));
          setTerms(selected.defaultTerms);
        }
      } catch (error) {
        console.error(error);
        toast.error("Failed to load invoice templates");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [invoice, source]);

  const template = templates.find((t) => t.id === templateId);
  const settings = invoice?.snapshot ?? template ?? DEFAULT_INVOICE_SETTINGS;

  // Switching company swaps in its defaults, keeping anything typed over them.
  const selectTemplate = (id: string) => {
    const next = templates.find((t) => t.id === id);
    if (!next) return;
    setInvoiceNumber(numberFor(next));
    if (notes === notesFor(settings)) setNotes(notesFor(next));
    // Swap the company's general terms and keep the product terms below them.
    const general = settings.defaultTerms;
    if (general ? terms.startsWith(general) : terms === addedTerms.current.join("\n")) {
      setTerms([next.defaultTerms, terms.slice(general.length).replace(/^\n+/, "")].filter(Boolean).join("\n"));
    }
    if (!isExport && placeOfSupply === settings.state) setPlaceOfSupply(next.state);
    if (paymentTerms === termLabelForDays(settings.paymentTermsDays)) {
      setPaymentTerms(termLabelForDays(next.paymentTermsDays));
      if (invoiceDate) setDueDate(addDays(invoiceDate, next.paymentTermsDays));
    }
    setItems((prev) =>
      prev.map((item) =>
        ({
          ...item,
          taxRate: item.taxRate === String(settings.defaultTaxRate) ? String(next.defaultTaxRate) : item.taxRate,
          sac: item.sac === (settings.defaultSac ?? "") ? (next.defaultSac ?? "") : item.sac,
        }),
      ),
    );
    setTemplateId(id);
  };

  const selectClient = async (id: string) => {
    setClientId(id);
    if (!id) {
      setClientRecord(null);
      return;
    }
    try {
      const res = await fetch(`/api/clients/${id}`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      applyClient(await res.json());
    } catch {
      toast.error("Could not load the client's details");
    }
  };

  const applyClient = (client: ClientRecord & { contactEmail?: string | null }) => {
    setClientRecord(client);
    setCustomerName(clientDisplayName(client));
    setCustomerEmail(client.contactEmail || client.email || "");
    setCustomerPhone(client.phoneNumber || "");
    setBillingAddress(client.address || "");
    setCustomerGstin(client.gstNumber || "");
  };

  const onClientSaved = (client: ClientRecord) => {
    const option = { id: client.id, name: clientDisplayName(client), email: client.email };
    setClients((prev) => [option, ...prev.filter((c) => c.id !== client.id)]);
    setClientId(client.id);
    applyClient(client);
  };

  const onTermsChange = (label: string) => {
    setPaymentTerms(label);
    const term = PAYMENT_TERM_OPTIONS.find((t) => t.label === label);
    if (term && invoiceDate) setDueDate(addDays(invoiceDate, term.days));
  };

  const onInvoiceDateChange = (value: string) => {
    setInvoiceDate(value);
    const term = PAYMENT_TERM_OPTIONS.find((t) => t.label === paymentTerms);
    if (term && value) setDueDate(addDays(value, term.days));
  };

  const updateItem = (index: number, field: Exclude<keyof ItemRow, "extra">, value: string) =>
    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== index) return item;
        const renamed = field === "name" && productKey(value) !== item.product;
        return { ...item, [field]: value, ...(renamed ? { product: undefined, productTerms: "" } : {}) };
      }),
    );

  // Fills the row from a product template; a package adds one row per product.
  const applyProduct = (index: number, name: string) =>
    setItems((prev) => {
      const row = prev[index];
      const match = findProducts(products, name);
      if (!row || !match.length || row.product === productKey(name)) return prev;
      const filled = match.map((product, n) => {
        const base = n === 0 ? row : emptyItem(settings.defaultTaxRate, settings.defaultSac ?? "");
        return {
          ...base,
          name: product.name,
          product: productKey(product.name),
          productTerms: product.terms ?? "",
          description: base.description || (product.description ?? ""),
          rate: base.rate || (product.rate == null ? "" : String(product.rate)),
          sac: product.sac || base.sac,
          taxRate: product.taxRate == null ? base.taxRate : String(product.taxRate),
        };
      });
      return [...prev.slice(0, index), ...filled, ...prev.slice(index + 1)];
    });

  useEffect(() => {
    const before = addedTerms.current;
    const after = termBlocks(items);
    if (before.join("\0") === after.join("\0")) return;
    addedTerms.current = after;
    setTerms((current) => syncTerms(current, before, after));
  }, [items]);

  const updateExtra = (index: number, id: string, value: string) =>
    setItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, extra: { ...item.extra, [id]: value } } : item)),
    );

  const parsedItems = useMemo(
    () =>
      items.map((item) => ({
        name: item.name,
        description: item.description,
        sac: item.sac,
        quantity: Number(item.quantity) || 0,
        rate: Number(item.rate) || 0,
        taxRate: Number(item.taxRate) || 0,
        extra: item.extra,
      })),
    [items],
  );

  const totals = calculateInvoiceTotals({
    items: parsedItems,
    discountType,
    discountValue: Number(discountValue) || 0,
    adjustment: Number(adjustment) || 0,
    placeOfSupply,
    firmState: settings.state,
    zeroRated: !!settings.noGst || (placeOfSupply === EXPORT_PLACE && exportType === "lut"),
  });
  const isExport = placeOfSupply === EXPORT_PLACE;
  // Same as billing still prints a Ship To block when "Show Ship To" is ticked.
  const effectiveShipTo = shipSame ? (showShipTo ? billingAddress : "") : shippingAddress;
  const money = (value: number) => formatMoney(value, isExport ? currency : "INR");

  const setExport = (next: boolean) => {
    setPlaceOfSupply(next ? EXPORT_PLACE : settings.state);
    setCurrency(next ? "USD" : "INR");
    if (next) setCustomerGstin("");
  };

  // A GST invoice must carry an HSN/SAC on each line (drafts may be incomplete).
  const sacRequired = !quote && !settings.noGst && !!settings.showSacColumn;

  const save = async (saveAs: "draft" | "unpaid" | "sent") => {
    if (!customerName.trim()) return toast.error("Customer name is required");
    if (isExport && !customerCountry.trim()) return toast.error("Customer country is required");
    if (isExport && currency !== "INR" && !(Number(exchangeRate) > 0)) {
      return toast.error(`Enter the INR exchange rate for ${currency}`);
    }
    if (!parsedItems.some((item) => item.name.trim())) return toast.error("Add at least one item");
    if (saveAs !== "draft" && sacRequired && parsedItems.some((item) => item.name.trim() && !item.sac.trim())) {
      return toast.error("HSN/SAC is required for every item on a GST invoice");
    }
    setSaving(saveAs);
    try {
      const res = await fetch(isEdit ? `/api/invoices/${invoice!.id}` : "/api/invoices", {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          saveAs,
          docType: quote ? "quote" : "invoice",
          validUntil: quote ? validUntil : null,
          templateId: templateId || null,
          invoiceNumber,
          invoiceDate,
          dueDate,
          paymentTerms,
          reference,
          clientId: clientId || null,
          customerName,
          customerEmail,
          customerPhone,
          billingAddress,
          shippingAddress: effectiveShipTo,
          customerGstin,
          placeOfSupply,
          currency,
          exchangeRate: Number(exchangeRate) || 1,
          exportType: isExport ? exportType : null,
          customerCountry,
          items: parsedItems,
          discountType,
          discountValue: Number(discountValue) || 0,
          adjustment: Number(adjustment) || 0,
          discountLabel,
          adjustmentLabel,
          notes,
          terms,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save invoice");
      // Editing a draft and choosing "Save and Send" also marks it sent.
      if (isEdit && saveAs !== "draft" && invoice!.status === "Draft") {
        await fetch(`/api/invoices/${invoice!.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: saveAs === "sent" ? "send" : "save" }),
        });
      }
      toast.success(`${docWord} ${isEdit ? "updated" : "created"}`);
      router.replace(`/invoices/${data.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong");
    } finally {
      setSaving("");
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-gray-500" />
      </div>
    );
  }

  if (!isEdit && templates.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-20 text-center">
        <p className="text-muted-foreground">Create an invoice template before making an invoice.</p>
        <Link href="/invoices/templates/new">
          <Button>Create Template</Button>
        </Link>
      </div>
    );
  }

  const isDraft = !isEdit || invoice!.status === "Draft";

  return (
    <div className="container mx-auto p-4 md:p-6 max-w-[1500px]">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold">{isEdit ? `Edit ${invoice!.invoiceNumber}` : `New ${docWord}`}</h1>
          {!settings.businessName && (
            <p className="text-sm text-amber-700 mt-1">
              Your firm details aren&apos;t set yet.{" "}
              <Link href="/invoices/templates" className="underline">
                Add your firm details
              </Link>
            </p>
          )}
        </div>
        <Link href="/invoices/templates">
          <Button variant="outline" size="sm">
            <Settings2 className="h-4 w-4 mr-2" /> Templates
          </Button>
        </Link>
      </div>

      <div className="grid gap-6 lg:h-[calc(100vh-11rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] xl:grid-cols-[minmax(0,1fr)_minmax(0,620px)]">
        <div className="space-y-6 min-w-0 lg:h-full lg:overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <ClientDialog
            open={clientDialog !== ""}
            onOpenChange={(open) => !open && setClientDialog("")}
            client={clientDialog === "edit" ? clientRecord : null}
            onSaved={onClientSaved}
          />
          <Card>
            <CardHeader>
              <CardTitle>Customer</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              <div className="md:col-span-2 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <Label>Select client</Label>
                  <div className="flex items-center gap-2">
                    {clientId && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={async () => {
                          if (!clientRecord) {
                            try {
                              const res = await fetch(`/api/clients/${clientId}`, { cache: "no-store" });
                              if (!res.ok) throw new Error();
                              setClientRecord(await res.json());
                            } catch {
                              return toast.error("Could not load the client's details");
                            }
                          }
                          setClientDialog("edit");
                        }}
                      >
                        <Pencil className="mr-1 h-3.5 w-3.5" /> Edit client
                      </Button>
                    )}
                    <Button type="button" variant="outline" size="sm" onClick={() => setClientDialog("add")}>
                      <Plus className="mr-1 h-3.5 w-3.5" /> Add client
                    </Button>
                  </div>
                </div>
                <SearchableSelect
                  value={clientId}
                  onChange={selectClient}
                  options={clients.map((c) => ({
                    value: c.id,
                    label: c.email ? `${c.name} (${c.email})` : c.name,
                  }))}
                  placeholder="Pick an existing client, or type the details below"
                  searchPlaceholder="Search clients..."
                  emptyText="No clients found"
                />
              </div>
              <Field label="Customer type">
                <Select value={isExport ? "export" : "domestic"} onValueChange={(v) => setExport(v === "export")}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="domestic">India</SelectItem>
                    <SelectItem value="export">Foreign (export)</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Customer name *">
                <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
              </Field>
              {isExport ? (
                <Field label="Country *">
                  <Input value={customerCountry} onChange={(e) => setCustomerCountry(e.target.value)} />
                </Field>
              ) : (
              <Field label="GSTIN">
                <Input
                  value={customerGstin}
                  onChange={(e) => setCustomerGstin(e.target.value.toUpperCase())}
                  placeholder="Leave blank for unregistered customers"
                />
              </Field>
              )}
              <Field label="Email">
                <Input type="email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} />
              </Field>
              <Field label="Phone">
                <Input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} />
              </Field>
              {clientId ? (
                <div className="md:col-span-2 space-y-1">
                  <Label>Billing address</Label>
                  <p className="whitespace-pre-line text-sm text-muted-foreground">
                    {billingAddress || "No address saved for this client. Use Edit client to add one."}
                  </p>
                </div>
              ) : (
                <div className="md:col-span-2 space-y-2">
                  <Label>Billing address</Label>
                  <Textarea rows={3} value={billingAddress} onChange={(e) => setBillingAddress(e.target.value)} />
                </div>
              )}
              <div className="md:col-span-2 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <Label>Shipping address</Label>
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox checked={shipSame} onCheckedChange={(v) => setShipSame(v === true)} />
                    Same as billing address
                  </label>
                </div>
                {shipSame ? (
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox checked={showShipTo} onCheckedChange={(v) => setShowShipTo(v === true)} />
                    Show Ship To on the invoice
                  </label>
                ) : (
                  <Textarea rows={3} value={shippingAddress} onChange={(e) => setShippingAddress(e.target.value)} />
                )}
              </div>
              {isExport ? (
                <>
                  <Field label="Currency">
                    <Select value={currency} onValueChange={setCurrency}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CURRENCIES.map((code) => (
                          <SelectItem key={code} value={code}>
                            {code}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  {currency !== "INR" && (
                    <Field label={`Exchange rate (₹ per 1 ${currency}) *`}>
                      <Input
                        type="number"
                        min="0"
                        step="any"
                        value={exchangeRate}
                        onChange={(e) => setExchangeRate(e.target.value)}
                      />
                    </Field>
                  )}
                  {!settings.noGst && (
                  <Field label="GST on export">
                    <Select value={exportType} onValueChange={setExportType}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {EXPORT_TYPES.map((type) => (
                          <SelectItem key={type.value} value={type.value}>
                            {type.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {exportType === "lut" &&
                      (settings.lutNumber ? (
                        <p className="text-xs text-muted-foreground">LUT No. {settings.lutNumber}</p>
                      ) : (
                        <p className="text-xs text-amber-700">Add your LUT number in the template's Firm details.</p>
                      ))}
                  </Field>
                  )}
                </>
              ) : (
              <>
              <Field label="Currency">
                <Select
                  value="INR"
                  onValueChange={(code) => {
                    if (code === "INR") return;
                    setExport(true);
                    setCurrency(code);
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CURRENCIES.map((code) => (
                      <SelectItem key={code} value={code}>
                        {code}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Picking another currency makes this a foreign (export) invoice.
                </p>
              </Field>
              <Field label="Place of supply *">
                <Select value={placeOfSupply} onValueChange={setPlaceOfSupply}>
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
                {!settings.noGst && (
                <p className="text-xs text-muted-foreground">
                  {!settings.state
                    ? "Set the company's state in its template to split GST correctly."
                    : totals.isInterState
                      ? "Different state from your firm: IGST applies."
                      : "Same state as your firm: CGST + SGST apply."}
                </p>
                )}
              </Field>
              </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Invoice details</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              <Field label="Company / template">
                <Select value={templateId} onValueChange={selectTemplate} disabled={isEdit}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select template" />
                  </SelectTrigger>
                  <SelectContent>
                    {templates.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label={`${docWord} number`}>
                <Input value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} />
              </Field>
              <Field label="Reference / Order no.">
                <Input value={reference} onChange={(e) => setReference(e.target.value)} />
              </Field>
              <Field label={`${docWord} date`}>
                <Input type="date" value={invoiceDate} onChange={(e) => onInvoiceDateChange(e.target.value)} />
              </Field>
              {quote ? (
                <Field label="Valid until">
                  <Input type="date" value={validUntil} min={invoiceDate} onChange={(e) => setValidUntil(e.target.value)} />
                </Field>
              ) : (
              <>
              <Field label="Payment terms">
                <Select value={paymentTerms} onValueChange={onTermsChange}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select terms" />
                  </SelectTrigger>
                  <SelectContent>
                    {PAYMENT_TERM_OPTIONS.map((t) => (
                      <SelectItem key={t.label} value={t.label}>
                        {t.label}
                      </SelectItem>
                    ))}
                    {paymentTerms && !PAYMENT_TERM_OPTIONS.some((t) => t.label === paymentTerms) && (
                      <SelectItem value={paymentTerms}>{paymentTerms}</SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Due date">
                <Input type="date" value={dueDate} min={invoiceDate} onChange={(e) => setDueDate(e.target.value)} />
              </Field>
              </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Items</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <datalist id="invoice-services">
                {[...new Set([...productNames(products), ...services])].map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
              {items.map((item, index) => {
                const amount = (Number(item.quantity) || 0) * (Number(item.rate) || 0);
                return (
                  <div key={index} className="rounded-lg border p-3 space-y-3">
                    <div className="flex items-start gap-2">
                      <span className="mt-2 text-sm text-muted-foreground w-5">{index + 1}.</span>
                      <div className="grid flex-1 gap-3 md:grid-cols-[minmax(0,1fr)_120px]">
                        <Input
                          list="invoice-services"
                          placeholder="Item or service name"
                          value={item.name}
                          onChange={(e) => {
                            updateItem(index, "name", e.target.value);
                            // No inputType (or a replacement) means picked from the list, not typed.
                            const { inputType } = e.nativeEvent as InputEvent;
                            if (!inputType || inputType === "insertReplacementText") {
                              applyProduct(index, e.target.value);
                            }
                          }}
                          onBlur={(e) => applyProduct(index, e.target.value)}
                        />
                        {settings.showSacColumn && (
                          <Input
                            placeholder={sacRequired ? "HSN/SAC *" : "HSN/SAC"}
                            value={item.sac}
                            onChange={(e) => updateItem(index, "sac", e.target.value)}
                          />
                        )}
                        <Textarea
                          rows={2}
                          className="md:col-span-2"
                          placeholder="Description (optional)"
                          value={item.description}
                          onChange={(e) => updateItem(index, "description", e.target.value)}
                        />
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="text-red-600"
                        disabled={items.length === 1}
                        onClick={() => setItems((prev) => prev.filter((_, i) => i !== index))}
                        aria-label="Remove item"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                    {!!settings.customColumns?.length && (
                      <div className="grid grid-cols-2 gap-3 pl-7 pr-10 sm:grid-cols-4">
                        {settings.customColumns.map((column) => (
                          <Field key={column.id} label={column.label}>
                            <Input
                              value={item.extra[column.id] ?? ""}
                              onChange={(e) => updateExtra(index, column.id, e.target.value)}
                            />
                          </Field>
                        ))}
                      </div>
                    )}
                    <div className={`grid grid-cols-2 gap-3 pl-7 pr-10 ${settings.noGst ? "sm:grid-cols-3" : "sm:grid-cols-4"}`}>
                      <Field label={labelOf(settings, "quantity")}>
                        <Input
                          type="number"
                          min="0"
                          step="any"
                          value={item.quantity}
                          onChange={(e) => updateItem(index, "quantity", e.target.value)}
                        />
                      </Field>
                      <Field label={`${labelOf(settings, "rate")} (${isExport ? currency : "INR"})`}>
                        <Input
                          type="number"
                          min="0"
                          step="any"
                          value={item.rate}
                          onChange={(e) => updateItem(index, "rate", e.target.value)}
                        />
                      </Field>
                      {!settings.noGst && (
                      <Field label="GST">
                        <Select value={item.taxRate} onValueChange={(v) => updateItem(index, "taxRate", v)}>
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {[...new Set([...TAX_RATES, Number(item.taxRate) || 0])].map((rate) => (
                              <SelectItem key={rate} value={String(rate)}>
                                {rate}%
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <p className="text-xs text-muted-foreground">
                          {totals.isInterState
                            ? `IGST ${Number(item.taxRate) || 0}%`
                            : settings.taxDisplay === "single"
                              ? `GST ${Number(item.taxRate) || 0}%`
                            : `CGST ${(Number(item.taxRate) || 0) / 2}% + SGST ${(Number(item.taxRate) || 0) / 2}%`}
                        </p>
                      </Field>
                      )}
                      <Field label="Amount">
                        <p className="h-9 flex items-center font-medium">{money(amount)}</p>
                      </Field>
                    </div>
                  </div>
                );
              })}
              <Button
                type="button"
                variant="outline"
                onClick={() => setItems((prev) => [...prev, emptyItem(settings.defaultTaxRate, settings.defaultSac ?? "")])}
              >
                <Plus className="h-4 w-4 mr-2" /> Add item
              </Button>

              <div className="ml-auto max-w-sm space-y-3 border-t pt-4">
                <Row label="Sub Total" value={money(totals.subTotal)} />
                <div className="flex items-center justify-between gap-3">
                  <Input
                    className="h-8 max-w-[11rem] text-sm"
                    value={discountLabel}
                    onChange={(e) => setDiscountLabel(e.target.value)}
                    placeholder={labelOf(settings, "discount")}
                    aria-label="Discount heading"
                  />
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      min="0"
                      step="any"
                      className="w-24"
                      value={discountValue}
                      onChange={(e) => setDiscountValue(e.target.value)}
                    />
                    <Select value={discountType} onValueChange={setDiscountType}>
                      <SelectTrigger className="w-20">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="percent">%</SelectItem>
                        <SelectItem value="amount">₹</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                {settings.noGst ? null : !totals.isInterState && settings.taxDisplay === "single" ? (
                  <Row label="GST" value={money(totals.taxTotal)} />
                ) : totals.isInterState ? (
                  <Row label="IGST" value={money(totals.igst)} />
                ) : (
                  <>
                    <Row label="CGST" value={money(totals.cgst)} />
                    <Row label="SGST" value={money(totals.sgst)} />
                  </>
                )}
                <div className="flex items-center justify-between gap-3">
                  <Input
                    className="h-8 max-w-[11rem] text-sm"
                    value={adjustmentLabel}
                    onChange={(e) => setAdjustmentLabel(e.target.value)}
                    placeholder="Adjustment / Round off"
                    aria-label="Adjustment heading"
                  />
                  <Input
                    type="number"
                    step="any"
                    className="w-28 text-right"
                    value={adjustment}
                    onChange={(e) => setAdjustment(e.target.value)}
                  />
                </div>
                <p className="-mt-1 text-xs text-muted-foreground">
                  Rename these two lines, e.g. "Government Fee" or "Other Expense". Use a minus for a deduction. The
                  adjustment is added after tax.
                </p>
                <div className="flex justify-between border-t pt-3 text-lg font-bold">
                  <span>Total</span>
                  <span>{money(totals.total)}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Notes &amp; terms</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              <Field label="Customer notes">
                <Textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </Field>
              <Field label="Terms & conditions">
                <Textarea rows={4} value={terms} onChange={(e) => setTerms(e.target.value)} />
              </Field>
            </CardContent>
          </Card>

          <div className="flex flex-wrap justify-end gap-3 pb-6">
            <Button variant="outline" onClick={() => router.back()} disabled={!!saving}>
              Cancel
            </Button>
            <Button variant="outline" onClick={() => save("draft")} disabled={!!saving}>
              {saving === "draft" && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {isEdit ? (isDraft ? "Save Draft" : "Save Changes") : "Save as Draft"}
            </Button>
            {isDraft && !quote && (
              <Button variant="outline" onClick={() => save("unpaid")} disabled={!!saving}>
                {saving === "unpaid" && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Save
              </Button>
            )}
            {isDraft && (
              <Button onClick={() => save("sent")} disabled={!!saving}>
                {saving === "sent" && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Save and Mark as Sent
              </Button>
            )}
          </div>
        </div>

        <div className="min-w-0 lg:h-full lg:overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="space-y-2">
            <p className="text-sm font-medium text-muted-foreground">Live preview</p>
            <ScaledPreview>
              <InvoiceDocument
                settings={settings}
                invoice={{
                  invoiceNumber,
                  invoiceDate,
                  dueDate: quote ? null : dueDate,
                  docType: quote ? "quote" : "invoice",
                  validUntil: quote ? validUntil || null : null,
                  paymentTerms,
                  reference,
                  customerName,
                  customerEmail,
                  customerPhone,
                  billingAddress,
                  shippingAddress: effectiveShipTo || null,
                  customerGstin,
                  placeOfSupply,
                  currency: isExport ? currency : "INR",
                  exchangeRate: Number(exchangeRate) || 0,
                  exportType: isExport ? exportType : null,
                  customerCountry: isExport ? customerCountry : null,
                  items: parsedItems,
                  discountType,
                  discountValue: Number(discountValue) || 0,
                  adjustment: Number(adjustment) || 0,
                  discountLabel,
                  adjustmentLabel,
                  amountPaid: invoice?.amountPaid ?? 0,
                  notes,
                  terms,
                  statusLabel: isDraft ? "Draft" : undefined,
                }}
              />
            </ScaledPreview>
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2 min-w-0">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-sm">
      <span>{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}
