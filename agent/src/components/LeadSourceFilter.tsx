"use client"
import { useEffect, useState } from "react"
import { Filter, X } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Label } from "@/components/ui/label"

const NO_SOURCE = "none"

/** An empty selection means every source. */
export function matchesLeadSource(selected: string[], leadSourceId?: string | null) {
    return selected.length === 0 || selected.includes(leadSourceId || NO_SOURCE)
}

export default function LeadSourceFilter({ value, onChange }: { value: string[]; onChange: (value: string[]) => void }) {
    const [sources, setSources] = useState<{ id: string; name: string }[]>([])

    useEffect(() => {
        fetch("/api/lead_source")
            .then((res) => res.json())
            .then((data) => setSources(Array.isArray(data) ? data : []))
            .catch(() => setSources([]))
    }, [])

    const options = [{ id: NO_SOURCE, name: "No Source" }, ...sources]
    const toggle = (id: string) =>
        onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id])

    return (
        <div className="space-y-2">
            <Label>Lead Source</Label>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="outline" className="w-full justify-between bg-transparent">
                        {value.length ? `${value.length} selected` : "All Sources"}
                        <Filter className="ml-2 h-4 w-4 opacity-60" />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-56">
                    <DropdownMenuLabel>Filter by lead source</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuCheckboxItem checked={value.length === 0} onCheckedChange={() => onChange([])}>
                        All Sources
                    </DropdownMenuCheckboxItem>
                    <DropdownMenuSeparator />
                    {options.map((source) => (
                        <DropdownMenuCheckboxItem
                            key={source.id}
                            checked={value.includes(source.id)}
                            onCheckedChange={() => toggle(source.id)}
                            // Keep the menu open so several can be ticked in one go.
                            onSelect={(e) => e.preventDefault()}
                        >
                            {source.name}
                        </DropdownMenuCheckboxItem>
                    ))}
                </DropdownMenuContent>
            </DropdownMenu>

            {value.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-2 justify-end">
                    {value.map((id) => {
                        const name = options.find((o) => o.id === id)?.name
                        if (!name) return null
                        return (
                            <Badge key={id} variant="secondary" className="px-2 py-1">
                                <span>{name}</span>
                                <button
                                    type="button"
                                    aria-label={`Remove ${name}`}
                                    className="ml-1 inline-flex h-4 w-4 items-center justify-center rounded hover:bg-muted/70"
                                    onClick={() => toggle(id)}
                                >
                                    <X className="h-3 w-3" />
                                </button>
                            </Badge>
                        )
                    })}
                </div>
            )}
        </div>
    )
}
