import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getCurrentAdmin } from "@/lib/auth";
import { getAllTemplates } from "@/lib/invoiceServer";

/** Removes a saved swatch everywhere. Templates keep their own accent colour. */
export async function DELETE(req: NextRequest) {
  try {
    if (!(await getCurrentAdmin(req))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const color = new URL(req.url).searchParams.get("color");
    const holders = (await getAllTemplates()).flatMap((t) => {
      const saved = Array.isArray(t.savedColors) ? (t.savedColors as string[]) : [];
      return saved.includes(color ?? "") ? [{ id: t.id, savedColors: saved.filter((c) => c !== color) }] : [];
    });
    await Promise.all(
      holders.map(({ id, savedColors }) => prisma.invoiceTemplate.update({ where: { id }, data: { savedColors } })),
    );
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting saved colour:", error);
    return NextResponse.json({ error: "Failed to delete colour" }, { status: 500 });
  }
}
