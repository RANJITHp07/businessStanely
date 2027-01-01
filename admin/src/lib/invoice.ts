// Invoice maths, formatting and shared types. Pure functions only: the
// invoice form uses them for the live preview and the API uses the same code
// to recompute totals, so what the admin sees is what gets saved.

export const INDIAN_STATES = [
  "Andaman and Nicobar Islands",
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chandigarh",
  "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu and Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Ladakh",
  "Lakshadweep",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Puducherry",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
  "Other Territory",
] as const;

/** Place of supply for foreign customers. */
export const EXPORT_PLACE = "Outside India";

export const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AED", "SGD", "AUD", "CAD", "SAR", "CHF"] as const;

export const EXPORT_TYPES = [
  { value: "lut", label: "Under LUT (no tax)" },
  { value: "igst", label: "With IGST payment" },
] as const;

/** Wording GST rules require on an export invoice. */
export const EXPORT_DECLARATIONS = {
  lut: "Supply meant for export under Letter of Undertaking without payment of integrated tax.",
  igst: "Supply meant for export on payment of integrated tax.",
} as const;

/** Headings a template can rename, grouped as the editor shows them. */
export const LABELS = {
  itemNumber: "#",
  item: "Item & Description",
  sac: "HSN/SAC",
  quantity: "Qty",
  rate: "Rate",
  gst: "GST",
  cgst: "CGST",
  sgst: "SGST",
  igst: "IGST",
  amount: "Amount",
  billTo: "Bill To",
  shipTo: "Ship To",
  invoiceDate: "Invoice Date",
  paymentTerms: "Terms",
  dueDate: "Due Date",
  reference: "Reference#",
  placeOfSupply: "Place of Supply",
  subTotal: "Sub Total",
  discount: "Discount",
  adjustment: "Adjustment",
  total: "Total",
  paymentMade: "Payment Made",
  balanceDue: "Balance Due",
  totalInWords: "Total in Words",
  notes: "Notes",
  paymentDetails: "Payment Details",
  terms: "Terms & Conditions",
} as const;

export type LabelKey = keyof typeof LABELS;

export interface CustomColumn {
  id: string;
  label: string;
}

/** How GST is shown within the same state; other states are always IGST. */
export const TAX_DISPLAYS = [
  { value: "split", label: "Separate CGST and SGST columns" },
  { value: "single", label: "Single GST column" },
  { value: "hidden", label: "No tax column in item table (totals only)" },
] as const;

export const MAX_CUSTOM_COLUMNS = 4;

/** Standard item columns a template can remove. The item name always shows. */
export const REMOVABLE_COLUMNS = [
  { key: "itemNumber", label: "Row number (#)" },
  { key: "sac", label: "HSN/SAC" },
  { key: "quantity", label: "Qty" },
  { key: "rate", label: "Rate" },
  { key: "amount", label: "Amount" },
] as const;

/** "TAX INVOICE" -> "Invoice", "QUOTE" -> "Quote": the document title as a noun. */
const documentNoun = (title?: string | null) => {
  const words = (title ?? "").trim().replace(/^tax\s+/i, "").toLowerCase().split(/\s+/).filter(Boolean);
  return words.map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
};

export const labelOf = (settings: Pick<InvoiceSettings, "labels"> & { documentTitle?: string | null }, key: LabelKey) => {
  const custom = settings.labels?.[key];
  if (custom) return custom;
  // The date heading follows the document title: Quote -> "Quote Date".
  if (key === "invoiceDate") {
    const noun = documentNoun(settings.documentTitle);
    if (noun) return `${noun} Date`;
  }
  return LABELS[key];
};

export const TAX_RATES = [0, 5, 12, 18, 28] as const;

export const PAYMENT_MODES = [
  "Bank Transfer",
  "UPI",
  "Cash",
  "Cheque",
  "Card",
  "Other",
] as const;

export const TEMPLATE_STYLES = [
  { value: "classic", label: "Classic" },
  { value: "modern", label: "Modern" },
  { value: "minimal", label: "Minimal" },
] as const;

export type InvoiceStatus =
  | "Draft"
  | "Unpaid"
  | "Sent"
  | "Partially Paid"
  | "Paid"
  | "Overdue"
  | "Void";

export interface InvoiceItemInput {
  name: string;
  description?: string | null;
  sac?: string | null;
  quantity: number;
  rate: number;
  taxRate: number;
  extra?: Record<string, string> | null;
}

export interface InvoiceItem extends InvoiceItemInput {
  amount: number;
}

export interface InvoicePayment {
  amount: number;
  date: string;
  mode: string;
  reference?: string | null;
  notes?: string | null;
}

