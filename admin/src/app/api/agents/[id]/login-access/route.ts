import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getCurrentAdmin } from "@/lib/auth";

/**
 * PATCH: an admin blocks or restores an agent's sign-in.
 * Body: { loginDisabled: boolean }
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    if (!(await getCurrentAdmin(req))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const { loginDisabled } = await req.json().catch(() => ({}));
    if (typeof loginDisabled !== "boolean") {
      return NextResponse.json(
        { error: "loginDisabled must be true or false" },
        { status: 400 },
      );
    }

    const { count } = await prisma.agent.updateMany({
      where: { id, status: "active" },
      // Dropping the session signs the agent out, and means no stale
      // "already logged in" prompt once they are made active again.
      data: {
        loginDisabled,
        ...(loginDisabled ? { currentSessionToken: null } : {}),
      },
    });
    if (!count) {
      return NextResponse.json({ error: "Agent not found" }, { status: 404 });
    }

    return NextResponse.json({ loginDisabled });
  } catch (error) {
    console.error("Error changing agent login access:", error);
    return NextResponse.json(
      { error: "Failed to update agent" },
      { status: 500 },
    );
  }
}
