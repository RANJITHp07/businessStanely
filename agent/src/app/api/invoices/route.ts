import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { getCurrentAgent } from "@/lib/auth";
import { formatInvoiceNumber, nextQuoteNumberOf, pickSettings } from "@/lib/invoice";
import {
  buildInvoiceFields,
  getAllTemplates,
  InvoiceInputError,
} from "@/lib/invoiceServer";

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
} as const;

export async function GET(req: NextRequest) {
  try {
    const agent = await getCurrentAgent(req);
    if (!agent) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const clientId = new URL(req.url).searchParams.get("clientId");
    const invoices = await prisma.invoice.findMany({
      // Agents only see the quotes and invoices they created.
      where: { createdByUserId: agent.id, ...(clientId ? { clientId } : {}) },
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
    const agent = await getCurrentAgent(req);
    if (!agent) {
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

    // A typed-in number is used as is; otherwise take the next one in the
    // series. The counter is bumped atomically so two admins saving at once
    // don't get the same number.
    const manualNumber =
      typeof body.invoiceNumber === "string" ? body.invoiceNumber.trim() : "";
    let invoiceNumber = manualNumber;
    if (quote) {
      // Quotes count in their own series (QT-000001...).
      const suggested = nextQuoteNumberOf(settings);
      if (settings.quoteNextNumber == null) {
        await prisma.invoiceTemplate.update({ where: { id: settings.id }, data: { quoteNextNumber: 1 } });
      }
      if (!invoiceNumber || invoiceNumber === suggested) {
        const bumped = await prisma.invoiceTemplate.update({
          where: { id: settings.id },
          data: { quoteNextNumber: { increment: 1 } },
        });
        if (!invoiceNumber) {
          invoiceNumber = formatInvoiceNumber(
            bumped.quotePrefix || "QT-",
            (bumped.quoteNextNumber ?? 2) - 1,
            bumped.numberPadding,
          );
        }
      }
    } else if (!invoiceNumber) {
      const bumped = await prisma.invoiceTemplate.update({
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
      await prisma.invoiceTemplate.update({
        where: { id: settings.id },
        data: { nextNumber: { increment: 1 } },
      });
    }

    const invoice = await prisma.invoice.create({
      data: {
        ...fields,
        invoiceNumber,
        templateId: settings.id,
        snapshot: pickSettings(settings) as unknown as Prisma.InputJsonValue,
        status,
        sentAt: status === "Sent" ? new Date() : null,
        payments: [],
        createdByUserId: agent.id,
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
