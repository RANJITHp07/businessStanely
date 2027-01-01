"use client";

import {
  amountInWords,
  calculateInvoiceTotals,
  formatAmount,
  EXPORT_DECLARATIONS,
  EXPORT_PLACE,
  formatDate,
  formatINR,
  formatMoney,
  labelOf,
  type LabelKey,
  type InvoiceItem,
  type InvoiceSettings,
} from "@/lib/invoice";

/** What the template needs from an invoice; the form passes unsaved values. */
export interface InvoiceDocumentData {
  invoiceNumber: string;
  invoiceDate: string;
  dueDate?: string | null;
  docType?: string | null;
  validUntil?: string | null;
  paymentTerms?: string | null;
  reference?: string | null;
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
  items: Omit<InvoiceItem, "amount">[];
  discountType: string;
  discountValue: number;
  adjustment: number;
  discountLabel?: string | null;
  adjustmentLabel?: string | null;
  amountPaid?: number;
  notes?: string | null;
  terms?: string | null;
  statusLabel?: string;
}

interface Props {
  settings: InvoiceSettings;
  invoice: InvoiceDocumentData;
}

/**
 * The printable invoice. Rendered at A4 width; the view page prints only this
 * element (see `.invoice-print-area` in globals.css), so "Download PDF" is the
 * browser's Save as PDF.
 */
