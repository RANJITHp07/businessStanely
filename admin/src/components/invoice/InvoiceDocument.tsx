"use client";

import {
  amountInWords,
  calculateInvoiceTotals,
  formatAmount,
  formatDate,
  formatINR,
  type InvoiceItem,
  type InvoiceSettings,
} from "@/lib/invoice";

/** What the template needs from an invoice; the form passes unsaved values. */
export interface InvoiceDocumentData {
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  paymentTerms?: string | null;
  reference?: string | null;
  customerName: string;
  customerEmail?: string | null;
  customerPhone?: string | null;
  billingAddress?: string | null;
  customerGstin?: string | null;
  placeOfSupply: string;
  items: Omit<InvoiceItem, "amount">[];
  discountType: string;
  discountValue: number;
  adjustment: number;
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
export function InvoiceDocument({ settings, invoice }: Props) {
  const totals = calculateInvoiceTotals({
    items: invoice.items,
    discountType: invoice.discountType,
    discountValue: invoice.discountValue,
    adjustment: invoice.adjustment,
    placeOfSupply: invoice.placeOfSupply,
    firmState: settings.state,
  });
  const amountPaid = invoice.amountPaid ?? 0;
  const balanceDue = Math.max(0, totals.total - amountPaid);
  const accent = settings.accentColor || "#1d4ed8";
  const style = settings.templateStyle;
  const showSac = settings.showSacColumn;

  const firmAddress = [
    settings.addressLine1,
    settings.addressLine2,
    [settings.city, settings.pincode].filter(Boolean).join(" - "),
    [settings.state, settings.country].filter(Boolean).join(", "),
  ].filter(Boolean);

  const headerBand = style === "modern";
  const tableHeadStyle =
    style === "minimal"
      ? { borderBottom: `2px solid ${accent}`, color: accent }
      : { backgroundColor: accent, color: "#fff" };

  const hasBank =
    settings.showBankDetails &&
    (settings.bankName || settings.bankAccountNumber || settings.upiId);

  return (
    <div
      className="invoice-document bg-white text-[12px] leading-relaxed text-gray-800 mx-auto"
      style={{ width: "210mm", minHeight: "297mm", padding: headerBand ? 0 : "12mm 14mm" }}
    >
      {/* Header */}
      <div
        className="flex justify-between gap-6"
        style={
          headerBand
            ? { backgroundColor: accent, color: "#fff", padding: "10mm 14mm 7mm" }
            : { borderBottom: style === "classic" ? `3px solid ${accent}` : "1px solid #e5e7eb", paddingBottom: "6mm" }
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
            {settings.documentTitle || "TAX INVOICE"}
          </p>
          <p className="font-semibold"># {invoice.invoiceNumber || "-"}</p>
          {invoice.statusLabel && (
            <p className="mt-1 text-[11px] uppercase tracking-wider opacity-80">{invoice.statusLabel}</p>
          )}
          <p className="mt-3 text-[11px] uppercase opacity-80">Balance Due</p>
          <p className="text-[16px] font-bold">{formatINR(balanceDue)}</p>
        </div>
      </div>

      <div style={headerBand ? { padding: "7mm 14mm 12mm" } : { paddingTop: "5mm" }}>
        {/* Bill to + invoice meta */}
        <div className="flex justify-between gap-6">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase text-gray-500">Bill To</p>
            <p className="text-[14px] font-semibold">{invoice.customerName || "Customer name"}</p>
            {invoice.billingAddress && <p className="whitespace-pre-line">{invoice.billingAddress}</p>}
            {invoice.customerGstin && <p>GSTIN: {invoice.customerGstin}</p>}
            {invoice.customerPhone && <p>{invoice.customerPhone}</p>}
            {invoice.customerEmail && <p>{invoice.customerEmail}</p>}
          </div>
          <table className="text-[12px] shrink-0">
            <tbody>
              <MetaRow label="Invoice Date" value={formatDate(invoice.invoiceDate)} />
              {invoice.paymentTerms && <MetaRow label="Terms" value={invoice.paymentTerms} />}
              <MetaRow label="Due Date" value={formatDate(invoice.dueDate)} />
              {invoice.reference && <MetaRow label="Reference#" value={invoice.reference} />}
              <MetaRow label="Place of Supply" value={invoice.placeOfSupply || "-"} />
            </tbody>
          </table>
        </div>

        {/* Items */}
        <table className="w-full mt-5 border-collapse">
          <thead>
            <tr style={tableHeadStyle}>
              <th className="text-left px-2 py-2 w-8">#</th>
              <th className="text-left px-2 py-2">Item &amp; Description</th>
              {showSac && <th className="text-left px-2 py-2 w-20">HSN/SAC</th>}
              <th className="text-right px-2 py-2 w-14">Qty</th>
              <th className="text-right px-2 py-2 w-24">Rate</th>
              <th className="text-right px-2 py-2 w-14">Tax</th>
              <th className="text-right px-2 py-2 w-28">Amount</th>
            </tr>
          </thead>
          <tbody>
            {totals.items.length === 0 && (
              <tr>
                <td colSpan={showSac ? 7 : 6} className="px-2 py-6 text-center text-gray-400">
                  No items yet
                </td>
              </tr>
            )}
            {totals.items.map((item, index) => (
              <tr key={index} className="border-b border-gray-200 align-top">
                <td className="px-2 py-2">{index + 1}</td>
                <td className="px-2 py-2">
                  <p className="font-medium">{item.name || "-"}</p>
                  {item.description && (
                    <p className="text-[11px] text-gray-500 whitespace-pre-line">{item.description}</p>
                  )}
                </td>
                {showSac && <td className="px-2 py-2">{item.sac || ""}</td>}
                <td className="px-2 py-2 text-right">{item.quantity}</td>
                <td className="px-2 py-2 text-right">{formatAmount(item.rate)}</td>
                <td className="px-2 py-2 text-right">{item.taxRate}%</td>
                <td className="px-2 py-2 text-right">{formatAmount(item.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Totals */}
        <div className="flex justify-between gap-6 mt-4">
          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-semibold uppercase text-gray-500">Total in Words</p>
            <p className="italic font-medium">{amountInWords(totals.total)}</p>

            {totals.taxBreakup.some((row) => row.tax > 0) && (
              <table className="mt-4 text-[11px] border border-gray-200 w-full max-w-[95mm]">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="text-left px-2 py-1">Tax Rate</th>
                    <th className="text-right px-2 py-1">Taxable</th>
                    {totals.isInterState ? (
                      <th className="text-right px-2 py-1">IGST</th>
                    ) : (
                      <>
                        <th className="text-right px-2 py-1">CGST</th>
                        <th className="text-right px-2 py-1">SGST</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {totals.taxBreakup.map((row) => (
                    <tr key={row.rate} className="border-t border-gray-200">
                      <td className="px-2 py-1">{row.rate}%</td>
                      <td className="px-2 py-1 text-right">{formatAmount(row.taxable)}</td>
                      {totals.isInterState ? (
                        <td className="px-2 py-1 text-right">{formatAmount(row.tax)}</td>
                      ) : (
                        <>
                          <td className="px-2 py-1 text-right">{formatAmount(row.tax / 2)}</td>
                          <td className="px-2 py-1 text-right">{formatAmount(row.tax / 2)}</td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <table className="w-[75mm] text-[12px] shrink-0">
            <tbody>
              <TotalRow label="Sub Total" value={formatAmount(totals.subTotal)} />
              {totals.discountAmount > 0 && (
                <TotalRow
                  label={`Discount${invoice.discountType === "percent" ? ` (${invoice.discountValue}%)` : ""}`}
                  value={`(-) ${formatAmount(totals.discountAmount)}`}
                />
              )}
              {totals.isInterState ? (
                totals.igst > 0 && <TotalRow label="IGST" value={formatAmount(totals.igst)} />
              ) : (
                <>
                  {totals.cgst > 0 && <TotalRow label="CGST" value={formatAmount(totals.cgst)} />}
                  {totals.sgst > 0 && <TotalRow label="SGST" value={formatAmount(totals.sgst)} />}
                </>
              )}
              {invoice.adjustment !== 0 && (
                <TotalRow label="Adjustment" value={formatAmount(invoice.adjustment)} />
              )}
              <tr style={{ borderTop: `2px solid ${accent}` }}>
                <td className="py-2 font-bold">Total</td>
                <td className="py-2 text-right font-bold">{formatINR(totals.total)}</td>
              </tr>
              {amountPaid > 0 && (
                <TotalRow label="Payment Made" value={`(-) ${formatAmount(amountPaid)}`} />
              )}
              <tr style={style === "minimal" ? undefined : { backgroundColor: `${accent}14` }}>
                <td className="py-2 px-1 font-bold">Balance Due</td>
                <td className="py-2 px-1 text-right font-bold">{formatINR(balanceDue)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Notes, bank details, signature */}
        <div className="flex justify-between gap-6 mt-6">
          <div className="flex-1 min-w-0 space-y-4">
            {invoice.notes && (
              <div>
                <p className="text-[11px] font-semibold uppercase text-gray-500">Notes</p>
                <p className="whitespace-pre-line">{invoice.notes}</p>
              </div>
            )}
            {hasBank && (
              <div>
                <p className="text-[11px] font-semibold uppercase text-gray-500">Payment Details</p>
                {settings.bankAccountName && <p>Account Name: {settings.bankAccountName}</p>}
                {settings.bankName && <p>Bank: {settings.bankName}</p>}
                {settings.bankAccountNumber && <p>A/c No: {settings.bankAccountNumber}</p>}
                {settings.bankIfsc && <p>IFSC: {settings.bankIfsc}</p>}
                {settings.bankBranch && <p>Branch: {settings.bankBranch}</p>}
                {settings.upiId && <p>UPI: {settings.upiId}</p>}
              </div>
            )}
            {invoice.terms && (
              <div>
                <p className="text-[11px] font-semibold uppercase text-gray-500">Terms &amp; Conditions</p>
                <p className="whitespace-pre-line text-[11px]">{invoice.terms}</p>
              </div>
            )}
          </div>
          {settings.showSignature && (
            <div className="w-[60mm] shrink-0 text-center self-end">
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

        {settings.footerText && (
          <p className="mt-6 pt-3 border-t border-gray-200 text-center text-[10px] text-gray-500">
            {settings.footerText}
          </p>
        )}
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
