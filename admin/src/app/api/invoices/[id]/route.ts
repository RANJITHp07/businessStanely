import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getCurrentAdmin } from "@/lib/auth";
import { pickSettings } from "@/lib/invoice";
import {
  buildInvoiceFields,
  getAllTemplates,
  InvoiceInputError,
  takeNumber,
} from "@/lib/invoiceServer";
import { actorOf, addEvent } from "@/lib/invoiceHistory";

type Params = { params: Promise<{ id: string }> };

const isObjectId = (id: string) => /^[0-9a-f]{24}$/i.test(id);

/** The values the invoice was created with; older rows fall back to their template. */
async function settingsFor(invoice: { snapshot: unknown; templateId: string | null }) {
  if (invoice.snapshot) return pickSettings(invoice.snapshot as object);
  const templates = await getAllTemplates();
  return pickSettings(templates.find((t) => t.id === invoice.templateId) ?? templates[0] ?? {});
}

export async function GET(req: NextRequest, { params }: Params) {
  try {
    if (!(await getCurrentAdmin(req))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await params;
    const invoice = isObjectId(id) ? await prisma.invoice.findUnique({ where: { id } }) : null;
    if (!invoice) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }
    return NextResponse.json({ invoice, settings: await settingsFor(invoice) });
  } catch (error) {
    console.error("Error fetching invoice:", error);
    return NextResponse.json({ error: "Failed to fetch invoice" }, { status: 500 });
  }
}

/**
 * Body with `action` changes status only: "send" (Draft -> Sent), "void".
 * Any other body is a full edit, allowed until the invoice is voided.
 */
