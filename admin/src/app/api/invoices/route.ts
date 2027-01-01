import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { getCurrentAdmin } from "@/lib/auth";
import { formatInvoiceNumber, nextQuoteNumberOf, pickSettings } from "@/lib/invoice";
import {
  buildInvoiceFields,
  getAllTemplates,
  InvoiceInputError,
  takeNumber,
} from "@/lib/invoiceServer";
import { actorOf, addEvent } from "@/lib/invoiceHistory";

const LIST_SELECT = {
  id: true,
  invoiceNumber: true,
  invoiceDate: true,
  dueDate: true,
  docType: true,
  validUntil: true,
  quoteNumber: true,
  isFavourite: true,
  status: true,
  clientId: true,
  customerName: true,
  customerEmail: true,
  total: true,
  cgst: true,
  sgst: true,
  igst: true,
  currency: true,
  exchangeRate: true,
  amountPaid: true,
  balanceDue: true,
  payments: { select: { amount: true, date: true } },
  createdAt: true,
  createdByUserId: true,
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
    // Anything not created by an admin login came from the agent panel.
    const creatorIds = [...new Set(invoices.flatMap((i) => (i.createdByUserId ? [i.createdByUserId] : [])))];
    const [admins, agents] = await Promise.all([
      prisma.user.findMany({ where: { id: { in: creatorIds } }, select: { id: true } }),
      prisma.agent.findMany({ where: { id: { in: creatorIds } }, select: { id: true, name: true } }),
    ]);
    const adminIds = new Set(admins.map((a) => a.id));
    const agentNames = new Map(agents.map((a) => [a.id, a.name]));
    return NextResponse.json(
      invoices.map(({ createdByUserId, ...invoice }) =>
        createdByUserId && !adminIds.has(createdByUserId)
          ? { ...invoice, advisorId: createdByUserId, advisorName: agentNames.get(createdByUserId) ?? "Removed advisor" }
          : invoice,
      ),
    );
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
    const live = (await getAllTemplates()).filter((t) => !t.deletedAt);
    const settings = live.find((t) => t.id === body.templateId) ?? live[0];
    if (!settings) {
      return NextResponse.json({ error: "Create an invoice template first." }, { status: 400 });
    }
    const quote = body.docType === "quote";
    const fields = buildInvoiceFields(
      body,
      settings.state,
      0,
      !!settings.noGst,
      !quote && body.saveAs !== "draft" && !settings.noGst && !!settings.showSacColumn,
      quote,
    );
    const status = body.saveAs === "sent" ? "Sent" : body.saveAs === "unpaid" && !quote ? "Unpaid" : "Draft";

    // A typed-in number is used as is. A blank or untouched suggestion takes
    // the next one in the template's series (quotes count separately).
    const typed = typeof body.invoiceNumber === "string" ? body.invoiceNumber.trim() : "";
    const suggested = quote
      ? nextQuoteNumberOf(settings)
      : formatInvoiceNumber(settings.numberPrefix, settings.nextNumber, settings.numberPadding);
    const invoiceNumber = typed && typed !== suggested ? typed : await takeNumber(settings.id, quote);

    const invoice = await prisma.invoice.create({
      data: {
        ...fields,
        invoiceNumber,
        templateId: settings.id,
        snapshot: pickSettings(settings) as unknown as Prisma.InputJsonValue,
        status,
        sentAt: status === "Sent" ? new Date() : null,
        payments: [],
        history: addEvent({}, actorOf(admin), quote ? "Quote created" : "Invoice created", invoiceNumber),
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