export interface InvoiceSettings {
  businessName: string;
  logo?: string | null;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
  gstin: string;
  pan: string;
  email: string;
  phone: string;
  website: string;
  numberPrefix: string;
  nextNumber: number;
  numberPadding: number;
  quotePrefix?: string | null;
  quoteNextNumber?: number | null;
  quoteTitle?: string | null;
  defaultTaxRate: number;
  defaultSac?: string | null;
  noGst?: boolean | null;
  paymentTermsDays: number;
  defaultNotes: string;
  defaultQuoteNotes?: string | null;
  defaultTerms: string;
  bankName: string;
  bankAccountName: string;
  bankAccountType: string;
  bankAccountNumber: string;
  bankIfsc: string;
  bankBranch: string;
  upiId: string;
  lutNumber: string;
  swiftCode: string;
  iban: string;
  bankAddress: string;
  labels?: Partial<Record<LabelKey, string>> | null;
  customColumns?: CustomColumn[] | null;
  hiddenColumns?: string[] | null;
  taxDisplay?: string | null;
  templateStyle: string;
  accentColor: string;
  savedColors?: string[] | null;
  documentTitle: string;
  showLogo: boolean;
  showSacColumn: boolean;
  showBankDetails: boolean;
  showSignature: boolean;
  signature?: string | null;
  signatoryLabel: string;
  footerText: string;
}

/** One company: everything an invoice is rendered and numbered with. */
export interface InvoiceTemplate extends InvoiceSettings {
  id: string;
  name: string;
  isDefault: boolean;
  deletedAt?: string | null;
}

export interface Invoice {
  isFavourite?: boolean | null;
  id: string;
  templateId?: string | null;
  snapshot?: InvoiceSettings | null;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate?: string | null;
  docType?: string | null;
  validUntil?: string | null;
  quoteNumber?: string | null;
  convertedAt?: string | null;
  paymentTerms?: string | null;
  reference?: string | null;
  status: string;
  clientId?: string | null;
  customerName: string;
  customerEmail?: string | null;
  customerPhone?: string | null;
  billingAddress?: string | null;
  shippingAddress?: string | null;
  customerGstin?: string | null;
  placeOfSupply: string;
  currency?: string | null;
  exchangeRate?: number | null;
  exportType?: string | null;
  customerCountry?: string | null;
  items: InvoiceItem[];
  discountType: string;
  discountValue: number;
  adjustment: number;
  discountLabel?: string | null;
  adjustmentLabel?: string | null;
  subTotal: number;
  discountAmount: number;
  taxableAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
  amountPaid: number;
  balanceDue: number;
  payments: InvoicePayment[];
  notes?: string | null;
  terms?: string | null;
  sentAt?: string | null;
  voidAt?: string | null;
  createdAt?: string;
}

export const round2 = (value: number) =>
  Math.round((value + Number.EPSILON) * 100) / 100;

const num = (value: unknown, fallback = 0) => {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
};

export interface InvoiceTotals {
  items: InvoiceItem[];
  subTotal: number;
  discountAmount: number;
  taxableAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  taxTotal: number;
  /** Tax per rate, for the tax summary on the invoice. */
  taxBreakup: { rate: number; taxable: number; tax: number }[];
  isInterState: boolean;
  total: number;
}

/**
 * Discount applies before tax and is spread over the lines in proportion to
 * their amount, so each line is taxed at its own rate on its discounted value.
 * Same state as the firm => CGST + SGST (half each); otherwise IGST.
 */
