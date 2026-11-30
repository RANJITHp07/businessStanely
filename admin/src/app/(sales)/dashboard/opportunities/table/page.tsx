"use client"
import LeadSourceFilter, { matchesLeadSource } from "@/components/LeadSourceFilter"
import { prospectCreatorName } from "@/lib/prospectCreator"
import { useState, useEffect } from "react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar as CalendarComponent } from "@/components/ui/calendar"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import BulkTransferDialog from "@/components/BulkTransferDialog"
import {
    Loader2,
    Plus,
    MoreHorizontal,
    Edit,
    Trash2,
    Eye,
    ChevronLeft,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
    Calendar,
    Search,
    Filter,
    X,
    CalendarIcon,
    ArrowLeftRight,
} from "lucide-react"
import { useRouter, useSearchParams } from "next/navigation"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
    DropdownMenuCheckboxItem,
} from "@/components/ui/dropdown-menu"
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

import { toast } from "react-toastify"
import { cn } from "@/lib/utils"
import { useTablePage } from "@/hooks/useTablePage"
import { hasStoredFilter, useStoredFilter } from "@/hooks/useStoredFilter"
import { useRowSelection } from "@/hooks/useRowSelection"

type OpportunityRow = {
    id: string
    name: string
    phoneNumber?: string
    amount?: number | null
    description?: string
    nextFollowUp?: string
    status: string
    closedAt?: string | null
    updatedAt?: string
    comments?: { authorId?: string; createdAt: string }[]
    prospect?: {
        id?: string
        name?: string
        assignedAgentId?: string
        leadSourceId?: string | null
        assignedAgent?: { name?: string }
        createdByAgent?: { name?: string }
    }
}

const statuses = ["Proposal Issued", "Closed as Won", "Closed as Loss", "New Opportunity"]
const engagementStatuses = ["Follow Up", "Missed Out"]

const isClosedStatus = (status: string) => status === "Closed as Won" || status === "Closed as Loss"

