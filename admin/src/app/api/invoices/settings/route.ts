import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getCurrentAdmin } from "@/lib/auth";
import {
  getInvoiceSettings,
  InvoiceInputError,
  sanitizeSettingsInput,
} from "@/lib/invoiceServer";

export async function GET(req: NextRequest) {
  try {
    if (!(await getCurrentAdmin(req))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(await getInvoiceSettings());
  } catch (error) {
    console.error("Error fetching invoice settings:", error);
    return NextResponse.json({ error: "Failed to fetch invoice settings" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    if (!(await getCurrentAdmin(req))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const data = sanitizeSettingsInput(await req.json());
    const current = await getInvoiceSettings();
    const updated = await prisma.invoiceSettings.update({
      where: { id: current.id },
      data,
    });
    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof InvoiceInputError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Error updating invoice settings:", error);
    return NextResponse.json({ error: "Failed to update invoice settings" }, { status: 500 });
  }
}
