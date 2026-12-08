"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ExternalLink, Loader2 } from "lucide-react"
import { fetchWithAuth } from "@/lib/fetchWithAuth"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"

interface TrackerTask {
    id: string
    title: string
    dueDate: string | null
    clientName: string
    isRetainership: boolean
    note?: { content: string; updatedAt: string }
    lastTrackedAt?: string | null
}

interface AgentTasksResponse {
    agent: { id: string; name: string; email: string }
    completed: TrackerTask[]
    notCompleted: TrackerTask[]
}

type Status = "pending" | "done"
type Kind = "all" | "normal" | "retainership"

const IST = "Asia/Kolkata"

function formatDay(value: string) {
    return new Date(value).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: IST })
}

function formatTime(value: string) {
    return new Date(value).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: IST })
}

function TaskItem({ task }: { task: TrackerTask }) {
    return (
        <li className="p-4">
            <Link
                href={`/task/${task.id}`}
                target="_blank"
                className="group inline-flex items-start gap-2 font-medium hover:underline"
            >
                <span className="break-words">{task.title}</span>
                <ExternalLink className="mt-1 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            </Link>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                {task.clientName && <span>{task.clientName}</span>}
                {task.dueDate && <span>Due {formatDay(task.dueDate)}</span>}
                {task.isRetainership && <Badge variant="outline">Retainership</Badge>}
            </div>
            {task.note ? (
                <div className="mt-3 rounded-md border-l-4 border-green-600 bg-green-50 p-3 text-sm text-green-950">
                    <p className="whitespace-pre-wrap break-words">{task.note.content}</p>
                    <p className="mt-1 text-xs text-green-800">Updated at {formatTime(task.note.updatedAt)}</p>
                </div>
            ) : (
                <p className="mt-2 text-xs font-medium text-red-700">
                    No day track. {task.lastTrackedAt ? `Last one on ${formatDay(task.lastTrackedAt)}.` : "Never tracked."}
                </p>
            )}
        </li>
    )
}

/** One agent's day track for `date`: what is missing and what was written. */
export function AgentTasks({ agentId, date }: { agentId: string; date: string }) {
    const [data, setData] = useState<AgentTasksResponse | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [status, setStatus] = useState<Status>("pending")
    const [kind, setKind] = useState<Kind>("all")

    useEffect(() => {
        let cancelled = false
        setData(null)
        setError(null)
        fetchWithAuth(`/api/daily-tracker/${agentId}?date=${encodeURIComponent(date)}`)
            .then(async (res) => {
                const body = await res.json()
                if (!res.ok) throw new Error(body.error || "Failed to load tasks")
                if (cancelled) return
                setData(body)
                // Open on whichever list has something to read.
                setStatus(body.notCompleted.length ? "pending" : "done")
            })
            .catch((e) => {
                if (!cancelled) setError(e instanceof Error ? e.message : "Failed to load tasks")
            })
        return () => {
            cancelled = true
        }
    }, [agentId, date])

    if (error) return <p className="py-12 text-center text-sm text-red-600">{error}</p>
    if (!data) {
        return (
            <div className="flex items-center justify-center py-12 text-muted-foreground">
                <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading...
            </div>
        )
    }

    const ofKind = (tasks: TrackerTask[]) =>
        kind === "all" ? tasks : tasks.filter((t) => t.isRetainership === (kind === "retainership"))
    const pending = ofKind(data.notCompleted)
    const done = ofKind(data.completed)
    const tasks = status === "pending" ? pending : done

    return (
        <div>
            <div className="border-b p-4">
                <h2 className="text-lg font-semibold break-words">{data.agent.name}</h2>
                <p className="text-sm text-muted-foreground break-all">{data.agent.email}</p>
                <div className="mt-3 flex flex-wrap justify-between gap-2">
                    <Tabs value={status} onValueChange={(v) => setStatus(v as Status)}>
                        <TabsList>
                            <TabsTrigger value="pending">Pending ({pending.length})</TabsTrigger>
                            <TabsTrigger value="done">Done ({done.length})</TabsTrigger>
                        </TabsList>
                    </Tabs>
                    <Tabs value={kind} onValueChange={(v) => setKind(v as Kind)}>
                        <TabsList>
                            <TabsTrigger value="all">All</TabsTrigger>
                            <TabsTrigger value="normal">Normal</TabsTrigger>
                            <TabsTrigger value="retainership">Retainership</TabsTrigger>
                        </TabsList>
                    </Tabs>
                </div>
            </div>
            {tasks.length === 0 ? (
                <p className="py-12 text-center text-sm text-muted-foreground">
                    {status === "pending" ? "Nothing pending." : "No day tracks written."}
                </p>
            ) : (
                <ul className="divide-y">
                    {tasks.map((task) => (
                        <TaskItem key={task.id} task={task} />
                    ))}
                </ul>
            )}
        </div>
    )
}