export function InvoiceDocument({ settings: baseSettings, invoice }: Props) {
  const quote = invoice.docType === "quote";
  // A quote prints under the template's quote title ("QUOTATION", "PROPOSAL"...),
  // and the date heading follows it: "Quotation Date".
  const settings = quote ? { ...baseSettings, documentTitle: baseSettings.quoteTitle || "QUOTATION" } : baseSettings;
  const totals = calculateInvoiceTotals({
    items: invoice.items,
    discountType: invoice.discountType,
    discountValue: invoice.discountValue,
    adjustment: invoice.adjustment,
    placeOfSupply: invoice.placeOfSupply,
    firmState: settings.state,
    zeroRated: !!settings.noGst || invoice.exportType === "lut",
  });
  const isExport = invoice.placeOfSupply === EXPORT_PLACE;
  const currency = invoice.currency || "INR";
  const money = (value: number) => formatMoney(value, currency);
  const plain = (value: number) => formatAmount(value, currency);
  const shows = (key: string) => !settings.hiddenColumns?.includes(key);
  // Same state splits the rate in half as CGST + SGST; otherwise it is all IGST.
  const single = settings.taxDisplay === "single";
  const noGst = !!settings.noGst;
  const taxKeys: LabelKey[] = noGst ? [] : totals.isInterState ? ["igst"] : single ? ["gst"] : ["cgst", "sgst"];
  const taxColumns = noGst || settings.taxDisplay === "hidden" ? [] : taxKeys;
  const discountRatio = totals.subTotal > 0 ? totals.discountAmount / totals.subTotal : 0;
  const declaration = isExport
    ? EXPORT_DECLARATIONS[invoice.exportType === "igst" ? "igst" : "lut"]
    : null;
  const amountPaid = invoice.amountPaid ?? 0;
  const balanceDue = Math.max(0, totals.total - amountPaid);
  const accent = settings.accentColor || "#1d4ed8";
  const style = settings.templateStyle;
  const showSac = settings.showSacColumn;
  const columns = settings.customColumns ?? [];
  const label = (key: LabelKey) => labelOf(settings, key);

  const firmAddress = [
    ...[settings.addressLine1, settings.addressLine2].join("\n").split("\n").map((l) => l.trim()),
    settings.city,
    [[settings.state, settings.country].filter(Boolean).join(", "), settings.pincode].filter(Boolean).join(" - "),
  ].filter(Boolean);

  const headerBand = style === "modern";
  const tableHeadStyle =
    style === "minimal"
      ? { borderBottom: `2px solid ${accent}`, color: accent }
      : { backgroundColor: accent, color: "#fff" };

  const hasBank =
    settings.showBankDetails &&
    (settings.bankName || settings.bankAccountNumber || settings.upiId || settings.iban || settings.swiftCode);

  return (
    <div
      className="invoice-document bg-white text-[12px] leading-relaxed text-gray-800 mx-auto"
      style={{ width: "210mm", minHeight: "297mm", padding: "10mm" }}
    >
      {/* Quotes and invoices print inside a ruled box; see .invoice-framed in globals.css. */}
      <div className="invoice-framed">
      {/* Header */}
      <div
        className="flex justify-between gap-6"
        style={
          headerBand
            ? { backgroundColor: accent, color: "#fff", padding: "5mm 3mm" }
            : { padding: "3mm", borderBottom: "1px solid #6b7280" }
        }
      >
        <div className="flex gap-4 min-w-0">
          {settings.showLogo && settings.logo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={settings.logo}
              alt="Logo"
              className="h-16 w-auto max-w-[45mm] object-contain"
              style={headerBand ? { backgroundColor: "#fff", padding: 4, borderRadius: 4 } : undefined}
            />
          )}
          <div className="min-w-0">
            <p className="text-[18px] font-bold" style={headerBand ? undefined : { color: accent }}>
              {settings.businessName || "Your Business Name"}
            </p>
            {firmAddress.map((line) => (
              <p key={line}>{line}</p>
            ))}
            {settings.gstin && <p>GSTIN: {settings.gstin}</p>}
            {settings.pan && <p>PAN: {settings.pan}</p>}
            {(settings.phone || settings.email) && (
              <p>{[settings.phone, settings.email].filter(Boolean).join(" | ")}</p>
            )}
            {settings.website && <p>{settings.website}</p>}
          </div>
        </div>
        <div className="text-right shrink-0">
          <p
            className="text-[22px] font-bold tracking-wide"
            style={headerBand ? undefined : { color: accent }}
          >
            {settings.documentTitle || (quote ? "QUOTATION" : "TAX INVOICE")}
          </p>
          <p className="font-semibold"># {invoice.invoiceNumber || "-"}</p>
          {invoice.statusLabel && (
            <p className="mt-1 text-[11px] uppercase tracking-wider opacity-80">{invoice.statusLabel}</p>
          )}
          <p className="mt-3 text-[11px] uppercase opacity-80">{quote ? label("total") : label("balanceDue")}</p>
          <p className="text-[16px] font-bold">{money(quote ? totals.total : balanceDue)}</p>
        </div>
      </div>

      <div>
        {/* Bill to + invoice meta */}
        <div className="invoice-section flex justify-between gap-6">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase text-gray-500">{label("billTo")}</p>
            <p className="text-[14px] font-semibold">{invoice.customerName || "Customer name"}</p>
            {invoice.billingAddress && <p className="whitespace-pre-line">{invoice.billingAddress}</p>}
            {invoice.customerCountry && <p>{invoice.customerCountry}</p>}
            {invoice.customerGstin && <p>GSTIN: {invoice.customerGstin}</p>}
            {invoice.customerPhone && <p>{invoice.customerPhone}</p>}
            {invoice.customerEmail && <p>{invoice.customerEmail}</p>}
          </div>
          {invoice.shippingAddress && (
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase text-gray-500">{label("shipTo")}</p>
              <p className="whitespace-pre-line">{invoice.shippingAddress}</p>
            </div>
          )}
          <table className="text-[12px] shrink-0">
            <tbody>
              <MetaRow label={label("invoiceDate")} value={formatDate(invoice.invoiceDate)} />
              {quote ? (
                invoice.validUntil && <MetaRow label="Valid Until" value={formatDate(invoice.validUntil)} />
              ) : (
                <MetaRow label={label("dueDate")} value={formatDate(invoice.dueDate)} />
              )}
              {invoice.reference && <MetaRow label={label("reference")} value={invoice.reference} />}
              <MetaRow label={label("placeOfSupply")} value={invoice.placeOfSupply || "-"} />
              <MetaRow label="Currency" value={currency} />
              {currency !== "INR" && !!invoice.exchangeRate && (
                <MetaRow label="Exchange Rate" value={`1 ${currency} = ${formatINR(invoice.exchangeRate)}`} />
              )}
              {isExport && !noGst && invoice.exportType !== "igst" && settings.lutNumber && (
                <MetaRow label="LUT No." value={settings.lutNumber} />
              )}
            </tbody>
          </table>
        </div>

        {declaration && <p className="invoice-section mt-4 text-[11px] font-semibold uppercase">{declaration}</p>}

        {/* Items */}
        <table className="invoice-items w-full border-collapse">
          <thead>
            <tr style={tableHeadStyle}>
              {shows("itemNumber") && <th className="text-left px-2 py-2 w-8">{label("itemNumber")}</th>}
              <th className="text-left px-2 py-2">{label("item")}</th>
              {showSac && <th className="text-left px-2 py-2 w-20">{label("sac")}</th>}
              {columns.map((column) => (
                <th key={column.id} className="text-left px-2 py-2">{column.label}</th>
              ))}
              {shows("quantity") && <th className="text-right px-2 py-2 w-14">{label("quantity")}</th>}
              {shows("rate") && <th className="text-right px-2 py-2 w-24">{label("rate")} ({currency})</th>}
              {taxColumns.map((key) => (
                <th key={key} className="text-right px-2 py-2 w-16">{label(key)}</th>
              ))}
              {shows("amount") && <th className="text-right px-2 py-2 w-28">{label("amount")} ({currency})</th>}
            </tr>
          </thead>
          <tbody>
            {totals.items.length === 0 && (
              <tr>
                <td colSpan={20} className="px-2 py-6 text-center text-gray-400">
                  No items yet
                </td>
              </tr>
            )}
            {totals.items.map((item, index) => (
              <tr key={index} className="border-b border-gray-200 align-top">
                {shows("itemNumber") && <td className="px-2 py-2">{index + 1}</td>}
                <td className="px-2 py-2">
                  <p className="font-medium">{item.name || "-"}</p>
                  {item.description && (
                    <p className="text-[11px] text-gray-500 whitespace-pre-line">{item.description}</p>
                  )}
                </td>
                {showSac && <td className="px-2 py-2">{item.sac || ""}</td>}
                {columns.map((column) => (
                  <td key={column.id} className="px-2 py-2 break-words">{item.extra?.[column.id] ?? ""}</td>
                ))}
                {shows("quantity") && <td className="px-2 py-2 text-right">{item.quantity}</td>}
                {shows("rate") && <td className="px-2 py-2 text-right">{plain(item.rate)}</td>}
                {taxColumns.map((key) => (
                  <td key={key} className="px-2 py-2 text-right">
                    <p>{plain((item.amount * (1 - discountRatio) * item.taxRate) / 100 / taxColumns.length)}</p>
                    <p className="text-[10px] text-gray-500">{item.taxRate / taxColumns.length}%</p>
                  </td>
                ))}
                {shows("amount") && <td className="px-2 py-2 text-right">{plain(item.amount)}</td>}
              </tr>
            ))}
          </tbody>
        </table>

        {/* Totals */}
        <div data-keep className="invoice-split">
          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-semibold uppercase text-gray-500">{label("totalInWords")}</p>
            <p className="italic font-medium">{amountInWords(totals.total, currency)}</p>

            {currency !== "INR" && !!invoice.exchangeRate && (
              <p className="text-[11px] text-gray-500">
                INR equivalent: {formatINR(totals.total * invoice.exchangeRate)}
                {totals.igst > 0 && ` (IGST ${formatINR(totals.igst * invoice.exchangeRate)})`}
              </p>
            )}

            {!noGst && totals.taxBreakup.some((row) => row.tax > 0) && (
              <table className="mt-4 text-[11px] border border-gray-200 w-full max-w-[95mm]">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="text-left px-2 py-1">Tax Rate</th>
                    <th className="text-right px-2 py-1">Taxable</th>
                    {taxKeys.map((key) => (
                      <th key={key} className="text-right px-2 py-1">{label(key)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {totals.taxBreakup.map((row) => (
                    <tr key={row.rate} className="border-t border-gray-200">
                      <td className="px-2 py-1">{row.rate}%</td>
                      <td className="px-2 py-1 text-right">{plain(row.taxable)}</td>
                      {taxKeys.map((key) => (
                        <td key={key} className="px-2 py-1 text-right">{plain(row.tax / taxKeys.length)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="w-[75mm] shrink-0">
            <table className="w-full text-[12px]">
              <tbody>
                <TotalRow label={label("subTotal")} value={plain(totals.subTotal)} />
                {totals.discountAmount > 0 && (
                  <TotalRow
                    label={`${invoice.discountLabel || label("discount")}${invoice.discountType === "percent" ? ` (${invoice.discountValue}%)` : ""}`}
                    value={`(-) ${plain(totals.discountAmount)}`}
                  />
                )}
                {taxKeys.map((key) => {
                  const value =
                    key === "gst" ? totals.taxTotal : key === "igst" ? totals.igst : key === "cgst" ? totals.cgst : totals.sgst;
                  return value > 0 && <TotalRow key={key} label={label(key)} value={plain(value)} />;
                })}
                {invoice.adjustment !== 0 && (
                  <TotalRow label={invoice.adjustmentLabel || label("adjustment")} value={plain(invoice.adjustment)} />
                )}
                <tr style={{ borderTop: `2px solid ${accent}` }}>
                  <td className="py-2 font-bold">{label("total")}</td>
                  <td className="py-2 text-right font-bold">{money(totals.total)}</td>
                </tr>
                {!quote && amountPaid > 0 && (
                  <TotalRow label={label("paymentMade")} value={`(-) ${plain(amountPaid)}`} />
                )}
                {!quote && (
                  <tr style={style === "minimal" ? undefined : { backgroundColor: `${accent}14` }}>
                    <td className="py-2 px-1 font-bold">{label("balanceDue")}</td>
                    <td className="py-2 px-1 text-right font-bold">{money(balanceDue)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Notes on the left, signature on the right, under the totals column */}
        {(invoice.notes || settings.showSignature) && (
          <div data-keep className="invoice-split">
            <div className="flex-1 min-w-0">
              {invoice.notes && (
                <>
                  <p className="text-[11px] font-semibold uppercase text-gray-500">{label("notes")}</p>
                  <p className="whitespace-pre-line">{invoice.notes}</p>
                </>
              )}
            </div>
            {settings.showSignature && (
              <div className="w-[75mm] shrink-0 self-start text-center">
                {settings.signature ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={settings.signature} alt="Signature" className="h-16 mx-auto object-contain" />
                ) : (
                  <div className="h-16" />
                )}
                <p className="border-t border-gray-400 pt-1 text-[11px]">
                  {settings.signatoryLabel || "Authorized Signatory"}
                </p>
                {settings.businessName && <p className="text-[11px] font-medium">For {settings.businessName}</p>}
              </div>
            )}
          </div>
        )}

        {/* Bank details */}
        {hasBank && (
          <div data-keep className="invoice-section mt-4">
            <div>
              <p className="text-[11px] font-semibold uppercase text-gray-500">{label("paymentDetails")}</p>
              {settings.bankAccountName && <p>Name: {settings.bankAccountName}</p>}
              {settings.bankAccountType && <p>Account Type: {settings.bankAccountType}</p>}
              {settings.bankName && <p>Bank: {settings.bankName}</p>}
              {settings.bankAccountNumber && <p>A/c No: {settings.bankAccountNumber}</p>}
              {settings.bankIfsc && <p>IFSC: {settings.bankIfsc}</p>}
              {settings.bankBranch && <p>Branch: {settings.bankBranch}</p>}
              {settings.swiftCode && <p>SWIFT: {settings.swiftCode}</p>}
              {settings.iban && <p>IBAN: {settings.iban}</p>}
              {settings.bankAddress && <p>Bank Address: {settings.bankAddress}</p>}
              {!isExport && settings.upiId && <p>UPI: {settings.upiId}</p>}
            </div>
          </div>
        )}

        {invoice.terms && (
          <div className="invoice-section mt-4">
            <p className="text-[11px] font-semibold uppercase text-gray-500">{label("terms")}</p>
            <p className="whitespace-pre-line text-[11px]">{invoice.terms}</p>
          </div>
        )}

        {settings.footerText && (
          <p className="invoice-section mt-6 pt-3 border-t border-gray-200 text-center text-[10px] text-gray-500">
            {settings.footerText}
          </p>
        )}
      </div>
      </div>
    </div>
  );
}

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <tr>
      <td className="pr-4 py-0.5 text-gray-500 text-right">{label}:</td>
      <td className="py-0.5 font-medium text-right">{value}</td>
    </tr>
  );
}

function TotalRow({ label, value }: { label: string; value: string }) {
  return (
    <tr>
      <td className="py-1 text-gray-600">{label}</td>
      <td className="py-1 text-right">{value}</td>
    </tr>
  );
}
