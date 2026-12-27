import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getCurrentAgent } from "@/lib/auth";
import { parseProductTemplate } from "@/lib/productTemplate";

type Params = { params: Promise<{ id: string }> };

export async function PUT(req: NextRequest, { params }: Params) {
  try {
    if (!(await getCurrentAgent(req))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await params;
    if (!/^[0-9a-f]{24}$/i.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const parsed = parseProductTemplate(await req.json());
    if (!parsed.data) return NextResponse.json({ error: parsed.error }, { status: 400 });
    return NextResponse.json(await prisma.productTemplate.update({ where: { id }, data: parsed.data }));
  } catch (error) {
    console.error("Error updating product template:", error);
    return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    if (!(await getCurrentAgent(req))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await params;
    if (!/^[0-9a-f]{24}$/i.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
    await prisma.productTemplate.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting product template:", error);
    return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
  }
}
