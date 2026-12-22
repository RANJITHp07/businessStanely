import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getCurrentAgent } from "@/lib/auth";
import { assertPrefixFree, getAllTemplates, InvoiceInputError, sanitizeTemplateInput } from "@/lib/invoiceServer";

type Params = { params: Promise<{ id: string }> };

const findLive = async (id: string) =>
  (await getAllTemplates()).find((t) => t.id === id && !t.deletedAt);

const notFound = () => NextResponse.json({ error: "Template not found" }, { status: 404 });

/** Body `{ action: "default" }` makes it the default; anything else is an edit. */
export async function PUT(req: NextRequest, { params }: Params) {
  try {
    if (!(await getCurrentAgent(req))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await params;
    if (!(await findLive(id))) return notFound();
    const body = await req.json();

    if (body.action === "default") {
      await prisma.$transaction([
        prisma.invoiceTemplate.updateMany({ where: { id: { not: id } }, data: { isDefault: false } }),
        prisma.invoiceTemplate.update({ where: { id }, data: { isDefault: true } }),
      ]);
      return NextResponse.json({ success: true });
    }

    const data = sanitizeTemplateInput(body);
    await assertPrefixFree(data.numberPrefix, id);
    const template = await prisma.invoiceTemplate.update({ where: { id }, data });
    return NextResponse.json(template);
  } catch (error) {
    if (error instanceof InvoiceInputError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Error updating invoice template:", error);
    return NextResponse.json({ error: "Failed to update template" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    if (!(await getCurrentAgent(req))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await params;
    const live = (await getAllTemplates()).filter((t) => !t.deletedAt);
    const template = live.find((t) => t.id === id);
    if (!template) return notFound();
    const next = live.find((t) => t.id !== id);
    // Deleting the default hands the role to the next template.
    await prisma.$transaction([
      prisma.invoiceTemplate.update({ where: { id }, data: { deletedAt: new Date(), isDefault: false } }),
      ...(template.isDefault && next
        ? [prisma.invoiceTemplate.update({ where: { id: next.id }, data: { isDefault: true } })]
        : []),
    ]);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting invoice template:", error);
    return NextResponse.json({ error: "Failed to delete template" }, { status: 500 });
  }
}
