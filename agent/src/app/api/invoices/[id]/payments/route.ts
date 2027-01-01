import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getCurrentAgent } from "@/lib/auth";
import { round2 } from "@/lib/invoice";
import { buildPayment, InvoiceInputError } from "@/lib/invoiceServer";
import { actorOf, addEvent } from "@/lib/invoiceHistory";

type Params = { params: Promise<{ id: string }> };

const isObjectId = (id: string) => /^[0-9a-f]{24}$/i.test(id);

function totalsAfter(payments: { amount: number }[], total: number) {
  const amountPaid = round2(payments.reduce((sum, p) => sum + p.amount, 0));
  return { amountPaid, balanceDue: round2(Math.max(0, total - amountPaid)) };
}

/** Record a payment. A draft becomes Sent; a fully paid invoice becomes Paid. */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const agent = await getCurrentAgent(req);
    if (!agent) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await params;
    const invoice = isObjectId(id) ? await prisma.invoice.findFirst({ where: { id, createdByUserId: agent.id } }) : null;
    if (!invoice) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }
    if (invoice.docType === "quote") {
      return NextResponse.json({ error: "Payments can only be recorded on invoices. Convert the quote first." }, { status: 400 });
    }
    if (invoice.status === "Void") {
      return NextResponse.json({ error: "Cannot record a payment on a void invoice." }, { status: 400 });
    }
    const payment = buildPayment(await req.json(), invoice.balanceDue);
    const payments = [...invoice.payments, payment];
    const { amountPaid, balanceDue } = totalsAfter(payments, invoice.total);

    const updated = await prisma.invoice.update({
      where: { id },
      data: {
        payments,
        history: addEvent(
          invoice,
          actorOf(agent),
          "Payment recorded",
          `${payment.amount} by ${payment.mode}`,
          payment.createdAt,
        ),
        amountPaid,
        balanceDue,
        // A plain-saved invoice stays unsent however it is paid.
        status: balanceDue <= 0 ? "Paid" : invoice.status === "Unpaid" ? "Unpaid" : "Sent",
        sentAt: invoice.status === "Unpaid" ? null : (invoice.sentAt ?? new Date()),
      },
    });
    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof InvoiceInputError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Error recording payment:", error);
    return NextResponse.json({ error: "Failed to record payment" }, { status: 500 });
  }
}

/** Remove the payment at ?index=n (as listed on the invoice). */
export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    const agent = await getCurrentAgent(req);
    if (!agent) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await params;
    const invoice = isObjectId(id) ? await prisma.invoice.findFirst({ where: { id, createdByUserId: agent.id } }) : null;
    if (!invoice) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }
    if (invoice.status === "Void") {
      return NextResponse.json({ error: "A void invoice cannot be changed." }, { status: 400 });
    }
    const index = Number(new URL(req.url).searchParams.get("index"));
    if (!Number.isInteger(index) || index < 0 || index >= invoice.payments.length) {
      return NextResponse.json({ error: "Payment not found" }, { status: 404 });
    }
    const payments = invoice.payments.filter((_, i) => i !== index);
    const { amountPaid, balanceDue } = totalsAfter(payments, invoice.total);
    const updated = await prisma.invoice.update({
      where: { id },
      data: {
        payments,
        history: addEvent(
          invoice,
          actorOf(agent),
          "Payment removed",
          `${invoice.payments[index].amount} by ${invoice.payments[index].mode}`,
        ),
        amountPaid,
        balanceDue,
        status: balanceDue <= 0 ? "Paid" : invoice.sentAt ? "Sent" : "Unpaid",
      },
    });
    return NextResponse.json(updated);
  } catch (error) {
    console.error("Error removing payment:", error);
    return NextResponse.json({ error: "Failed to remove payment" }, { status: 500 });
  }
}