/** Local YYYY-MM-DD of the day the opportunity was closed, or null if open. */
const closedDay = (row: { status: string; closedAt?: string | null; updatedAt?: string }) => {
    if (!isClosedStatus(row.status)) return null
    // Rows closed before closedAt existed fall back to their last update.
    const raw = row.closedAt || row.updatedAt
    if (!raw) return null
    const d = new Date(raw)
    if (Number.isNaN(d.getTime())) return null
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

export default function ProspectsTable() {
    const router = useRouter()
    const searchParams = useSearchParams()
    const [prospects, setProspects] = useState<OpportunityRow[]>([])
    const [loading, setLoading] = useState(true)
    // Filters are remembered per URL, so each "View more" entry keeps its own.
    const filterKey = `admin-opportunities-table?${searchParams?.toString() ?? ""}`
    const [searchTerm, setSearchTerm] = useStoredFilter(`${filterKey}:search`, "")
    const [selectedStatuses, setSelectedStatuses] = useStoredFilter<string[]>(`${filterKey}:status`, [])
    const [sourceFilter, setSourceFilter] = useStoredFilter<string[]>(`${filterKey}:sources`, [])
    const [selectedEngagementStatus, setSelectedEngagementStatus] = useStoredFilter<string[]>(`${filterKey}:engagement`, [])
    const { currentPage, setCurrentPage, itemsPerPage, setItemsPerPage, clampToTotalPages } =
        useTablePage("admin-sales-dashboard-opportunities-table-page")
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [sourceToDelete, setSourceToDelete] = useState<OpportunityRow | null>(null)
    const [dateType, setDateType] = useState<string>("")
    const [startDate, setStartDate] = useState("")
    const [endDate, setEndDate] = useState("")
    // Closed-date range (YYYY-MM-DD) for Closed as Won / Closed as Loss rows.
    const [closedFrom, setClosedFrom] = useStoredFilter(`${filterKey}:closedFrom`, "")
    const [closedTo, setClosedTo] = useStoredFilter(`${filterKey}:closedTo`, "")
    const [assigneeFilter, setAssigneeFilter] = useStoredFilter<string>(`${filterKey}:assignee`, "all")
    const [transferOpen, setTransferOpen] = useState(false)
    const [refreshKey, setRefreshKey] = useState(0)
    const { selected, toggle, toggleMany, selectAll, clear: clearSelection } = useRowSelection()

    // Delete handler
    const handleDelete = async (id: string) => {
        setDeletingId(id);
        try {
            const res = await fetch(`/api/opportunities/${id}`, { method: "DELETE" });
            if (res.ok) {
                setProspects((prev) => prev.filter((p) => p.id !== id));
                toast.success("Successfully deleted")
            } else {
                toast.error("Failed to delete opportunity.");
            }
        } catch {
            toast.error("Failed to delete opportunity.");
        } finally {
            setDeletingId(null);
        }
    };

    useEffect(() => {
        const statusParam = searchParams?.get("status")
        const engagementStatusParam = searchParams?.get("engagementStatus")
        const assignedId = searchParams?.get("assignedId")
        // A saved choice wins over the URL, or coming back would undo it.
        if (statusParam && !hasStoredFilter(`${filterKey}:status`)) {
            setSelectedStatuses([statusParam])
        }
        if (engagementStatusParam && !hasStoredFilter(`${filterKey}:engagement`)) {
            setSelectedEngagementStatus([engagementStatusParam])
        }

        setLoading(true);
        fetch(`/api/opportunities?assignedAgentId=${assignedId || ""}`)
            .then(res => res.json())
            .then(data => {
                if (data.opportunities) {
                    setProspects(data.opportunities);
                } else {
                    setProspects([]);
                }
                setLoading(false);
            })
            .catch(() => {
                setProspects([]);
                setLoading(false);
            });
    }, [searchParams, refreshKey, filterKey, setSelectedStatuses, setSelectedEngagementStatus])

    const assigneeOptions = Array.from(
        new Map(
            prospects
                .filter((p) => p.prospect?.assignedAgentId)
                .map((p) => [p.prospect!.assignedAgentId!, p.prospect?.assignedAgent?.name || "Unknown"])
        )
    ).sort((a, b) => a[1].localeCompare(b[1]))



    const filteredProspects = prospects.filter((prospect) => {
        const matchesSearch =
            (prospect.name ?? "").toLowerCase().includes(searchTerm.toLowerCase()) ||
            (prospect.phoneNumber ?? "").toLowerCase().includes(searchTerm.toLowerCase()) ||
            (prospect.description ?? "").toLowerCase().includes(searchTerm.toLowerCase());
        const matchesStatus = selectedStatuses.length === 0 || selectedStatuses.includes(prospect.status);

        let engagementStatus: "To Be Contacted" | "Follow Up" | "Missed Out" = "To Be Contacted";

        const assignedAgentComments = (Array.isArray(prospect?.comments) ? prospect.comments : [])
            .filter((c: { authorId?: string }) => c.authorId === prospect.prospect?.assignedAgentId);

        if (prospect.status == "Proposal Issued") {
            if (assignedAgentComments.length === 0 && prospect.nextFollowUp) {
                engagementStatus = "Follow Up";
            } else if (prospect.nextFollowUp) {
                const lastCommentDate = assignedAgentComments
                    .map((c: { createdAt: string }) => new Date(c.createdAt))
                    .sort((a: Date, b: Date) => b.getTime() - a.getTime())[0];

                const followUpDate = new Date(prospect.nextFollowUp);

                engagementStatus = (followUpDate > lastCommentDate) ? "Follow Up" : "Missed Out";
            }
        }

        const matchesEngagement =
            selectedEngagementStatus.length === 0 ||
            selectedEngagementStatus.includes(engagementStatus);

        const assignedAgentId = prospect.prospect?.assignedAgentId
        const matchesAssignee =
            assigneeFilter === "all" ||
            (assigneeFilter === "unassigned" ? !assignedAgentId : assignedAgentId === assigneeFilter);

        // With a closed-date range set, only closed rows inside it are shown.
        let matchesClosedDate = true
        if (closedFrom || closedTo) {
            const day = closedDay(prospect)
            matchesClosedDate =
                !!day && (!closedFrom || day >= closedFrom) && (!closedTo || day <= closedTo)
        }

        return matchesSearch && matchesStatus && matchesEngagement && matchesAssignee && matchesClosedDate && matchesLeadSource(sourceFilter, prospect.prospect?.leadSourceId);
    });

    const resetFilters = () => {
        setSourceFilter([])
        setSearchTerm("")
        setSelectedStatuses([])
        setSelectedEngagementStatus([])
        setAssigneeFilter("all")
        setClosedFrom("")
        setClosedTo("")
        setCurrentPage(1)
    }

    // A selection hidden by a new filter would still be transferred, so any
    // filter change starts the selection over.
    useEffect(() => {
        clearSelection()
    }, [searchTerm, selectedStatuses, selectedEngagementStatus, assigneeFilter, sourceFilter, closedFrom, closedTo, clearSelection])

    const filteredIds = filteredProspects.map((p) => p.id)
    const selectedOpportunities = filteredProspects.filter((p) => selected.has(p.id))

    const filteredAmount = filteredProspects.reduce(
        (sum: number, opportunity: any) => sum + (Number(opportunity.amount) || 0),
        0,
    )
    const totalPages = Math.ceil(filteredProspects.length / itemsPerPage)

    useEffect(() => {
        clampToTotalPages(totalPages)
    }, [totalPages, clampToTotalPages])
    const startIndex = (currentPage - 1) * itemsPerPage
    const endIndex = startIndex + itemsPerPage
    const currentProspects = filteredProspects.slice(startIndex, endIndex)
    const pageIds = currentProspects.map((p) => p.id)
    const pageSelectedCount = pageIds.filter((id) => selected.has(id)).length

    const formatDate = (dateString: string | undefined) => {
        if (!dateString) return "N/A"
        return new Date(dateString).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
        })
    }

    const resetFilter = () => {
        setSourceFilter([])
        setSearchTerm("")
        setSelectedStatuses([])
    }

    return (
        <div className="container mx-auto p-6 max-w-7xl">
            <div className="mb-8">
                <div className="flex flex-col md:flex-row justify-between md:items-center mb-6 md:mb-4">
                    <div>
                        <h1 className="text-3xl font-bold">Opportunity Management</h1>
                        <p className="text-muted-foreground mt-2">Manage and track all opportunities</p>
                    </div>
                </div>

                <Card>
                    {loading ? (
                        <CardContent>
                            <div className="h-[200px] w-full bg-gray-200 rounded-2xl mb-4"></div>
                            <div className="flex justify-between gap-4">
                                <div className="h-5 w-1/2 bg-gray-200 rounded-xl mb-3"></div>
                                <div className="h-5 w-1/2 bg-gray-200 rounded-xl mb-3"></div>
                            </div>
                        </CardContent>
                    ) : (
                        <>
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <Filter className="h-5 w-5" />
                                    Filters & Search
                                </CardTitle>
                                <CardDescription>Filter and search through your prospects</CardDescription>
                            </CardHeader>

                            <CardContent className="space-y-4">
                                <div className="flex items-center gap-4">
                                    <div className="flex-1">
                                        <Label htmlFor="search">Search Opportunities</Label>
                                        <div className="relative my-2">
                                            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                                            <Input
                                                id="search"
                                                placeholder="Search by name, phone number, or description..."
                                                value={searchTerm}
                                                onChange={(e) => setSearchTerm(e.target.value)}
                                                className="pl-10"
                                            />
                                        </div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    <div className="space-y-2">
                                        <Label>Status</Label>
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button variant="outline" className="w-full justify-between bg-transparent">
                                                    {selectedStatuses.length ? `${selectedStatuses.length} selected` : "All Status"}
                                                    <Filter className="ml-2 h-4 w-4 opacity-60" />
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent className="w-56">
                                                <DropdownMenuLabel>Filter by status</DropdownMenuLabel>
                                                <DropdownMenuSeparator />
                                                <DropdownMenuCheckboxItem
                                                    checked={selectedStatuses.length === 0}
                                                    onCheckedChange={(checked) => {
                                                        if (checked) setSelectedStatuses([])
                                                    }}
                                                >
                                                    All Status
                                                </DropdownMenuCheckboxItem>
                                                <DropdownMenuSeparator />
                                                {statuses.map((status) => (
                                                    <DropdownMenuCheckboxItem
                                                        key={status}
                                                        checked={selectedStatuses.includes(status)}
                                                        onCheckedChange={() => {
                                                            const newStatuses = selectedStatuses.includes(status)
                                                                ? selectedStatuses.filter((s) => s !== status)
                                                                : [...selectedStatuses, status]
                                                            setSelectedStatuses(newStatuses)
                                                        }}
                                                    >
                                                        {status}
                                                    </DropdownMenuCheckboxItem>
                                                ))}
                                            </DropdownMenuContent>
                                        </DropdownMenu>

                                        {selectedStatuses.length > 0 && (
                                            <div className="flex flex-wrap gap-2 pt-2 justify-end">
                                                {selectedStatuses.map((status) => (
                                                    <Badge key={status} variant="secondary" className="px-2 py-1">
                                                        <span>{status}</span>
                                                        <button
                                                            type="button"
                                                            aria-label={`Remove ${status}`}
                                                            className="ml-1 inline-flex h-4 w-4 items-center justify-center rounded hover:bg-muted/70"
                                                            onClick={() => {
                                                                const newStatuses = selectedStatuses.filter((s) => s !== status)
                                                                setSelectedStatuses(newStatuses)
                                                            }}
                                                        >
                                                            <X className="h-3 w-3" />
                                                        </button>
                                                    </Badge>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    <div className="space-y-2">
                                        <Label>Engagement Status</Label>
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button variant="outline" className="w-full justify-between bg-transparent">
                                                    {selectedEngagementStatus.length
                                                        ? `${selectedEngagementStatus.length} selected`
                                                        : "All Status"}
                                                    <Filter className="ml-2 h-4 w-4 opacity-60" />
                                                </Button>
                                            </DropdownMenuTrigger>

                                            <DropdownMenuContent className="w-56">
                                                <DropdownMenuLabel>Filter by status</DropdownMenuLabel>
                                                <DropdownMenuSeparator />

                                                {/* All Status Option */}
                                                <DropdownMenuCheckboxItem
                                                    checked={selectedEngagementStatus.length === 0}
                                                    onCheckedChange={(checked) => {
                                                        if (checked) setSelectedEngagementStatus([]);
                                                    }}
                                                >
                                                    All Status
                                                </DropdownMenuCheckboxItem>

                                                <DropdownMenuSeparator />

                                                {/* Individual Status Options */}
                                                {engagementStatuses.map((status) => (
                                                    <DropdownMenuCheckboxItem
                                                        key={status}
                                                        checked={selectedEngagementStatus.includes(status)}
                                                        onCheckedChange={() => {
                                                            const newStatuses = selectedEngagementStatus.includes(status)
                                                                ? selectedEngagementStatus.filter((s) => s !== status)
                                                                : [...selectedEngagementStatus, status];
                                                            setSelectedEngagementStatus(newStatuses);
                                                        }}
                                                    >
                                                        {status}
                                                    </DropdownMenuCheckboxItem>
                                                ))}
                                            </DropdownMenuContent>
                                        </DropdownMenu>

                                        {/* Selected Status Badges */}
                                        {selectedEngagementStatus.length > 0 && (
                                            <div className="flex flex-wrap gap-2 pt-2 justify-end">
                                                {selectedEngagementStatus.map((status) => (
                                                    <Badge key={status} variant="secondary" className="px-2 py-1">
                                                        <span>{status}</span>
                                                        <button
                                                            type="button"
                                                            aria-label={`Remove ${status}`}
                                                            className="ml-1 inline-flex h-4 w-4 items-center justify-center rounded hover:bg-muted/70"
                                                            onClick={() => {
                                                                const newStatuses = selectedEngagementStatus.filter((s) => s !== status);
                                                                setSelectedEngagementStatus(newStatuses);
                                                            }}
                                                        >
                                                            <X className="h-3 w-3" />
                                                        </button>
                                                    </Badge>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    <div className="space-y-2">
                                        <Label>Assigned To</Label>
                                        <Select value={assigneeFilter} onValueChange={setAssigneeFilter}>
                                            <SelectTrigger className="w-full bg-transparent">
                                                <SelectValue placeholder="All Advisors" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="all">All Advisors</SelectItem>
                                                <SelectItem value="unassigned">Unassigned</SelectItem>
                                                {assigneeOptions.map(([id, name]) => (
                                                    <SelectItem key={id} value={id}>{name}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>

                                    <LeadSourceFilter value={sourceFilter} onChange={setSourceFilter} />

                                    {/* <div className="space-y-2">
                                        <Label >Date Type</Label>
                                        <Select value={dateType} onValueChange={(value: any) => setDateType(value)}>
                                            <SelectTrigger className="bg-white w-full">
                                                <SelectValue placeholder={"Enter the date type"} />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="followup">Follow-up Date</SelectItem>
                                                <SelectItem value="created">Created Date</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div> */}
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    {/* Closed date range (Closed as Won / Closed as Loss) */}
                                    <div className="space-y-2">
                                        <Label htmlFor="closed-from" className="text-sm font-medium">Closed From</Label>
                                        <Input
                                            id="closed-from"
                                            type="date"
                                            className="bg-white"
                                            value={closedFrom}
                                            max={closedTo || undefined}
                                            onChange={(e) => {
                                                setClosedFrom(e.target.value)
                                                setCurrentPage(1)
                                            }}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="closed-to" className="text-sm font-medium">Closed To</Label>
                                        <Input
                                            id="closed-to"
                                            type="date"
                                            className="bg-white"
                                            value={closedTo}
                                            min={closedFrom || undefined}
                                            onChange={(e) => {
                                                setClosedTo(e.target.value)
                                                setCurrentPage(1)
                                            }}
                                        />
                                    </div>

                                    {/* Reset Filters */}
                                    <div className="flex items-end">
                                        <Button
                                            variant="outline"
                                            className="w-full gap-2 bg-white hover:bg-slate-50"
                                            onClick={resetFilters}
                                        >
                                            <X className="h-4 w-4" />
                                            Reset Filters
                                        </Button>
                                    </div>
                                </div>

                            </CardContent>
                        </>
                    )}
                </Card>
            </div>

            <Card>
                <CardHeader className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <CardTitle className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <span>Opportunities ({filteredProspects.length})</span>
                        {/* Sum of the amounts in the current filter, e.g. how much the
                            Missed Out opportunities are worth. Blank amounts count as 0. */}
                        <span className="text-base font-semibold text-emerald-700">
                            Total: ₹{filteredAmount.toLocaleString("en-IN")}
                        </span>
                    </CardTitle>
                    {selectedOpportunities.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                            <span className="font-medium">{selectedOpportunities.length} selected</span>
                            {selectedOpportunities.length < filteredIds.length && (
                                <Button variant="link" size="sm" className="px-1" onClick={() => selectAll(filteredIds)}>
                                    Select all {filteredIds.length}
                                </Button>
                            )}
                            <Button variant="ghost" size="sm" onClick={clearSelection}>
                                Clear
                            </Button>
                            <Button size="sm" onClick={() => setTransferOpen(true)}>
                                <ArrowLeftRight className="h-4 w-4" />
                                Transfer
                            </Button>
                        </div>
                    )}
                </CardHeader>
                <CardContent>
                    {loading ? (
                        <div className="flex justify-center items-center py-12">
                            <Loader2 className="h-8 w-8 animate-spin" />
                        </div>
                    ) : (
                        <>
                            <div className="rounded-md border">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead className="w-10">
                                                <Checkbox
                                                    aria-label="Select all opportunities on this page"
                                                    checked={
                                                        pageSelectedCount === 0
                                                            ? false
                                                            : pageSelectedCount === pageIds.length
                                                                ? true
                                                                : "indeterminate"
                                                    }
                                                    onCheckedChange={() => toggleMany(pageIds)}
                                                />
                                            </TableHead>
                                            <TableHead>Name</TableHead>
                                            <TableHead>Price</TableHead>
                                            {/* <TableHead>Description</TableHead> */}
                                            <TableHead>Next Follow Up</TableHead>
                                            <TableHead>Assigned To</TableHead>
                                            <TableHead>Created By</TableHead>
                                            <TableHead>Status</TableHead>
                                            <TableHead>Closed On</TableHead>
                                            <TableHead className="text-right">Actions</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {currentProspects.length === 0 ? (
                                            <TableRow>
                                                <TableCell colSpan={9} className="text-center py-8">
                                                    No prospects found
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            currentProspects.map((prospect) => (
                                                <TableRow key={prospect.id} className="cursor-pointer" data-state={selected.has(prospect.id) ? "selected" : undefined}>
                                                    <TableCell>
                                                        <Checkbox
                                                            aria-label={`Select ${prospect.prospect?.name || prospect.name}`}
                                                            checked={selected.has(prospect.id)}
                                                            onCheckedChange={() => toggle(prospect.id)}
                                                        />
                                                    </TableCell>
                                                    <TableCell className="font-medium max-w-[150px] truncate" onClick={() => router.push(`/dashboard/opportunities/${prospect.id}`)}>{prospect.prospect?.name || "N/A"}</TableCell>
                                                    <TableCell className="font-medium">{prospect.amount === null || prospect.amount === undefined ? "—" : `₹${Number(prospect.amount).toLocaleString("en-IN")}`}</TableCell>
                                                    {/* <TableCell className="max-w-[300px] truncate" onClick={() => router.push(`/dashboard/opportunities/${prospect.id}`)}>{prospect.description || "N/A"}</TableCell> */}
                                                    <TableCell onClick={() => router.push(`/dashboard/opportunities/${prospect.id}`)}>
                                                        <div className="flex items-center gap-2">
                                                            <Calendar className="h-4 w-4 text-muted-foreground" />
                                                            {formatDate(prospect.nextFollowUp)}
                                                        </div>
                                                    </TableCell>
                                                    <TableCell>
                                                        <div className="flex items-center gap-2">
                                                            <div className="h-7 w-7 rounded-full bg-gradient-to-br from-blue-100 to-purple-100 flex items-center justify-center text-xs font-semibold text-slate-700">
                                                                {(prospect?.prospect?.assignedAgent?.name || "NA")
                                                                    .split(" ")
                                                                    .map((n: string) => n[0])
                                                                    .join("")}
                                                            </div>
                                                            <span className="text-sm text-slate-700">{prospect?.prospect?.assignedAgent?.name || "Unknown"}</span>
                                                        </div>
                                                    </TableCell>
                                                    <TableCell onClick={() => router.push(`/dashboard/opportunities/${prospect.id}`)}>
                                                        <span className="text-sm text-slate-700">{prospectCreatorName(prospect?.prospect)}</span>
                                                    </TableCell>
                                                    <TableCell onClick={() => router.push(`/dashboard/opportunities/${prospect.id}`)}>
                                                        <Badge
                                                            className={
                                                                prospect.status === "Proposal Issued"
                                                                    ? "bg-purple-100 text-purple-800"
                                                                    : prospect.status === "Closed as Loss"
                                                                        ? "bg-red-100 text-red-800"
                                                                        : "bg-green-100 text-green-800"
                                                            }
                                                        >
                                                            {prospect.status}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell onClick={() => router.push(`/dashboard/opportunities/${prospect.id}`)}>
                                                        {(() => {
                                                            const day = closedDay(prospect)
                                                            return day
                                                                ? new Date(`${day}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
                                                                : "—"
                                                        })()}
                                                    </TableCell>
                                                    <TableCell className="text-right">
                                                        <DropdownMenu>
                                                            <DropdownMenuTrigger asChild>
                                                                <Button variant="ghost" className="h-8 w-8 p-0">
                                                                    <MoreHorizontal className="h-4 w-4" />
                                                                </Button>
                                                            </DropdownMenuTrigger>
                                                            <DropdownMenuContent align="end">
                                                                <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                                                <DropdownMenuItem onClick={() => router.push(`/dashboard/opportunities/${prospect.id}`)}>
                                                                    <Eye className="mr-2 h-4 w-4" />
                                                                    View
                                                                </DropdownMenuItem>
                                                                <DropdownMenuItem onClick={() => router.push(`/dashboard/prospects/${prospect.prospect?.id}/edit`)}>
                                                                    <Edit className="mr-2 h-4 w-4" />
                                                                    Edit
                                                                </DropdownMenuItem>
                                                                <DropdownMenuSeparator />
                                                                <DropdownMenuItem className="text-destructive" onClick={() => setSourceToDelete(prospect)} disabled={deletingId === prospect.id}>
                                                                    <Trash2 className="mr-2 h-4 w-4" />
                                                                    {deletingId === prospect.id ? "Deleting..." : "Delete"}
                                                                </DropdownMenuItem>
                                                            </DropdownMenuContent>
                                                        </DropdownMenu>
                                                    </TableCell>
                                                </TableRow>
                                            ))
                                        )}
                                    </TableBody>
                                </Table>
                            </div>

                            {totalPages > 1 && (
                                <div className="flex items-center justify-between px-2 py-4">
                                    <div className="flex items-center gap-2">
                                        <p className="text-sm text-muted-foreground">
                                            Showing {startIndex + 1} to {Math.min(endIndex, filteredProspects.length)} of{" "}
                                            {filteredProspects.length} prospects
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Button variant="outline" size="sm" onClick={() => setCurrentPage(1)} disabled={currentPage === 1}>
                                            <ChevronsLeft className="h-4 w-4" />
                                        </Button>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => setCurrentPage(currentPage - 1)}
                                            disabled={currentPage === 1}
                                        >
                                            <ChevronLeft className="h-4 w-4" />
                                        </Button>
                                        <span className="text-sm">
                                            Page {currentPage} of {totalPages}
                                        </span>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => setCurrentPage(currentPage + 1)}
                                            disabled={currentPage === totalPages}
                                        >
                                            <ChevronRight className="h-4 w-4" />
                                        </Button>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => setCurrentPage(totalPages)}
                                            disabled={currentPage === totalPages}
                                        >
                                            <ChevronsRight className="h-4 w-4" />
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </CardContent>
            </Card >
            <BulkTransferDialog
                open={transferOpen}
                onOpenChange={setTransferOpen}
                kind="opportunity"
                ids={selectedOpportunities.map((p) => p.id)}
                currentAssignees={selectedOpportunities.map((p) => p.prospect?.assignedAgent?.name)}
                onTransferred={() => {
                    clearSelection()
                    setRefreshKey((k) => k + 1)
                }}
            />
            <AlertDialog open={!!sourceToDelete} onOpenChange={() => setSourceToDelete(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will permanently delete the prospect "{sourceToDelete?.name}". This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={() => handleDelete(sourceToDelete?.id!)} className="bg-red-600 hover:bg-red-700">
                            Delete
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div >
    )
}
