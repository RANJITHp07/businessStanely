import { syncOpportunityAmount } from "@/lib/opportunityAmount";
import { AGENT_SECRET_FIELDS, USER_SECRET_FIELDS } from "@/lib/agentSecretFields";
import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getCurrentAdmin } from "@/lib/auth";
import {
  recordDeletionAudit,
  recordUpdateAudit,
  changedFields,
  actorFromAdmin,
  softDeleteData,
} from "@/lib/audit";
import { withActor } from "@/lib/auditContext";

// GET: Get a single prospect by ID
export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    // Await params if it's a Promise (Next.js 14+)
    const awaitedParams =
      typeof params.then === "function" ? await params : params;
    const { id } = awaitedParams;
    const prospect = await prisma.prospect.findUnique({
      where: { id },
      include: {
        assignedAgent: { omit: AGENT_SECRET_FIELDS },
        createdByAgent: { omit: AGENT_SECRET_FIELDS },
        leadSource: true,
        comments: {
          include: {
            user: { omit: USER_SECRET_FIELDS },
            agent: { omit: AGENT_SECRET_FIELDS },
          },
          orderBy: { createdAt: "desc" },
        },
      },
    });
    if (!prospect) {
      return NextResponse.json(
        { error: "Prospect not found" },
        { status: 404 },
      );
    }
    return NextResponse.json({ prospect });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to fetch prospect" },
      { status: 500 },
    );
  }
}

// PUT: Update a prospect by ID
export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const agent = await getCurrentAdmin(req);
    if (!agent) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    // Await params if it's a Promise (Next.js 14+)
    const awaitedParams =
      typeof params.then === "function" ? await params : params;
    const { id } = awaitedParams;
    const body = await req.json();
    const {
      name,
      email,
      phone,
      phoneNumber,
      address,
      leadSourceId,
      description,
      status,
      notes,
      nextFollowUp,
      assignedAgentId,
      amount,
    } = body;

    // If status is being set to 'Opportunity', create Opportunity and archive prospect
    if (status === "Opportunity") {
      try {
        // Get the current prospect data
        const prospect = await prisma.prospect.findUnique({ where: { id } });
        if (!prospect) {
          return NextResponse.json(
            { error: "Prospect not found" },
            { status: 404 },
          );
        }
        // Create Opportunity. Same defaults as the agent app's conversion: no
        // quote is attached here, so it starts as "New Opportunity".
        const opportunity = await prisma.opportunity.create({
          data: {
            name: name || prospect.name,
            phoneNumber: phoneNumber || prospect.phoneNumber,
            description: description || prospect.description,
            amount: typeof amount === "number" ? amount : (prospect.amount ?? 0),
            nextFollowUp: nextFollowUp ? new Date(nextFollowUp) : undefined,
            status: "New Opportunity",
            prospectId: prospect.id,
          },
        });
        // Archive the prospect instead of deleting
        await prisma.prospect.update({
          where: { id },
          data: { archived: true, status: "Converted" },
        });
        return NextResponse.json({ opportunity, archivedProspectId: id });
      } catch (opportunityError) {
        console.error(
          "Error creating opportunity and archiving prospect:",
          opportunityError,
        );
        return NextResponse.json(
          {
            error: "Failed to create opportunity or archive prospect",
            details: opportunityError?.message || opportunityError,
          },
          { status: 500 },
        );
      }
    }

    const currentAdmin = await getCurrentAdmin(req);
    if (!currentAdmin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const before = await prisma.prospect.findFirst({ where: { id } });
    if (!before) {
      return NextResponse.json({ error: "Prospect not found" }, { status: 404 });
    }

    const actor = actorFromAdmin(currentAdmin);
    const patch = {
      name,
      email,
      phone,
      phoneNumber,
      address,
      leadSourceId,
      description,
      status,
      notes,
      nextFollowUp: nextFollowUp ? new Date(nextFollowUp) : undefined,
      assignedAgentId,
      // Detail page saves send the whole lead back, often with amount null;
      // parseFloat(null) is NaN, which would overwrite the stored amount.
      amount:
        amount === undefined || amount === null || amount === ""
          ? undefined
          : parseFloat(amount),
    };

    // Otherwise, just update the prospect
    const prospect = await withActor(actor, () =>
      prisma.prospect.update({ where: { id }, data: patch })
    );

    await withActor(actor, () =>
      syncOpportunityAmount(id, before.amount, patch.amount)
    );

    await recordUpdateAudit({
      entityType: "Prospect",
      entityId: id,
      entityName: prospect.name,
      changedFields: changedFields(before, patch),
      actor,
      req,
    });

    return NextResponse.json({ prospect });
  } catch (error) {
    console.error("Error in PUT /api/prospects/[id] route:", error);
    return NextResponse.json(
      { error: "Failed to update prospect", details: error?.message || error },
      { status: 500 },
    );
  }
}

// DELETE: Delete a prospect by ID
// POST: Add a comment to a prospect
export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const agent = await getCurrentAdmin(req);
    if (!agent) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const awaitedParams =
      typeof params.then === "function" ? await params : params;
    const { id } = awaitedParams;
    const body = await req.json();
    const {
      content,
      attachmentName,
      attachmentUrl,
      attachmentSize,
      attachmentType,
      attachments,
    } = body;
    if (!content) {
      return NextResponse.json(
        { error: "Comment content required" },
        { status: 400 },
      );
    }
    const result = await prisma.$transaction(async (tx) => {
      const [prospect, existingCommentsCount] = await Promise.all([
        tx.prospect.findUnique({
          where: { id },
          select: { status: true },
        }),
        tx.comment.count({ where: { prospectId: id } }),
      ]);

      const newComment = await tx.comment.create({
        data: {
          content,
          attachmentName,
          attachmentUrl,
          attachmentSize,
          attachmentType,
          ...(attachments &&
          Array.isArray(attachments) &&
          attachments.length > 0
            ? { attachments }
            : {}),
          authorId: agent.id,
          authorType: "AGENT",
          prospectId: id,
        },
      });

      if (prospect?.status === "New" && existingCommentsCount === 0) {
        await tx.prospect.update({
          where: { id },
          data: { status: "In Progress" },
        });
      }

      const nextStatus =
        prospect?.status === "New" && existingCommentsCount === 0
          ? "In Progress"
          : (prospect?.status ?? null);

      return { newComment, nextStatus };
    });
    // Fetch the comment with agent/user relation for display
    const comment = await prisma.comment.findUnique({
      where: { id: result.newComment.id },
      include: {
        agent: { omit: AGENT_SECRET_FIELDS },
        user: { omit: USER_SECRET_FIELDS },
      },
    });
    return NextResponse.json({ comment, prospectStatus: result.nextStatus });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to add comment", details: error?.message || error },
      { status: 500 },
    );
  }
}
export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const agent = await getCurrentAdmin(req);
    if (!agent) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    // Await params if it's a Promise (Next.js 14+)
    const awaitedParams =
      typeof params.then === "function" ? await params : params;
    const { id } = awaitedParams;
    const existing = await prisma.prospect.findFirst({
      where: { id },
    });
    if (!existing) {
      return NextResponse.json({ error: "Prospect not found" }, { status: 404 });
    }

    const actor = actorFromAdmin(agent);

    await prisma.prospect.update({
      where: { id },
      data: softDeleteData(actor),
    });

    await recordDeletionAudit({
      entityType: "Prospect",
      entityId: id,
      entityName: existing.name,
      actor,
      req,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to delete prospect" },
      { status: 500 },
    );
  }
}
