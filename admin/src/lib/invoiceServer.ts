import prisma from "@/lib/prisma";
import {
  calculateInvoiceTotals,
  DEFAULT_INVOICE_SETTINGS,
  PAYMENT_MODES,
  round2,
  type InvoiceItemInput,
} from "@/lib/invoice";

/** The single settings row, created with defaults on first use. */
export async function getInvoiceSettings() {
  const existing = await prisma.invoiceSettings.findFirst();
  if (existing) return existing;
  return prisma.invoiceSettings.create({ data: {} });
}

const STRING_FIELDS = [
  "businessName", "addressLine1", "addressLine2", "city", "state", "pincode",
  "country", "gstin", "pan", "email", "phone", "website", "numberPrefix",
  "defaultNotes", "defaultTerms", "bankName", "bankAccountName",
  "bankAccountNumber", "bankIfsc", "bankBranch", "upiId", "templateStyle",
  "accentColor", "documentTitle", "signatoryLabel", "footerText",
] as const;
const BOOLEAN_FIELDS = ["showLogo", "showSacColumn", "showBankDetails", "showSignature"] as const;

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

/** Whitelists and type-checks a settings update from the admin form. */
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
  intField("numberPadding", 0, 10);
  intField("paymentTermsDays", 0, 365);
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
  const totals = calculateInvoiceTotals({
    items: rawItems,
    discountType: body.discountType === "amount" ? "amount" : "percent",
    discountValue: Number(body.discountValue) || 0,
    adjustment: Number(body.adjustment) || 0,
    placeOfSupply,
    firmState,
  });
  const items = totals.items.filter((item) => item.name);
  if (items.length === 0) throw new InvoiceInputError("Add at least one item.");
  if (items.length !== totals.items.length) {
    throw new InvoiceInputError("Every item needs a name.");
  }
  if (totals.total < 0) throw new InvoiceInputError("Invoice total cannot be negative.");

  const invoiceDate = parseDate(body.invoiceDate, "Invoice date");
  const dueDate = parseDate(body.dueDate, "Due date");
  if (dueDate < invoiceDate) throw new InvoiceInputError("Due date cannot be before the invoice date.");

  return {
    invoiceDate,
    dueDate,
    paymentTerms: optionalString(body.paymentTerms),
    reference: optionalString(body.reference),
    clientId:
      typeof body.clientId === "string" && /^[0-9a-f]{24}$/i.test(body.clientId)
        ? body.clientId
        : null,
    customerName,
    customerEmail: optionalString(body.customerEmail),
    customerPhone: optionalString(body.customerPhone),
    billingAddress: optionalString(body.billingAddress),
    customerGstin: optionalString(body.customerGstin)?.toUpperCase() ?? null,
    placeOfSupply,
    items,
    discountType: body.discountType === "amount" ? "amount" : "percent",
    discountValue: Math.max(0, Number(body.discountValue) || 0),
    adjustment: round2(Number(body.adjustment) || 0),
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
