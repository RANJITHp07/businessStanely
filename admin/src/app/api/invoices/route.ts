import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getCurrentAdmin } from "@/lib/auth";
import { formatInvoiceNumber } from "@/lib/invoice";
import {
  buildInvoiceFields,
  getInvoiceSettings,
  InvoiceInputError,
} from "@/lib/invoiceServer";

const LIST_SELECT = {
  id: true,
  invoiceNumber: true,
  invoiceDate: true,
  dueDate: true,
  status: true,
  clientId: true,
  customerName: true,
  customerEmail: true,
  total: true,
  amountPaid: true,
  balanceDue: true,
  payments: { select: { amount: true, date: true } },
  createdAt: true,
} as const;

export async function GET(req: NextRequest) {
  try {
    if (!(await getCurrentAdmin(req))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const clientId = new URL(req.url).searchParams.get("clientId");
    const invoices = await prisma.invoice.findMany({
      where: clientId ? { clientId } : undefined,
      select: LIST_SELECT,
      orderBy: [{ invoiceDate: "desc" }, { createdAt: "desc" }],
    });
    return NextResponse.json(invoices);
  } catch (error) {
    console.error("Error fetching invoices:", error);
    return NextResponse.json({ error: "Failed to fetch invoices" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const body = await req.json();
    const settings = await getInvoiceSettings();
    const fields = buildInvoiceFields(body, settings.state);
    const asDraft = body.saveAs !== "sent";

    // A typed-in number is used as is; otherwise take the next one in the
    // series. The counter is bumped atomically so two admins saving at once
    // don't get the same number.
    const manualNumber =
      typeof body.invoiceNumber === "string" ? body.invoiceNumber.trim() : "";
    let invoiceNumber = manualNumber;
    if (!invoiceNumber) {
      const bumped = await prisma.invoiceSettings.update({
        where: { id: settings.id },
        data: { nextNumber: { increment: 1 } },
      });
      invoiceNumber = formatInvoiceNumber(
        bumped.numberPrefix,
        bumped.nextNumber - 1,
        bumped.numberPadding,
      );
    } else if (
      manualNumber ===
      formatInvoiceNumber(settings.numberPrefix, settings.nextNumber, settings.numberPadding)
    ) {
      // The admin kept the suggested number: move the series past it.
      await prisma.invoiceSettings.update({
        where: { id: settings.id },
        data: { nextNumber: { increment: 1 } },
      });
    }

    const invoice = await prisma.invoice.create({
      data: {
        ...fields,
        invoiceNumber,
        status: asDraft ? "Draft" : "Sent",
        sentAt: asDraft ? null : new Date(),
        payments: [],
        createdByUserId: admin.id,
      },
    });
    return NextResponse.json(invoice, { status: 201 });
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
    console.error("Error creating invoice:", error);
    return NextResponse.json({ error: "Failed to create invoice" }, { status: 500 });
  }
}
