import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getCurrentAdmin } from "@/lib/auth";
import { pickSettings } from "@/lib/invoice";
import {
  buildInvoiceFields,
  getAllTemplates,
  InvoiceInputError,
} from "@/lib/invoiceServer";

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
    if (!(await getCurrentAdmin(req))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await params;
    const existing = isObjectId(id) ? await prisma.invoice.findUnique({ where: { id } }) : null;
    if (!existing) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }
    const body = await req.json();

    if (body.action === "save") {
      if (existing.status !== "Draft") {
        return NextResponse.json({ error: "Only draft invoices can be saved as unpaid." }, { status: 400 });
      }
      const invoice = await prisma.invoice.update({ where: { id }, data: { status: "Unpaid" } });
      return NextResponse.json(invoice);
    }

    if (body.action === "send") {
      if (existing.status !== "Draft" && existing.status !== "Unpaid") {
        return NextResponse.json({ error: "Only draft or unpaid invoices can be marked as sent." }, { status: 400 });
      }
      const invoice = await prisma.invoice.update({
        where: { id },
        data: { status: "Sent", sentAt: new Date() },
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
        data: { status: "Void", voidAt: new Date(), balanceDue: 0 },
      });
      return NextResponse.json(invoice);
    }

    if (existing.status === "Void") {
      return NextResponse.json({ error: "A void invoice cannot be edited." }, { status: 400 });
    }

    const settings = await settingsFor(existing);
    const fields = buildInvoiceFields(body, settings.state, existing.amountPaid);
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
    const status =
      fields.balanceDue <= 0 && existing.status !== "Draft"
        ? "Paid"
        : existing.status === "Paid"
          ? existing.sentAt
            ? "Sent"
            : "Unpaid"
          : existing.status;

    const invoice = await prisma.invoice.update({
      where: { id },
      data: { ...fields, invoiceNumber, status },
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
