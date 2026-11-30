import prisma from "@/lib/prisma";

/**
 * Opportunities converted before their amount was copied across, or edited only
 * through the lead form, hold no amount of their own. The lead's amount is the
 * one the user entered, so show and total that instead of zero.
 */
export function withEffectiveAmount<
  T extends { amount: number | null; prospect?: { amount: number | null } | null },
>(opportunity: T): T {
  return {
    ...opportunity,
    amount: opportunity.amount || opportunity.prospect?.amount || opportunity.amount,
  };
}

/**
 * Carries an amount edited on the lead form over to its opportunity. A lead
 * with several opportunities is left alone: there is no telling which was meant.
 */
export async function syncOpportunityAmount(
  prospectId: string,
  previous: number | null | undefined,
  next: number | null | undefined,
) {
  if (next === null || next === undefined || !Number.isFinite(next)) return;
  if (next === previous) return;

  const linked = await prisma.opportunity.findMany({
    where: { prospectId },
    select: { id: true },
    take: 2,
  });
  if (linked.length !== 1) return;

  await prisma.opportunity.update({
    where: { id: linked[0].id },
    data: { amount: next },
  });
}
