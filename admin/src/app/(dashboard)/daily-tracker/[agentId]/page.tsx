import { redirect } from "next/navigation"

/** Agent details now open beside the list; keep old links working. */
export default async function AgentDailyTrackerPage({
    params,
    searchParams,
}: {
    params: Promise<{ agentId: string }>
    searchParams: Promise<{ date?: string }>
}) {
    const [{ agentId }, { date }] = await Promise.all([params, searchParams])
    const query = new URLSearchParams({ agent: agentId, ...(date ? { date } : {}) })
    redirect(`/daily-tracker?${query}`)
}
