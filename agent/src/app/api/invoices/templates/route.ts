import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getCurrentAgent } from "@/lib/auth";
import { assertPrefixFree, getAllTemplates, InvoiceInputError, sanitizeTemplateInput } from "@/lib/invoiceServer";

/** Includes deleted templates (with deletedAt set); callers filter. */
export async function GET(req: NextRequest) {
  try {
    if (!(await getCurrentAgent(req))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(await getAllTemplates());
  } catch (error) {
    console.error("Error fetching invoice templates:", error);
    return NextResponse.json({ error: "Failed to fetch templates" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!(await getCurrentAgent(req))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const data = sanitizeTemplateInput(await req.json());
    await assertPrefixFree(data.numberPrefix ?? "INV-");
    const template = await prisma.invoiceTemplate.create({
      // The first template is the default.
      data: {
        ...data,
        deletedAt: null,
        isDefault: !(await getAllTemplates()).some((t) => !t.deletedAt),
      },
    });
    return NextResponse.json(template, { status: 201 });
  } catch (error) {
    if (error instanceof InvoiceInputError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Error creating invoice template:", error);
    return NextResponse.json({ error: "Failed to create template" }, { status: 500 });
  }
}
