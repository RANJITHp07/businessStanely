import prisma from "@/lib/prisma";
import {
  calculateInvoiceTotals,
  CURRENCIES,
  EXPORT_PLACE,
  DEFAULT_INVOICE_SETTINGS,
  formatInvoiceNumber,
  LABELS,
  MAX_CUSTOM_COLUMNS,
  REMOVABLE_COLUMNS,
  TAX_DISPLAYS,
  PAYMENT_MODES,
  round2,
  type InvoiceItemInput,
} from "@/lib/invoice";

/** Every template, default first, including deleted ones. */
export function getAllTemplates() {
  return prisma.invoiceTemplate.findMany({
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });
}

/**
 * Takes the next free number from a template's invoice or quote series.
 * The counter is bumped atomically so two people saving at once don't get the
 * same number; numbers already on a document (typed by hand, or a converted
 * quote's old number) are skipped.
 */
export async function takeNumber(templateId: string, quote: boolean) {
  const where = { id: templateId };
  if (quote) {
    // Older templates have no quote counter, and incrementing null stays null.
    const current = await prisma.invoiceTemplate.findUniqueOrThrow({ where });
    if (current.quoteNextNumber == null) {
      await prisma.invoiceTemplate.update({ where, data: { quoteNextNumber: 1 } });
    }
  }
  for (;;) {
    const bumped = await prisma.invoiceTemplate.update({
      where,
      data: quote ? { quoteNextNumber: { increment: 1 } } : { nextNumber: { increment: 1 } },
    });
    const number = formatInvoiceNumber(
      quote ? bumped.quotePrefix || "QT-" : bumped.numberPrefix,
      (quote ? bumped.quoteNextNumber! : bumped.nextNumber) - 1,
      bumped.numberPadding,
    );
    const used = await prisma.invoice.findFirst({
      where: { OR: [{ invoiceNumber: number }, { quoteNumber: number }] },
      select: { id: true },
    });
    if (!used) return number;
  }
}

/** Validates a template body from the editor. */
export function sanitizeTemplateInput(body: Record<string, unknown>) {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) throw new InvoiceInputError("Template name is required.");
  const data: Record<string, unknown> & { name: string } = { ...sanitizeSettingsInput(body), name };
  return data;
}

// Prisma turns each updated field into a pipeline stage, and shared Atlas
// clusters reject pipelines longer than 50, so a template is saved in batches.
const UPDATE_BATCH_SIZE = 40;

export async function updateTemplate(id: string, data: Record<string, unknown>) {
  const entries = Object.entries(data);
  const updates = [];
  for (let i = 0; i < entries.length; i += UPDATE_BATCH_SIZE) {
    const batch = Object.fromEntries(entries.slice(i, i + UPDATE_BATCH_SIZE));
    updates.push(prisma.invoiceTemplate.update({ where: { id }, data: batch }));
  }
  const results = await prisma.$transaction(updates);
  return results[results.length - 1];
}

/**
 * Every series (each template's invoices and quotes) needs its own prefix, or
 * two of them hand out the same numbers. Only prefixes being changed are
 * checked, so a template with an old clash can still be saved.
 */
export async function assertPrefixFree(data: Record<string, unknown>, ownId?: string) {
  const templates = await getAllTemplates();
  const own = templates.find((t) => t.id === ownId);
  const invoicePrefix = String(data.numberPrefix ?? own?.numberPrefix ?? "INV-");
  const quotePrefix = String((data.quotePrefix ?? own?.quotePrefix) || "QT-");
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const changed = [
    ...(own && same(own.numberPrefix, invoicePrefix) ? [] : [invoicePrefix]),
    ...(own && same(own.quotePrefix || "QT-", quotePrefix) ? [] : [quotePrefix]),
  ];
  if (changed.length && same(invoicePrefix, quotePrefix)) {
    throw new InvoiceInputError("The quote prefix must differ from the invoice prefix.");
  }
  for (const prefix of changed) {
    const clash = templates.find(
      (t) => t.id !== ownId && (same(t.numberPrefix, prefix) || same(t.quotePrefix || "QT-", prefix)),
    );
    if (clash) {
      throw new InvoiceInputError(
        `Prefix "${prefix}" is already used by ${clash.deletedAt ? "the deleted " : ""}template "${clash.name}".`,
      );
    }
  }
}

const STRING_FIELDS = [
  "businessName", "addressLine1", "addressLine2", "city", "state", "pincode",
  "country", "gstin", "pan", "email", "phone", "website", "numberPrefix", "quotePrefix", "quoteTitle",
  "defaultNotes", "defaultQuoteNotes", "defaultTerms", "defaultSac", "bankName", "bankAccountName", "bankAccountType",
  "bankAccountNumber", "bankIfsc", "bankBranch", "upiId", "lutNumber", "swiftCode", "iban", "bankAddress", "templateStyle",
  "accentColor", "documentTitle", "signatoryLabel", "footerText",
] as const;
const BOOLEAN_FIELDS = ["noGst", "showLogo", "showSacColumn", "showBankDetails", "showSignature"] as const;

