"use client"
import { useEffect, useState } from "react"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

export function matchesLeadSource(filter: string, leadSourceId?: string | null) {
    if (filter === "all") return true
    if (filter === "none") return !leadSourceId
    return leadSourceId === filter
}

export default function LeadSourceFilter({ value, onChange }: { value: string; onChange: (value: string) => void }) {
    const [sources, setSources] = useState<{ id: string; name: string }[]>([])

    useEffect(() => {
        fetch("/api/lead_source")
            .then((res) => res.json())
            .then((data) => setSources(Array.isArray(data) ? data : []))
            .catch(() => setSources([]))
    }, [])

    return (
        <div className="space-y-2">
            <Label>Lead Source</Label>
            <Select value={value} onValueChange={onChange}>
                <SelectTrigger className="w-full bg-transparent">
                    <SelectValue placeholder="All Sources" />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="all">All Sources</SelectItem>
                    <SelectItem value="none">No Source</SelectItem>
                    {sources.map((source) => (
                        <SelectItem key={source.id} value={source.id}>{source.name}</SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </div>
    )
}
