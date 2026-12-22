import { addDays, formatInvoiceNumber, toDateInput, type InvoiceSettings } from "@/lib/invoice";
import type { InvoiceDocumentData } from "./InvoiceDocument";

/** Made-up invoice for previewing settings and templates. */
export function sampleInvoice(settings: InvoiceSettings): InvoiceDocumentData {
  const today = toDateInput();
  return {
    invoiceNumber: formatInvoiceNumber(settings.numberPrefix, settings.nextNumber, settings.numberPadding),
    invoiceDate: today,
    dueDate: addDays(today, settings.paymentTermsDays),
    paymentTerms: settings.paymentTermsDays ? `Net ${settings.paymentTermsDays}` : "Due on Receipt",
    customerName: "Sample Client Pvt Ltd",
    billingAddress: "12, MG Road\nKochi, Kerala 682016",
    shippingAddress: "Warehouse 4, Industrial Area\nKakkanad, Kochi, Kerala 682030",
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
        extra: Object.fromEntries((settings.customColumns ?? []).map((c) => [c.id, "Sample"])),
      },
      {
        name: "Contract Drafting",
        description: "Shareholders' agreement",
        sac: "998212",
        quantity: 1,
        rate: 15000,
        taxRate: settings.defaultTaxRate,
        extra: Object.fromEntries((settings.customColumns ?? []).map((c) => [c.id, "Sample"])),
      },
    ],
    discountType: "percent",
    discountValue: 0,
    adjustment: 0,
    notes: settings.defaultNotes,
    terms: settings.defaultTerms,
  };
}