// Logo and signature are stored inline; keep them small enough for MongoDB
// documents and quick PDF rendering.
const MAX_IMAGE_DATA_URL_LENGTH = 700_000;

function sanitizeImage(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (typeof value !== "string" || !/^data:image\/(png|jpe?g|webp|gif);base64,/.test(value)) {
    throw new InvoiceInputError("Logo and signature must be PNG, JPG, WEBP or GIF images.");
  }
  if (value.length > MAX_IMAGE_DATA_URL_LENGTH) {
    throw new InvoiceInputError("Image is too large. Please use one under 500 KB.");
  }
  return value;
}

export class InvoiceInputError extends Error {}

/** Whitelists and type-checks the settings fields of a template. */
export function sanitizeSettingsInput(body: Record<string, unknown>) {
  const data: Record<string, unknown> = {};
  for (const field of STRING_FIELDS) {
    if (typeof body[field] === "string") data[field] = (body[field] as string).trim();
  }
  for (const field of BOOLEAN_FIELDS) {
    if (typeof body[field] === "boolean") data[field] = body[field];
  }
  const intField = (field: string, min: number, max: number) => {
    if (body[field] === undefined) return;
    const n = Math.floor(Number(body[field]));
    if (!Number.isFinite(n) || n < min || n > max) {
      throw new InvoiceInputError(`${field} must be between ${min} and ${max}.`);
    }
    data[field] = n;
  };
  intField("nextNumber", 1, 999_999_999);
  intField("quoteNextNumber", 1, 999_999_999);
  intField("numberPadding", 0, 10);
  intField("paymentTermsDays", 0, 365);
  if (
    typeof data.quotePrefix === "string" &&
    typeof data.numberPrefix === "string" &&
    data.quotePrefix &&
    data.quotePrefix.toLowerCase() === data.numberPrefix.toLowerCase()
  ) {
    throw new InvoiceInputError("The quote prefix must differ from the invoice prefix.");
  }
  if (body.defaultTaxRate !== undefined) {
    const rate = Number(body.defaultTaxRate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
      throw new InvoiceInputError("Default tax rate must be between 0 and 100.");
    }
    data.defaultTaxRate = rate;
  }
  if (data.templateStyle && !["classic", "modern", "minimal"].includes(data.templateStyle as string)) {
    data.templateStyle = DEFAULT_INVOICE_SETTINGS.templateStyle;
  }
  if (data.accentColor && !/^#[0-9a-fA-F]{6}$/.test(data.accentColor as string)) {
    data.accentColor = DEFAULT_INVOICE_SETTINGS.accentColor;
  }
  if (body.labels && typeof body.labels === "object") {
    const labels = body.labels as Record<string, unknown>;
    data.labels = Object.fromEntries(
      Object.keys(LABELS).flatMap((key) => {
        const text = String(labels[key] ?? "").trim().slice(0, 40);
        return text ? [[key, text]] : [];
      }),
    );
  }
  if (Array.isArray(body.customColumns)) {
    data.customColumns = (body.customColumns as { id?: unknown; label?: unknown }[])
      .map((c) => ({ id: String(c?.id ?? ""), label: String(c?.label ?? "").trim().slice(0, 30) }))
      .filter((c) => /^[a-z0-9]+$/i.test(c.id) && c.label)
      .slice(0, MAX_CUSTOM_COLUMNS);
  }
  if (Array.isArray(body.savedColors)) {
    data.savedColors = [...new Set(body.savedColors.map(String))]
      .filter((color) => /^#[0-9a-fA-F]{6}$/.test(color))
      .slice(0, 12);
  }
  if (Array.isArray(body.hiddenColumns)) {
    const hidden = body.hiddenColumns;
    // HSN/SAC has its own showSacColumn flag.
    data.hiddenColumns = REMOVABLE_COLUMNS.map((c) => c.key).filter((key) => key !== "sac" && hidden.includes(key));
  }
  if (TAX_DISPLAYS.some((option) => option.value === body.taxDisplay)) data.taxDisplay = body.taxDisplay;
  const logo = sanitizeImage(body.logo);
  if (logo !== undefined) data.logo = logo;
  const signature = sanitizeImage(body.signature);
  if (signature !== undefined) data.signature = signature;
  return data;
}

const optionalString = (value: unknown) =>
  typeof value === "string" && value.trim() ? value.trim() : null;

function parseDate(value: unknown, label: string) {
  const date = new Date(String(value ?? ""));
  if (Number.isNaN(date.getTime())) throw new InvoiceInputError(`${label} is invalid.`);
  return date;
}

/**
 * Validates an invoice body and returns the fields to store, with every total
 * recomputed here rather than trusted from the browser.
 */
export function buildInvoiceFields(
  body: Record<string, unknown>,
  firmState: string,
  amountPaid = 0,
  noGst = false,
  requireSac = false,
  quote = false,
) {
  const customerName = optionalString(body.customerName);
  if (!customerName) throw new InvoiceInputError("Customer name is required.");

  const placeOfSupply = optionalString(body.placeOfSupply) ?? firmState;
  if (!placeOfSupply) throw new InvoiceInputError("Place of supply is required.");

  // Blank rows left in the item table are dropped; a row with a price but no
  // name is an error.
  const rawItems = (Array.isArray(body.items) ? (body.items as InvoiceItemInput[]) : []).filter(
    (item) => item && (String(item.name ?? "").trim() || Number(item.rate) > 0),
  );
  if (requireSac && rawItems.some((item) => !String(item.sac ?? "").trim())) {
    throw new InvoiceInputError("HSN/SAC is required for every item on a GST invoice.");
  }
  const isExport = placeOfSupply === EXPORT_PLACE;
  const exportType = !isExport ? null : body.exportType === "igst" ? "igst" : "lut";
  const currency =
    isExport && CURRENCIES.includes(body.currency as (typeof CURRENCIES)[number])
      ? (body.currency as string)
      : "INR";
  const exchangeRate = currency === "INR" ? 1 : Number(body.exchangeRate);
  if (!Number.isFinite(exchangeRate) || exchangeRate <= 0) {
    throw new InvoiceInputError(`Enter the INR exchange rate for ${currency}.`);
  }
  const customerCountry = isExport ? optionalString(body.customerCountry) : null;
  if (isExport && !customerCountry) throw new InvoiceInputError("Customer country is required for export invoices.");

  const totals = calculateInvoiceTotals({
    zeroRated: noGst || exportType === "lut",
    items: rawItems,
    discountType: body.discountType === "amount" ? "amount" : "percent",
    discountValue: Number(body.discountValue) || 0,
    adjustment: Number(body.adjustment) || 0,
    placeOfSupply,
    firmState,
  });
  const items = totals.items
    .filter((item) => item.name)
    .map((item) => ({
      ...item,
      extra: Object.fromEntries(
        Object.entries(item.extra ?? {}).map(([id, value]) => [id, String(value).trim().slice(0, 100)]),
      ),
    }));
  if (items.length === 0) throw new InvoiceInputError("Add at least one item.");
  if (items.length !== totals.items.length) {
    throw new InvoiceInputError("Every item needs a name.");
  }
  if (totals.total < 0) throw new InvoiceInputError("Invoice total cannot be negative.");

  const invoiceDate = parseDate(body.invoiceDate, quote ? "Quote date" : "Invoice date");
  let dueDate: Date | null = null;
  let validUntil: Date | null = null;
  if (quote) {
    // Quotes have no due date; "valid until" is optional.
    if (optionalString(body.validUntil)) {
      validUntil = parseDate(body.validUntil, "Valid until date");
      if (validUntil < invoiceDate) throw new InvoiceInputError("Valid until cannot be before the quote date.");
    }
  } else {
    dueDate = parseDate(body.dueDate, "Due date");
    if (dueDate < invoiceDate) throw new InvoiceInputError("Due date cannot be before the invoice date.");
  }

  return {
    invoiceDate,
    dueDate,
    validUntil,
    docType: quote ? "quote" : "invoice",
    paymentTerms: quote ? null : optionalString(body.paymentTerms),
    reference: optionalString(body.reference),
    clientId:
      typeof body.clientId === "string" && /^[0-9a-f]{24}$/i.test(body.clientId)
        ? body.clientId
        : null,
    customerName,
    customerEmail: optionalString(body.customerEmail),
    customerPhone: optionalString(body.customerPhone),
    billingAddress: optionalString(body.billingAddress),
    shippingAddress: optionalString(body.shippingAddress),
    customerGstin: isExport ? null : (optionalString(body.customerGstin)?.toUpperCase() ?? null),
    placeOfSupply,
    currency,
    exchangeRate,
    exportType,
    customerCountry,
    items,
    discountType: body.discountType === "amount" ? "amount" : "percent",
    discountValue: Math.max(0, Number(body.discountValue) || 0),
    adjustment: round2(Number(body.adjustment) || 0),
    discountLabel: optionalString(body.discountLabel)?.slice(0, 60) ?? null,
    adjustmentLabel: optionalString(body.adjustmentLabel)?.slice(0, 60) ?? null,
    subTotal: totals.subTotal,
    discountAmount: totals.discountAmount,
    taxableAmount: totals.taxableAmount,
    cgst: totals.cgst,
    sgst: totals.sgst,
    igst: totals.igst,
    total: totals.total,
    amountPaid: round2(amountPaid),
    balanceDue: round2(Math.max(0, totals.total - amountPaid)),
    notes: optionalString(body.notes),
    terms: optionalString(body.terms),
  };
}

/** Validates one payment from the Record Payment dialog. */
export function buildPayment(body: Record<string, unknown>, balanceDue: number) {
  const amount = round2(Number(body.amount));
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new InvoiceInputError("Payment amount must be more than zero.");
  }
  if (amount > round2(balanceDue)) {
    throw new InvoiceInputError("Payment is more than the balance due.");
  }
  const mode = PAYMENT_MODES.includes(body.mode as (typeof PAYMENT_MODES)[number])
    ? (body.mode as string)
    : "Other";
  return {
    amount,
    date: parseDate(body.date, "Payment date"),
    mode,
    reference: optionalString(body.reference),
    notes: optionalString(body.notes),
    createdAt: new Date(),
  };
}