export function calculateInvoiceTotals(input: {
  items: InvoiceItemInput[];
  discountType?: string;
  discountValue?: number;
  adjustment?: number;
  placeOfSupply?: string;
  firmState?: string;
  /** Export under LUT: every line is taxed at 0%. */
  zeroRated?: boolean;
}): InvoiceTotals {
  const items: InvoiceItem[] = input.items.map((item) => {
    const quantity = Math.max(0, num(item.quantity));
    const rate = Math.max(0, num(item.rate));
    return {
      name: String(item.name ?? "").trim(),
      description: item.description?.toString().trim() || null,
      sac: item.sac?.toString().trim() || null,
      quantity,
      rate,
      taxRate: input.zeroRated ? 0 : Math.max(0, num(item.taxRate)),
      amount: round2(quantity * rate),
      extra: item.extra ?? null,
    };
  });

  const subTotal = round2(items.reduce((sum, item) => sum + item.amount, 0));
  const discountValue = Math.max(0, num(input.discountValue));
  const rawDiscount =
    input.discountType === "amount"
      ? discountValue
      : (subTotal * Math.min(discountValue, 100)) / 100;
  const discountAmount = round2(Math.min(rawDiscount, subTotal));
  const discountRatio = subTotal > 0 ? discountAmount / subTotal : 0;

  const breakup = new Map<number, { taxable: number; tax: number }>();
  for (const item of items) {
    const taxable = item.amount * (1 - discountRatio);
    const entry = breakup.get(item.taxRate) ?? { taxable: 0, tax: 0 };
    entry.taxable += taxable;
    entry.tax += (taxable * item.taxRate) / 100;
    breakup.set(item.taxRate, entry);
  }
  const taxBreakup = [...breakup.entries()]
    .map(([rate, v]) => ({ rate, taxable: round2(v.taxable), tax: round2(v.tax) }))
    .sort((a, b) => a.rate - b.rate);

  const taxTotal = round2(taxBreakup.reduce((sum, row) => sum + row.tax, 0));
  const isInterState =
    input.placeOfSupply === EXPORT_PLACE ||
    (!!input.placeOfSupply &&
      !!input.firmState &&
      input.placeOfSupply.trim().toLowerCase() !== input.firmState.trim().toLowerCase());

  const cgst = isInterState ? 0 : round2(taxTotal / 2);
  const sgst = isInterState ? 0 : round2(taxTotal - cgst);
  const igst = isInterState ? taxTotal : 0;
  const taxableAmount = round2(subTotal - discountAmount);
  const adjustment = round2(num(input.adjustment));

  return {
    items,
    subTotal,
    discountAmount,
    taxableAmount,
    cgst,
    sgst,
    igst,
    taxTotal,
    taxBreakup,
    isInterState,
    total: round2(taxableAmount + taxTotal + adjustment),
  };
}

/** What the invoice list and badges show: Draft/Void/Paid as stored, else
 * Overdue once the due date has passed, else Partially Paid or Sent. */
export function getDisplayStatus(
  invoice: Pick<Invoice, "status" | "dueDate" | "amountPaid" | "balanceDue"> & { docType?: string | null },
  now: Date = new Date(),
): InvoiceStatus {
  if (invoice.status === "Draft" || invoice.status === "Void") return invoice.status;
  // Quotes carry no payments or due date; they are only Draft, Sent or Void.
  if (invoice.docType === "quote") return "Sent";
  if (invoice.balanceDue <= 0) return "Paid";
  if (!invoice.dueDate) return invoice.status === "Unpaid" ? "Unpaid" : "Sent";
  const due = new Date(invoice.dueDate);
  due.setHours(23, 59, 59, 999);
  if (due < now) return "Overdue";
  if (invoice.amountPaid > 0) return "Partially Paid";
  return invoice.status === "Unpaid" ? "Unpaid" : "Sent";
}

export const STATUS_STYLES: Record<InvoiceStatus, string> = {
  Draft: "bg-gray-100 text-gray-700 border-gray-200",
  Unpaid: "bg-orange-100 text-orange-700 border-orange-200",
  Sent: "bg-blue-100 text-blue-700 border-blue-200",
  "Partially Paid": "bg-amber-100 text-amber-800 border-amber-200",
  Paid: "bg-green-100 text-green-700 border-green-200",
  Overdue: "bg-red-100 text-red-700 border-red-200",
  Void: "bg-zinc-200 text-zinc-600 border-zinc-300 line-through",
};

export const PAYMENT_TERM_OPTIONS = [
  { label: "Due on Receipt", days: 0 },
  { label: "Net 7", days: 7 },
  { label: "Net 15", days: 15 },
  { label: "Net 30", days: 30 },
  { label: "Net 45", days: 45 },
  { label: "Net 60", days: 60 },
];

/** A template may use any number of days, so not every label is a preset. */
export const termLabelForDays = (days: number) =>
  PAYMENT_TERM_OPTIONS.find((t) => t.days === days)?.label ?? `Net ${days}`;

export const daysForTermLabel = (label: string) =>
  PAYMENT_TERM_OPTIONS.find((t) => t.label === label)?.days ??
  (/^Net \d+$/.test(label) ? Number(label.slice(4)) : undefined);

export function formatInvoiceNumber(prefix: string, value: number, padding: number) {
  return `${prefix}${String(value).padStart(Math.max(0, padding), "0")}`;
}