export async function PUT(req: NextRequest, { params }: Params) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await params;
    const existing = isObjectId(id) ? await prisma.invoice.findUnique({ where: { id } }) : null;
    if (!existing) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }
    const body = await req.json();

    const isQuoteDoc = existing.docType === "quote";

    if (body.action === "favourite") {
      const invoice = await prisma.invoice.update({
        where: { id },
        data: { isFavourite: body.favourite === true },
      });
      return NextResponse.json(invoice);
    }

    // Quote -> invoice, in place: the record takes the next invoice number
    // from its template and the due date entered by the user.
    if (body.action === "convert") {
      if (!isQuoteDoc) {
        return NextResponse.json({ error: "Only quotes can be converted." }, { status: 400 });
      }
      if (existing.status === "Void") {
        return NextResponse.json({ error: "A void quote cannot be converted." }, { status: 400 });
      }
      const dueDate = new Date(String(body.dueDate ?? ""));
      if (Number.isNaN(dueDate.getTime())) {
        return NextResponse.json({ error: "Enter a due date to convert this quote." }, { status: 400 });
      }
      const invoiceDate = new Date();
      invoiceDate.setHours(0, 0, 0, 0);
      if (dueDate < invoiceDate) {
        return NextResponse.json({ error: "Due date cannot be in the past." }, { status: 400 });
      }
      const quoteSettings = await settingsFor(existing);
      if (
        !quoteSettings.noGst &&
        quoteSettings.showSacColumn &&
        existing.items.some((item) => !item.sac?.trim())
      ) {
        return NextResponse.json(
          { error: "Add an HSN/SAC to every item (Edit the quote) before converting it to a GST invoice." },
          { status: 400 },
        );
      }
      const live = (await getAllTemplates()).filter((t) => !t.deletedAt);
      const template = live.find((t) => t.id === existing.templateId) ?? live[0];
      if (!template) {
        return NextResponse.json({ error: "Create an invoice template first." }, { status: 400 });
      }
      const number = await takeNumber(template.id, false);
      const invoice = await prisma.invoice.update({
        where: { id },
        data: {
          docType: "invoice",
          quoteNumber: existing.invoiceNumber,
          invoiceNumber: number,
          invoiceDate,
          dueDate,
          validUntil: null,
          paymentTerms: typeof body.paymentTerms === "string" && body.paymentTerms.trim() ? body.paymentTerms.trim() : null,
          status: "Unpaid",
          sentAt: null,
          convertedAt: new Date(),
          history: addEvent(existing, actorOf(admin), "Converted to invoice", `${existing.invoiceNumber} became ${number}`),
        },
      });
      return NextResponse.json(invoice);
    }

    if (body.action === "save") {
      if (isQuoteDoc) {
        return NextResponse.json({ error: "Quotes are not saved as unpaid." }, { status: 400 });
      }
      if (existing.status !== "Draft") {
        return NextResponse.json({ error: "Only draft invoices can be saved as unpaid." }, { status: 400 });
      }
      const invoice = await prisma.invoice.update({
        where: { id },
        data: { status: "Unpaid", history: addEvent(existing, actorOf(admin), "Saved as unpaid") },
      });
      return NextResponse.json(invoice);
    }

    if (body.action === "send") {
      if (existing.status !== "Draft" && existing.status !== "Unpaid") {
        return NextResponse.json({ error: "Only draft or unpaid invoices can be marked as sent." }, { status: 400 });
      }
      const invoice = await prisma.invoice.update({
        where: { id },
        data: { status: "Sent", sentAt: new Date(), history: addEvent(existing, actorOf(admin), "Marked as sent") },
      });
      return NextResponse.json(invoice);
    }

    if (body.action === "void") {
      if (existing.status === "Void") {
        return NextResponse.json({ error: "Invoice is already void." }, { status: 400 });
      }
      if (existing.amountPaid > 0) {
        return NextResponse.json(
          { error: "Remove the recorded payments before voiding this invoice." },
          { status: 400 },
        );
      }
      const invoice = await prisma.invoice.update({
        where: { id },
        data: { status: "Void", voidAt: new Date(), balanceDue: 0, history: addEvent(existing, actorOf(admin), "Voided") },
      });
      return NextResponse.json(invoice);
    }

    if (existing.status === "Void") {
      return NextResponse.json({ error: "A void invoice cannot be edited." }, { status: 400 });
    }

    const settings = await settingsFor(existing);
    const fields = buildInvoiceFields(
      body,
      settings.state,
      existing.amountPaid,
      !!settings.noGst,
      !isQuoteDoc && body.saveAs !== "draft" && !settings.noGst && !!settings.showSacColumn,
      isQuoteDoc,
    );
    if (fields.total < existing.amountPaid) {
      return NextResponse.json(
        { error: "The new total is less than the amount already paid." },
        { status: 400 },
      );
    }
    const invoiceNumber =
      typeof body.invoiceNumber === "string" && body.invoiceNumber.trim()
        ? body.invoiceNumber.trim()
        : existing.invoiceNumber;

    // Editing a paid invoice so it has a balance again reopens it.
    const status = isQuoteDoc
      ? existing.status
      : fields.balanceDue <= 0 && existing.status !== "Draft"
        ? "Paid"
        : existing.status === "Paid"
          ? existing.sentAt
            ? "Sent"
            : "Unpaid"
          : existing.status;

    const invoice = await prisma.invoice.update({
      where: { id },
      data: {
        ...fields,
        invoiceNumber,
        status,
        history: addEvent(
          existing,
          actorOf(admin),
          "Edited",
          [
            invoiceNumber !== existing.invoiceNumber && `Number ${existing.invoiceNumber} to ${invoiceNumber}`,
            fields.total !== existing.total && `Total ${existing.total} to ${fields.total}`,
          ]
            .filter(Boolean)
            .join(", ") || null,
        ),
      },
    });
    return NextResponse.json(invoice);
  } catch (error) {
    if (error instanceof InvoiceInputError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if ((error as { code?: string })?.code === "P2002") {
      return NextResponse.json(
        { error: "An invoice with this number already exists." },
        { status: 409 },
      );
    }
    console.error("Error updating invoice:", error);
    return NextResponse.json({ error: "Failed to update invoice" }, { status: 500 });
  }
}

/** Only drafts can be deleted; issued invoices are voided to keep the series intact. */
export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    if (!(await getCurrentAdmin(req))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await params;
    const existing = isObjectId(id) ? await prisma.invoice.findUnique({ where: { id } }) : null;
    if (!existing) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }
    if (existing.status !== "Draft") {
      return NextResponse.json(
        { error: "Only draft invoices can be deleted. Void this invoice instead." },
        { status: 400 },
      );
    }
    await prisma.invoice.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting invoice:", error);
    return NextResponse.json({ error: "Failed to delete invoice" }, { status: 500 });
  }
}
