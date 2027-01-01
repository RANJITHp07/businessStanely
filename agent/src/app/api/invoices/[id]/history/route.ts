import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getCurrentAgent } from "@/lib/auth";

type Params = { params: Promise<{ id: string }> };

/** Name and role behind a creator id, which may be an admin login or an agent. */
async function creator(id: string | null) {
  if (!id) return { by: "Not recorded", role: null };
  const admin = await prisma.user.findUnique({ where: { id }, select: { username: true } });
  if (admin) return { by: admin.username, role: "Admin" };
  const agent = await prisma.agent.findUnique({ where: { id }, select: { name: true } });
  return { by: agent?.name ?? "Removed advisor", role: "Client Advisor" };
}

/**
 * Newest first. Documents saved before history was kept have their main events
 * rebuilt from their dates; who did those was only recorded for creation.
 */
export async function GET(req: NextRequest, { params }: Params) {
  try {
    const agent = await getCurrentAgent(req);
    if (!agent) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await params;
    const doc = /^[0-9a-f]{24}$/i.test(id) ? await prisma.invoice.findFirst({ where: { id, createdByUserId: agent.id } }) : null;
    if (!doc) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }

    const stored = doc.history ?? [];
    const events = [...stored];
    const has = (...actions: string[]) => stored.some((e) => actions.includes(e.action));
    const unknown = { by: "Not recorded", role: null, note: null };
    if (!has("Quote created", "Invoice created")) {
      const wasQuote = doc.docType === "quote" || !!doc.quoteNumber;
      events.push({
        ...(await creator(doc.createdByUserId)),
        action: wasQuote ? "Quote created" : "Invoice created",
        note: wasQuote ? (doc.quoteNumber ?? doc.invoiceNumber) : doc.invoiceNumber,
        at: doc.createdAt,
      });
    }
    if (doc.convertedAt && !has("Converted to invoice")) {
      events.push({ ...unknown, action: "Converted to invoice", at: doc.convertedAt });
    }
    if (doc.sentAt && !has("Marked as sent")) {
      events.push({ ...unknown, action: "Marked as sent", at: doc.sentAt });
    }
    if (doc.voidAt && !has("Voided")) {
      events.push({ ...unknown, action: "Voided", at: doc.voidAt });
    }
    for (const payment of doc.payments) {
      if (stored.some((e) => e.action === "Payment recorded" && +e.at === +payment.createdAt)) continue;
      events.push({
        ...unknown,
        action: "Payment recorded",
        note: `${payment.amount} by ${payment.mode}`,
        at: payment.createdAt,
      });
    }
    return NextResponse.json(events.sort((a, b) => +b.at - +a.at));
  } catch (error) {
    console.error("Error fetching invoice history:", error);
    return NextResponse.json({ error: "Failed to fetch history" }, { status: 500 });
  }
}
