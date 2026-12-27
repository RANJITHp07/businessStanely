import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getCurrentAgent } from "@/lib/auth";
import { parseProductTemplate } from "@/lib/productTemplate";

export async function GET(req: NextRequest) {
  try {
    if (!(await getCurrentAgent(req))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(await prisma.productTemplate.findMany({ orderBy: { name: "asc" } }));
  } catch (error) {
    console.error("Error fetching product template:", error);
    return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!(await getCurrentAgent(req))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const parsed = parseProductTemplate(await req.json());
    if (!parsed.data) return NextResponse.json({ error: parsed.error }, { status: 400 });
    return NextResponse.json(await prisma.productTemplate.create({ data: parsed.data }), { status: 201 });
  } catch (error) {
    console.error("Error creating product template:", error);
    return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
  }
}