export function formatMoney(value: number, currency?: string | null) {
  const code = currency || "INR";
  return new Intl.NumberFormat(code === "INR" ? "en-IN" : "en-US", {
    style: "currency",
    currency: code,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num(value));
}

export const formatINR = (value: number) => formatMoney(value, "INR");

/** Plain number for table cells; lakh grouping only for rupees. */
export function formatAmount(value: number, currency?: string | null) {
  return new Intl.NumberFormat(!currency || currency === "INR" ? "en-IN" : "en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num(value));
}

export function formatDate(value?: string | Date | null) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/** yyyy-mm-dd in local time, for <input type="date">. */
export function toDateInput(value?: string | Date | null) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return "";
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

export function addDays(dateInput: string, days: number) {
  const date = new Date(`${dateInput}T00:00:00`);
  date.setDate(date.getDate() + days);
  return toDateInput(date);
}

const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
  "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
  "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function belowThousand(n: number): string {
  const hundred = Math.floor(n / 100);
  const rest = n % 100;
  const parts: string[] = [];
  if (hundred) parts.push(`${ONES[hundred]} Hundred`);
  if (rest) {
    parts.push(rest < 20 ? ONES[rest] : `${TENS[Math.floor(rest / 10)]}${rest % 10 ? ` ${ONES[rest % 10]}` : ""}`);
  }
  return parts.join(" ");
}

function integerToIndianWords(n: number): string {
  if (n === 0) return "Zero";
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;
  const parts: string[] = [];
  if (crore) parts.push(`${integerToIndianWords(crore)} Crore`);
  if (lakh) parts.push(`${belowThousand(lakh)} Lakh`);
  if (thousand) parts.push(`${belowThousand(thousand)} Thousand`);
  if (rest) parts.push(belowThousand(rest));
  return parts.join(" ");
}

function integerToWords(n: number): string {
  if (n === 0) return "Zero";
  const parts: string[] = [];
  for (const [size, name] of [[1e9, "Billion"], [1e6, "Million"], [1e3, "Thousand"]] as const) {
    if (n >= size) {
      parts.push(`${integerToWords(Math.floor(n / size))} ${name}`);
      n %= size;
    }
  }
  if (n) parts.push(belowThousand(n));
  return parts.join(" ");
}

/**
 * e.g. 1180.5 -> "Indian Rupee One Thousand One Hundred Eighty and Fifty Paise Only".
 * Other currencies use their code and million grouping: "USD ... and 50/100 Only".
 */
export function amountInWords(value: number, currency?: string | null) {
  const amount = Math.abs(round2(num(value)));
  const whole = Math.floor(amount);
  const fraction = Math.round((amount - whole) * 100);
  if (currency && currency !== "INR") {
    return `${currency} ${integerToWords(whole)}${fraction ? ` and ${fraction}/100` : ""} Only`;
  }
  const words = `Indian Rupee ${integerToIndianWords(whole)}`;
  return `${fraction ? `${words} and ${belowThousand(fraction)} Paise` : words} Only`;
}

export const DEFAULT_INVOICE_SETTINGS: InvoiceSettings = {
  businessName: "",
  logo: null,
  addressLine1: "",
  addressLine2: "",
  city: "",
  state: "",
  pincode: "",
  country: "India",
  gstin: "",
  pan: "",
  email: "",
  phone: "",
  website: "",
  numberPrefix: "INV-",
  nextNumber: 1,
  numberPadding: 6,
  quotePrefix: "QT-",
  quoteNextNumber: 1,
  quoteTitle: "QUOTATION",
  defaultTaxRate: 18,
  defaultSac: "",
  paymentTermsDays: 15,
  defaultNotes: "Thank you for your business.",
  defaultQuoteNotes: "",
  defaultTerms: "",
  bankName: "",
  bankAccountName: "",
  bankAccountType: "",
  bankAccountNumber: "",
  bankIfsc: "",
  bankBranch: "",
  upiId: "",
  lutNumber: "",
  swiftCode: "",
  iban: "",
  bankAddress: "",
  labels: {},
  customColumns: [],
  hiddenColumns: [],
  taxDisplay: "split",
  templateStyle: "classic",
  accentColor: "#1d4ed8",
  savedColors: [],
  documentTitle: "TAX INVOICE",
  showLogo: true,
  showSacColumn: true,
  showBankDetails: true,
  showSignature: true,
  signature: null,
  signatoryLabel: "Authorized Signatory",
  footerText: "This is a computer generated invoice.",
};

/** Just the settings fields of a template or stored row. */
export function pickSettings(source: object): InvoiceSettings {
  const values = source as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(DEFAULT_INVOICE_SETTINGS).map(([key, fallback]) => [key, values[key] ?? fallback]),
  ) as unknown as InvoiceSettings;
}

export const isQuote = (doc?: { docType?: string | null } | null) => doc?.docType === "quote";

/** Number a template would give its next quote. */
export const nextQuoteNumberOf = (
  t: Pick<InvoiceSettings, "quotePrefix" | "quoteNextNumber" | "numberPadding">,
) => formatInvoiceNumber(t.quotePrefix || "QT-", t.quoteNextNumber ?? 1, t.numberPadding);
