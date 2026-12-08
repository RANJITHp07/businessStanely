"use client"

import { useEffect, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { ArrowLeft, ChevronLeft, ChevronRight, Loader2, Search } from "lucide-react"
import { fetchWithAuth } from "@/lib/fetchWithAuth"
import { istDateKey } from "@/lib/dailyTrack"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { TrackerDatePicker } from "./_components/TrackerDatePicker"
import { AgentTasks } from "./_components/AgentTasks"

interface AgentRow {
    id: string
    name: string
    email: string
    tracked: number
    inProgress: number
    retainershipTracked: number
    retainershipInProgress: number
}

interface DailyTrackerResponse {
    date: string
    agents: AgentRow[]
    totalTracked: number
    totalInProgress: number
    totalRetainershipTracked: number
    totalRetainershipInProgress: number
}

const totalOf = (a: AgentRow) => a.inProgress + a.retainershipInProgress
const doneOf = (a: AgentRow) => a.tracked + a.retainershipTracked

function shiftDay(dateKey: string, days: number) {
    const d = new Date(`${dateKey}T00:00:00Z`)
    d.setUTCDate(d.getUTCDate() + days)
    return d.toISOString().slice(0, 10)
}

function Stat({ label, value, className }: { label: string; value: string | number; className?: string }) {
    return (
        <Card className="gap-1 p-4">
            <p className="text-xs sm:text-sm text-muted-foreground">{label}</p>
            <p className={cn("text-2xl sm:text-3xl font-bold tabular-nums", className)}>{value}</p>
        </Card>
    )
}

export default function DailyTrackerPage() {
    const router = useRouter()
    const searchParams = useSearchParams()
    const today = istDateKey()
    const date = searchParams.get("date") || today
    const agentParam = searchParams.get("agent")
    const [data, setData] = useState<DailyTrackerResponse | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [search, setSearch] = useState("")
    const [filter, setFilter] = useState<"all" | "pending" | "done">("all")

    useEffect(() => {
        let cancelled = false
        setData(null)
        setError(null)
        fetchWithAuth(`/api/daily-tracker?date=${encodeURIComponent(date)}`)
            .then(async (res) => {
                const body = await res.json()
                if (!res.ok) throw new Error(body.error || "Failed to load day tracker")
                if (!cancelled) setData(body)
            })
            .catch((e) => {
                if (!cancelled) setError(e instanceof Error ? e.message : "Failed to load day tracker")
            })
        return () => {
            cancelled = true
        }
    }, [date])

    const open = (nextDate: string, agentId: string | null) =>
        router.replace(`/daily-tracker?date=${nextDate}${agentId ? `&agent=${agentId}` : ""}`, { scroll: false })

    const agents = data?.agents ?? []
    const total = data ? data.totalInProgress + data.totalRetainershipInProgress : 0
    const done = data ? data.totalTracked + data.totalRetainershipTracked : 0
    const query = search.trim().toLowerCase()
    const visible = agents.filter((a) => {
        const complete = doneOf(a) === totalOf(a)
        if (filter !== "all" && complete !== (filter === "done")) return false
        return !query || a.name.toLowerCase().includes(query) || a.email.toLowerCase().includes(query)
    })
    // Wide screens always show someone; the API lists the most behind first.
    const selectedId = agentParam ?? visible[0]?.id ?? null

    return (
        <div className="w-full container mx-auto px-3 sm:px-4 md:px-6 py-4 md:py-6 max-w-7xl space-y-4">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <h1 className="text-2xl sm:text-3xl font-bold">Day Tracker</h1>
                <div className="flex items-center gap-2">
                    <Button variant="outline" size="icon" aria-label="Previous day" onClick={() => open(shiftDay(date, -1), agentParam)}>
                        <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <div className="w-44">
                        <TrackerDatePicker value={date} onChange={(value) => open(value, agentParam)} />
                    </div>
                    <Button variant="outline" size="icon" aria-label="Next day" disabled={date >= today} onClick={() => open(shiftDay(date, 1), agentParam)}>
                        <ChevronRight className="h-4 w-4" />
                    </Button>
                    <Button variant="outline" disabled={date === today} onClick={() => open(today, agentParam)}>
                        Today
                    </Button>
                </div>
            </div>

            {error ? (
                <p className="py-12 text-center text-red-600">{error}</p>
            ) : !data ? (
                <div className="flex items-center justify-center py-12 text-muted-foreground">
                    <Loader2 className="mr-2 h-6 w-6 animate-spin" /> Loading...
                </div>
            ) : (
                <>
                    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                        <Stat label="Completion" value={total ? `${Math.round((done / total) * 100)}%` : "-"} />
                        <Stat label="Tasks tracked" value={`${done}/${total}`} className="text-green-700" />
                        <Stat label="Tasks pending" value={total - done} className="text-red-700" />
                        <Stat label="Agents behind" value={`${agents.filter((a) => doneOf(a) < totalOf(a)).length}/${agents.length}`} />
                    </div>

                    <div className="grid items-start gap-4 lg:grid-cols-[340px_1fr]">
                        <Card className={cn("gap-0 overflow-hidden p-0", agentParam && "hidden lg:flex")}>
                            <div className="space-y-3 border-b p-3">
                                <div className="relative">
                                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                                    <Input
                                        aria-label="Search agents"
                                        placeholder="Search agents..."
                                        className="pl-9"
                                        value={search}
                                        onChange={(e) => setSearch(e.target.value)}
                                    />
                                </div>
                                <Tabs value={filter} onValueChange={(v) => setFilter(v as typeof filter)}>
                                    <TabsList className="grid w-full grid-cols-3">
                                        <TabsTrigger value="all">All</TabsTrigger>
                                        <TabsTrigger value="pending">Pending</TabsTrigger>
                                        <TabsTrigger value="done">Done</TabsTrigger>
                                    </TabsList>
                                </Tabs>
                            </div>
                            {visible.length === 0 ? (
                                <p className="py-8 text-center text-sm text-muted-foreground">No agents to show.</p>
                            ) : (
                                <ul className="max-h-[70vh] divide-y overflow-y-auto">
                                    {visible.map((a) => {
                                        const pending = totalOf(a) - doneOf(a)
                                        return (
                                            <li key={a.id}>
                                                <button
                                                    type="button"
                                                    aria-current={a.id === selectedId}
                                                    onClick={() => open(date, a.id)}
                                                    className={cn(
                                                        "w-full cursor-pointer border-l-4 border-transparent p-3 text-left hover:bg-muted/50",
                                                        a.id === selectedId && "border-[#003459] bg-muted",
                                                    )}
                                                >
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="truncate text-sm font-medium">{a.name}</span>
                                                        <span className={cn("shrink-0 text-xs font-medium", pending ? "text-red-700" : "text-green-700")}>
                                                            {pending ? `${pending} pending` : "All done"}
                                                        </span>
                                                    </div>
                                                    <div className="mt-2 flex items-center gap-2">
                                                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-red-100">
                                                            <div className="h-full bg-green-600" style={{ width: `${(doneOf(a) / totalOf(a)) * 100}%` }} />
                                                        </div>
                                                        <span className="text-xs tabular-nums text-muted-foreground">
                                                            {doneOf(a)}/{totalOf(a)}
                                                        </span>
                                                    </div>
                                                </button>
                                            </li>
                                        )
                                    })}
                                </ul>
                            )}
                        </Card>

                        <div className={cn("min-w-0 space-y-2", !agentParam && "hidden lg:block")}>
                            <Button variant="ghost" className="px-0 lg:hidden" onClick={() => open(date, null)}>
                                <ArrowLeft className="mr-2 h-4 w-4" /> All agents
                            </Button>
                            <Card className="gap-0 p-0">
                                {selectedId ? (
                                    <AgentTasks key={`${selectedId}:${date}`} agentId={selectedId} date={date} />
                                ) : (
                                    <p className="py-12 text-center text-sm text-muted-foreground">
                                        No tasks need a day track for this date.
                                    </p>
                                )}
                            </Card>
                        </div>
                    </div>
                </>
            )}
        </div>
    )
}
