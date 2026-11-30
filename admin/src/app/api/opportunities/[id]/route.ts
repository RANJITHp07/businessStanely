import { AGENT_SECRET_FIELDS, USER_SECRET_FIELDS } from "@/lib/agentSecretFields";
import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { withEffectiveAmount } from "@/lib/opportunityAmount";
import { getCurrentAdmin } from "@/lib/auth";
import {
  recordDeletionAudit,
  recordUpdateAudit,
  changedFields,
  actorFromAdmin,
  softDeleteData,
} from "@/lib/audit";
import { withActor } from "@/lib/auditContext";

const isClosedStatus = (status?: string | null) =>
  status === "Closed as Won" || status === "Closed as Loss";

/** closedAt for a status change: stamped on entering a closed status, cleared on reopening. */
const closedAtFor = (
  nextStatus: string | undefined,
  previousStatus: string | null | undefined,
) => {
  if (!nextStatus || nextStatus === previousStatus) return undefined;
  return isClosedStatus(nextStatus) ? new Date() : null;
};

// GET: Get a single opportunity by ID
export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const { id } = await params;
    // Fetch the opportunity with its prospect and comments
    const opportunity = await prisma.opportunity.findUnique({
      where: { id },
      include: {
        prospect: {
          include: {
            leadSource: true,
            createdByAgent: { omit: AGENT_SECRET_FIELDS },
            assignedAgent: { omit: AGENT_SECRET_FIELDS },
            comments: {
              include: {
                user: { omit: USER_SECRET_FIELDS },
                agent: { omit: AGENT_SECRET_FIELDS },
              },
              orderBy: { createdAt: "desc" },
            },
          },
        },
        comments: {
          include: {
            user: { omit: USER_SECRET_FIELDS },
            agent: { omit: AGENT_SECRET_FIELDS },
          },
          orderBy: { createdAt: "desc" },
        },
      },
    });
    if (!opportunity) {
      return NextResponse.json(
        { error: "Opportunity not found" },
        { status: 404 },
      );
    }
    // Merge comments from prospect and opportunity, sort by createdAt desc
    const prospectComments = opportunity.prospect?.comments || [];
    const opportunityComments = opportunity.comments || [];
    const allComments = [...prospectComments, ...opportunityComments].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    // Return opportunity with merged comments
    return NextResponse.json({
      opportunity: {
        ...withEffectiveAmount(opportunity),
        comments: allComments,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to fetch opportunity" },
      { status: 500 },
    );
  }
}

// PUT: Update an opportunity by ID
export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const { id } = await params;
    const body = await req.json();
    const { name, phoneNumber, description, amount, nextFollowUp, status } =
      body;
    const currentAdmin = await getCurrentAdmin(req);
    if (!currentAdmin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const before = await prisma.opportunity.findFirst({ where: { id } });
    if (!before) {
      return NextResponse.json(
        { error: "Opportunity not found" },
        { status: 404 },
      );
    }

    const actor = actorFromAdmin(currentAdmin);
    const patch = {
      name,
      phoneNumber,
      description,
      amount,
      nextFollowUp: nextFollowUp ? new Date(nextFollowUp) : undefined,
      status,
      closedAt: closedAtFor(status, before.status),
    };

    const opportunity = await withActor(actor, () =>
      prisma.opportunity.update({ where: { id }, data: patch })
    );

    await recordUpdateAudit({
      entityType: "Opportunity",
      entityId: id,
      entityName: opportunity.name,
      changedFields: changedFields(before, patch),
      actor,
      req,
    });

    return NextResponse.json({ opportunity });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to update opportunity" },
      { status: 500 },
    );
  }
}

// DELETE: Delete an opportunity by ID
// POST: Add a comment to an opportunity

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await params;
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
    const created = await prisma.comment.create({
      data: {
        content,
        attachmentName,
        attachmentUrl,
        attachmentSize,
        attachmentType,
        ...(attachments && Array.isArray(attachments) && attachments.length > 0
          ? { attachments }
          : {}),
        authorId: admin.id,
        authorType: "ADMIN",
        opportunityId: id,
      },
    });
    // Fetch the comment with admin/user relation for display
    const comment = await prisma.comment.findUnique({
      where: { id: created.id },
      include: {
        agent: { omit: AGENT_SECRET_FIELDS },
        user: { omit: USER_SECRET_FIELDS },
      },
    });
    return NextResponse.json({ comment });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to add comment", details: error },
      { status: 500 },
    );
  }
}
export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const currentAdmin = await getCurrentAdmin(req);
    if (!currentAdmin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    const existing = await prisma.opportunity.findFirst({
      where: { id },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Opportunity not found" },
        { status: 404 },
      );
    }

    const actor = actorFromAdmin(currentAdmin);

    await prisma.opportunity.update({
      where: { id },
      data: softDeleteData(actor),
    });

    await recordDeletionAudit({
      entityType: "Opportunity",
      entityId: id,
      entityName: existing.name,
      actor,
      req,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to delete opportunity" },
      { status: 500 },
    );
  }
}
