"use client"

import { useState, useEffect } from "react"
import { fetchWithAuth } from "@/lib/fetchWithAuth"
import Link from "next/link"
import { toast } from "react-toastify"
import {
    ChevronLeft,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
    CheckCircle,
    Clock,
    Edit,
    Eye,
    Filter,
    Loader2,
    MoreHorizontal,
    Plus,
    Search,
    Trash2,
    User,
    Building2,
    Phone,
    Mail,
    Calendar,
    AlertCircle,
    PlusCircle
} from "lucide-react"
import {
    Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from "@/components/ui/table"
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select"
import {
    Card, CardContent, CardDescription, CardHeader, CardTitle
} from "@/components/ui/card"
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle
} from "@/components/ui/alert-dialog"
import {
    Avatar, AvatarFallback, AvatarImage
} from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
    Tabs, TabsContent, TabsList, TabsTrigger
} from "@/components/ui/tabs"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useRouter, useSearchParams } from "next/navigation"
import { SectionTable } from "../my-task/page"
import { moveToFollowUps } from "@/components/DailyTrackCell"
import { countOverdue, countPendingTriggers, countRunning } from "@/lib/taskCounts"
import { useTablePage } from "@/hooks/useTablePage"
import { Task } from "@/types"


// Updated the `DashboardRetainership` interface to include client details
interface DashboardRetainership {
    id: string;
    name: string;
    description: string;
    status: string;
    createdAt: string;
    updatedAt: string;
    createdBy: {
        type: "User" | "Agent" | "Unknown";
        name: string;
    };
    client?: {
        id: string;
        name: string;
        email: string;
    };
    photo?: string;
    taskCount?: number;
}

/** The newest few tasks of each section, plus how many there are in total. */
interface TaskSummary {
    total: number;
    sections: Record<string, Task[]>;
    // Exact size of each section; `sections` only holds the newest few rows.
    sectionCounts: Record<string, number>;
    future: Task[];
    futureTotal: number;
}

const EMPTY_TASK_SUMMARY: TaskSummary = { total: 0, sections: {}, sectionCounts: {}, future: [], futureTotal: 0 };

const toTaskSummary = (data: { counts?: { total?: number }; sections?: Record<string, Task[]>; sectionCounts?: Record<string, number>; future?: Task[]; futureTotal?: number }): TaskSummary => ({
    total: data.counts?.total ?? 0,
    sections: data.sections ?? {},
    sectionCounts: data.sectionCounts ?? {},
    future: data.future ?? [],
    futureTotal: data.futureTotal ?? 0,
});

export default function RetainershipTable() {
    const [retainerships, setRetainerships] = useState<DashboardRetainership[]>([])
    const [myLegislations, setMyLegislations] = useState<any[]>([]);
    const [searchTerm, setSearchTerm] = useState("")
    // Removed unused sortBy and sortByDate state
    const { currentPage, setCurrentPage, itemsPerPage, setItemsPerPage, clampToTotalPages } =
        useTablePage("agent-dashboard-retainership-page")
    const [loading, setLoading] = useState(true)
    const [activeTab, setActiveTab] = useState("my-retainerships")
    const [currentUserRole, setCurrentUserRole] = useState<string>("")

    const [myRetainerships, setMyRetainerships] = useState<TaskSummary>(EMPTY_TASK_SUMMARY);
    const [triggerTask, setTriggerTask] = useState<any>([])
    // Only the first rows of future tasks are fetched; this is the full count.
    const [triggerTotal, setTriggerTotal] = useState(0)
    const [myClients, setMyClients] = useState<DashboardRetainership[]>([]);
    const [teamRetainerships, setTeamRetainerships] = useState<TaskSummary>(EMPTY_TASK_SUMMARY);

    const router = useRouter()
    const searchParams = useSearchParams()

    // Activate tab from URL query param (e.g. ?tab=my-trigger from View More link)
    useEffect(() => {
        const tab = searchParams?.get("tab")
        if (tab) setActiveTab(tab)
    }, [searchParams])

    // Get the current user's role from localStorage
    useEffect(() => {
        const userStr = localStorage.getItem("user")
        if (userStr) {
            try {
                const user = JSON.parse(userStr)
                const userRole = user.adminType || ""
                setCurrentUserRole(userRole)

                // No longer restrict pending tab for non-owners
                // We'll use the isOwner flag for controlling actions instead
            } catch (error) {
                console.error("Error parsing user data:", error)
            }
        }
    }, [activeTab])

    // State to store all retainerships for counting
    const [allRetainerships, setAllRetainerships] = useState<DashboardRetainership[]>([]);



    // Fetch retainerships and clients assigned to the agent
    useEffect(() => {
        // Team members' retainership tasks (#12), in one query for the whole team.
        const fetchTeamRetainerships = async () => {
            try {
                const teamRes = await fetchWithAuth("/api/team-members", { silent401: true });
                const team = teamRes.ok ? await teamRes.json() : [];
                const ids = (Array.isArray(team) ? team : []).map((member: { id: string }) => member.id);
                if (ids.length === 0) return setTeamRetainerships(EMPTY_TASK_SUMMARY);

                const res = await fetchWithAuth(
                    `/api/tasks?retainershipTasks=true&summary=true&limit=3&view=section&assignedToIds=${ids.join(",")}`,
                    { silent401: true },
                );
                setTeamRetainerships(res.ok ? toTaskSummary(await res.json()) : EMPTY_TASK_SUMMARY);
            } catch {
                setTeamRetainerships(EMPTY_TASK_SUMMARY);
            }
        };

        const fetchOwnData = async () => {
            try {
                const [
                    retainershipRes,
                    triggerRes,
                    clientsRes,
                    legislationsRes,
                ] = await Promise.all([
                    fetchWithAuth(`/api/tasks?retainershipTasks=true&summary=true&limit=3&view=section`, { silent401: true }),
                    fetchWithAuth(`/api/tasks?trigger=true&lite=true&limit=3&view=section`, { silent401: true }),
                    fetchWithAuth(`/api/clients?assignedToId=me`, { silent401: true }),
                    fetchWithAuth(`/api/legislation?assignedAgent=me&view=table`, { silent401: true }),
                ]);

                if (!retainershipRes.ok || !clientsRes.ok || !legislationsRes.ok) {
                    throw new Error("Failed to fetch dashboard data");
                }

                const [
                    retainershipData,
                    triggerData,
                    clientsData,
                    legislationsData,
                ] = await Promise.all([
                    retainershipRes.json(),
                    triggerRes.json(),
                    clientsRes.json(),
                    legislationsRes.json(),
                ]);

                // The same query the Upcoming section's "View more" opens, so
                // the preview and the full list cannot disagree. Completed
                // recurring tasks are already part of it.
                setMyRetainerships(toTaskSummary(retainershipData));
                setTriggerTask(triggerData.tasks || [])
                setTriggerTotal(triggerData.total ?? 0)
                setMyClients(clientsData || []);
                setMyLegislations(legislationsData || []);
            } catch (error) {
                setMyRetainerships(EMPTY_TASK_SUMMARY);
                setMyClients([]);
                setMyLegislations([]);
            }
        };

        const fetchDashboardData = async () => {
            setLoading(true);
            await Promise.all([fetchOwnData(), fetchTeamRetainerships()]);
            setLoading(false);
        };

        fetchDashboardData();
    }, []);


    // Updated filtering logic to normalize status field for case-insensitive comparison
    const filteredRetainerships = (myLegislations || []).filter((retainership) => {
        const matchesSearch =
            !searchTerm || // Skip search filtering if searchTerm is empty
            (retainership.name?.toLowerCase() || "").includes(searchTerm.toLowerCase()) ||
            (retainership.description?.toLowerCase() || "").includes(searchTerm.toLowerCase()) ||
            (retainership.assignedAgent?.name?.toLowerCase() || "").includes(searchTerm.toLowerCase());


        return matchesSearch;
    });

    const handleItemsPerPageChange = (value: string) => {
        setItemsPerPage(Number.parseInt(value))
        setCurrentPage(1)
    }
    // Sort by latest completed date first, then by creation date.
    const sortedRetainerships = [...filteredRetainerships].sort((a, b) => {
        const aCompleted = a.lastCompletedDate ? new Date(a.lastCompletedDate).getTime() : 0;
        const bCompleted = b.lastCompletedDate ? new Date(b.lastCompletedDate).getTime() : 0;

        if (bCompleted !== aCompleted) {
            return bCompleted - aCompleted;
        }

        const aCreated = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const bCreated = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return bCreated - aCreated;
    })

    const resetFilters = () => {
        setSearchTerm("")
    }

    // Pagination logic
    const totalPages = Math.ceil(sortedRetainerships.length / itemsPerPage)

    useEffect(() => {
        clampToTotalPages(totalPages)
    }, [totalPages, clampToTotalPages])
    const startIndex = (currentPage - 1) * itemsPerPage
    const endIndex = startIndex + itemsPerPage
    const paginatedRetainerships = sortedRetainerships.slice(startIndex, endIndex)
    // Explicitly type the retainership object in the component


    // Get counts for tabs from allRetainerships to always show correct counts

    const getClientTypeBadge = (type: string) => {
        const colors = {
            individual: "bg-blue-100 text-blue-800 border-blue-200",
            organization: "bg-purple-100 text-purple-800 border-purple-200",
        }

        const icons = {
            individual: <User className="w-3 h-3 mr-1" />,
            organization: <Building2 className="w-3 h-3 mr-1" />,
        }

        return (
            <Badge className={`${colors[type as keyof typeof colors]} border`}>
                {icons[type as keyof typeof icons]}
                {type.charAt(0).toUpperCase() + type.slice(1)}
            </Badge>
        )
    }

    const getClientDisplayName = (client: any) => {
        if (!client) return ""
        return client?.clientType === "individual" ? `${client.firstName} ${client.lastName}` : client.organizationName
    }

    const handlePageChange = (page: number) => {
        setCurrentPage(page);
    };

    const formatDate = (dateString: string | undefined) => {
        if (!dateString) return "N/A";
        return new Date(dateString).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
        });
    };

    const isOverdue = (dueDate: string | undefined, status: string) => {
        if (!dueDate) return false;
        return new Date(dueDate) < new Date() && status !== "Completed";
    };

    return (
        <div className="container mx-auto p-6 max-w-7xl">
            <div className="mb-8">
                <div className="flex flex-col md:flex-row justify-between md:items-center mb-6 md:mb-4">
                    <div>
                        <h1 className="text-[28px] md:text-3xl font-bold">Task Retainership Management</h1>
                        <p className="text-[18px] md:text-[16px] text-muted-foreground mt-2">
                            Manage and organize your task retainerships
                        </p>
                    </div>
                    {/* <Link href="/retainership/create" className="flex justify-end">
                        <Button className="mt-[20px] md:mt-none bg-[#003459] hover:bg-[#003459] text-white rounded-lg px-4 py-2 flex items-center gap-2 cursor-pointer shadow-none hover:shadow-md transition-shadow duration-300">
                            <Plus className="h-4 w-4" />
                            Create Retainership
                        </Button>
                    </Link> */}
                </div>

                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Filter className="h-5 w-5" />
                            Filters & Search
                        </CardTitle>
                        <CardDescription>Filter and search through your task retainerships</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {loading ? (
                            <>
                                <div className="h-[200px] w-full bg-gray-200 rounded-2xl mb-4"></div>
                                <div className="flex justify-between gap-4">
                                    <div className="h-5 w-1/2 bg-gray-200 rounded-xl mb-3"></div>
                                    <div className="h-5 w-1/2 bg-gray-200 rounded-xl mb-3"></div>
                                </div>
                            </>
                        ) : (
                            <>
                                {/* Search */}
                                <div className="flex items-center gap-4">
                                    <div className="flex-1">
                                        <Label htmlFor="search">Search Retainerships</Label>
                                        <div className="relative my-1">
                                            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                                            <Input
                                                id="search"
                                                placeholder="Search by name, description, or creator..."
                                                value={searchTerm}
                                                onChange={(e) => setSearchTerm(e.target.value)}
                                                className="pl-10"
                                            />
                                        </div>
                                    </div>
                                </div>
                                {/* Results Summary */}
                                <div className="flex items-center justify-end gap-2 text-sm text-muted-foreground">
                                    <Button
                                        className="cursor-pointer hover:text-white text-white bg-[#f42b03] hover:bg-[#f42b03] rounded-lg px-4 py-2 shadow-none hover:shadow-lg transition-shadow duration-300"
                                        variant="outline"
                                        onClick={resetFilters}
                                    >
                                        Clear
                                    </Button>
                                </div>
                            </>
                        )}
                    </CardContent>
                </Card>
            </div>

            {/* Retainerships Table with Tabs */}
            <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
                <TabsList className="grid w-full grid-cols-2 md:grid-cols-5">
                    <TabsTrigger value="approved" className="flex items-center gap-2">
                        <CheckCircle className="h-4 w-4" />
                        My Legislation ({myLegislations.length})
                    </TabsTrigger>
                    <TabsTrigger value="my-retainerships" className="flex items-center gap-2">
                        <CheckCircle className="h-4 w-4" />
                        My Task Retainer ({myRetainerships.total})
                    </TabsTrigger>
                    <TabsTrigger value="my-trigger" className="flex items-center gap-2">
                        <CheckCircle className="h-4 w-4" />
                        My Future Tasks ({triggerTotal})
                    </TabsTrigger>
                    <TabsTrigger value="team-retainerships" className="flex items-center gap-2">
                        <CheckCircle className="h-4 w-4" />
                        Team Retainership ({teamRetainerships.total})
                    </TabsTrigger>
                    <TabsTrigger value="my-clients" className="flex items-center gap-2">
                        <CheckCircle className="h-4 w-4" />
                        My Clients - Retainership ({myClients.length})
                    </TabsTrigger>
                </TabsList>


                <TabsContent value="approved">
                    <Card>
                        <CardHeader>
                            <div className="flex items-center justify-between">
                                <CardTitle className="flex items-center gap-2">
                                    <CheckCircle className="h-5 w-5" />
                                    Legislations ({sortedRetainerships.length})
                                </CardTitle>
                                {/* <div className="flex items-center gap-2">
                                    <ArrowUpDown className="h-4 w-4 text-muted-foreground" />
                                    <Select value={sortBy} onValueChange={setSortBy}>
                                        <SelectTrigger className="md:w-32">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="a-z">A-Z</SelectItem>
                                            <SelectItem value="z-a">Z-A</SelectItem>
                                        </SelectContent>
                                    </Select>
                                    <Select value={sortByDate} onValueChange={setSortByDate}>
                                        <SelectTrigger className="md:w-32">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="newest">Newest</SelectItem>
                                            <SelectItem value="oldest">Oldest</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div> */}
                            </div>
                        </CardHeader>
                        {loading ? (
                            <div className="flex justify-center items-center py-8">
                                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                            </div>
                        ) : (
                            <>
                                <CardContent>
                                    <div className="rounded-md border">
                                        <Table>
                                            <TableHeader>
                                                <TableRow>
                                                    <TableHead>Client Name</TableHead>
                                                    <TableHead> Legislation Name</TableHead>
                                                    <TableHead>Last Completed Date</TableHead>
                                                    <TableHead>Tasks</TableHead>
                                                    <TableHead>Assigned Agent</TableHead>
                                                    <TableHead className="text-right">Actions</TableHead>
                                                </TableRow>
                                            </TableHeader>
                                            <TableBody>
                                                {paginatedRetainerships?.length === 0 ? (
                                                    <TableRow>
                                                        <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                                                            No legislation found for this retainership.
                                                        </TableCell>
                                                    </TableRow>
                                                ) : (
                                                    paginatedRetainerships?.map((legislation) => (
                                                        <TableRow
                                                            key={legislation.id}
                                                            onClick={() => router.push(`/legislation/${legislation.id}`)}
                                                            className="cursor-pointer hover:bg-muted/50"
                                                        >
                                                            <TableCell>
                                                                <div className="flex items-center space-x-3 max-w-56">
                                                                    <Avatar className="h-10 w-10 flex-shrink-0">
                                                                        <AvatarFallback>
                                                                            {legislation.retainership?.client?.clientType === "individual"
                                                                                ? `${legislation.retainership?.client.firstName?.[0] ?? ''}${legislation.retainership?.client.lastName?.[0] ?? ''}`
                                                                                : legislation.retainership?.client?.organizationName
                                                                                    ?.toUpperCase()
                                                                                    ?.split(" ")
                                                                                    .map((n) => n[0])
                                                                                    .join("")
                                                                                    .slice(0, 2)}
                                                                        </AvatarFallback>
                                                                    </Avatar>
                                                                    <div className="min-w-0 flex-1">
                                                                        <div className="font-medium text-sm truncate">
                                                                            {getClientDisplayName(legislation.retainership?.client)
                                                                                ? getClientDisplayName(legislation.retainership?.client)!.length > 35
                                                                                    ? getClientDisplayName(legislation.retainership?.client)!.slice(0, 35) + '...'
                                                                                    : getClientDisplayName(legislation.retainership?.client)
                                                                                : 'N/A'
                                                                            }
                                                                        </div>
                                                                        <div className="text-xs text-muted-foreground truncate">
                                                                            {legislation.retainership?.client?.clientType === "organization" && legislation.retainership?.client?.authorizedPersonName && (
                                                                                <>Contact: {legislation.retainership?.client.authorizedPersonName.charAt(0).toUpperCase() + legislation.retainership?.client?.authorizedPersonName?.slice(1)}</>
                                                                            )}
                                                                            {legislation.retainership?.client?.clientType === "individual" && legislation.retainership?.client?.gender && (
                                                                                <>{legislation.retainership?.client?.gender.charAt(0).toUpperCase() + legislation.retainership?.client.gender.slice(1)}</>
                                                                            )}
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </TableCell>
                                                            <TableCell>
                                                                {legislation.title.length > 30
                                                                    ? legislation.title.slice(0, 42) + '...'
                                                                    : legislation.title
                                                                }
                                                            </TableCell>
                                                            <TableCell>
                                                                {formatDate(legislation.lastCompletedDate)}
                                                            </TableCell>
                                                            <TableCell className="flex flex-col gap-2">
                                                                <Badge>Total Task: {legislation.tasks?.length || 0}</Badge>
                                                                <Badge>
                                                                    Running Task: {countRunning(legislation.tasks)}
                                                                </Badge>
                                                                <Badge>
                                                                    Overdue Task: {countOverdue(legislation.tasks)}
                                                                </Badge>
                                                                <Badge>
                                                                    Pending Triggers: {countPendingTriggers(legislation.tasks)}
                                                                </Badge>
                                                            </TableCell>
                                                            <TableCell>{legislation.assignedAgent?.name || "Unknown"}</TableCell>
                                                            <TableCell className="text-right">
                                                                <DropdownMenu>
                                                                    <DropdownMenuTrigger asChild>
                                                                        <Button variant="ghost" className="h-8 w-8 p-0" onClick={(e) => e.stopPropagation()}>
                                                                            <span className="sr-only">Open menu</span>
                                                                            <MoreHorizontal className="h-4 w-4" />
                                                                        </Button>
                                                                    </DropdownMenuTrigger>
                                                                    <DropdownMenuContent align="end">
                                                                        <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                                                        <DropdownMenuItem asChild>
                                                                            <a href={`/legislation/${legislation.id}`} onClick={(e) => e.stopPropagation()}>
                                                                                <Eye className="mr-2 h-4 w-4" />
                                                                                View Details
                                                                            </a>
                                                                        </DropdownMenuItem>
                                                                        <DropdownMenuItem asChild>
                                                                            <a
                                                                                href={`/task/create?legislationId=${legislation.id}&assignedAgent=${legislation.assignedAgent?.id}&client=${legislation?.retainership?.clientId}`}
                                                                                onClick={(e) => e.stopPropagation()}
                                                                            >
                                                                                <PlusCircle className="mr-2 h-4 w-4" />
                                                                                Create Task
                                                                            </a>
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
                                        <div className="flex items-center justify-between space-x-2 py-4">
                                            <div className="text-sm text-muted-foreground">
                                                Page {currentPage} of {totalPages}
                                            </div>
                                            <div className="flex items-center space-x-2">
                                                <Select
                                                    value={itemsPerPage.toString()}
                                                    onValueChange={handleItemsPerPageChange}
                                                >
                                                    <SelectTrigger className="w-24">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {[5, 10, 20, 50].map((value) => (
                                                            <SelectItem key={value} value={value.toString()}>
                                                                {value} / page
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => handlePageChange(1)}
                                                    disabled={currentPage === 1}
                                                >
                                                    <ChevronsLeft className="h-4 w-4" />
                                                </Button>
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => handlePageChange(currentPage - 1)}
                                                    disabled={currentPage === 1}
                                                >
                                                    <ChevronLeft className="h-4 w-4" />
                                                </Button>
                                                {/* Page Numbers */}
                                                {Array.from(
                                                    { length: Math.min(5, totalPages) },
                                                    (_, i) => {
                                                        const pageNumber =
                                                            Math.max(
                                                                1,
                                                                Math.min(totalPages - 4, currentPage - 2)
                                                            ) + i;
                                                        if (pageNumber <= totalPages) {
                                                            return (
                                                                <Button
                                                                    key={pageNumber}
                                                                    variant={
                                                                        currentPage === pageNumber
                                                                            ? "default"
                                                                            : "outline"
                                                                    }
                                                                    size="sm"
                                                                    onClick={() => handlePageChange(pageNumber)}
                                                                >
                                                                    {pageNumber}
                                                                </Button>
                                                            );
                                                        }
                                                        return null;
                                                    }
                                                )}
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => handlePageChange(currentPage + 1)}
                                                    disabled={currentPage === totalPages}
                                                >
                                                    <ChevronRight className="h-4 w-4" />
                                                </Button>
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => handlePageChange(totalPages)}
                                                    disabled={currentPage === totalPages}
                                                >
                                                    <ChevronsRight className="h-4 w-4" />
                                                </Button>
                                            </div>
                                        </div>
                                    )}
                                </CardContent>
                            </>
                        )}
                    </Card>
                </TabsContent>
                <TabsContent value="my-retainerships">

                    {loading ? (
                        <div className="flex justify-center items-center py-8">
                            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                        </div>
                    ) : myRetainerships.total === 0 ? (
                        <p className="text-center text-muted-foreground">No retainership task assigned to you.</p>
                    ) : (
                        <div className="">

                            <div className="space-y-3">
                                <SectionTable
                                    label="New Task"
                                    count={myRetainerships.sectionCounts.todo ?? 0}
                                    tasks={myRetainerships.sections.todo || []}
                                    retainershipTasks={true}
                                />
                                <SectionTable
                                    label="In Progress"
                                    count={myRetainerships.sectionCounts.inprogress ?? 0}
                                    tasks={myRetainerships.sections.inprogress || []}
                                    onTaskChanged={(taskId, patch) => setMyRetainerships((prev) => moveToFollowUps(prev, taskId, patch))}
                                    retainershipTasks={true}
                                />
                                <SectionTable
                                    label="Instances"
                                    count={myRetainerships.sectionCounts.followup ?? 0}
                                    tasks={myRetainerships.sections.followup || []}
                                    retainershipTasks={true}
                                />
                                <SectionTable
                                    label="Hold"
                                    count={myRetainerships.sectionCounts.hold ?? 0}
                                    tasks={myRetainerships.sections.hold || []}
                                    retainershipTasks={true}
                                />
                                <SectionTable
                                    label="Future"
                                    count={myRetainerships.futureTotal}
                                    tasks={myRetainerships.future}
                                    retainershipTasks={true}
                                />
                                <SectionTable
                                    label="Completed"
                                    count={myRetainerships.sectionCounts.completed ?? 0}
                                    tasks={myRetainerships.sections.completed || []}
                                    retainershipTasks={true}
                                />
                            </div>
                        </div>
                    )}
                </TabsContent>

                <TabsContent value="team-retainerships">
                    {loading ? (
                        <div className="flex justify-center items-center py-8">
                            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                        </div>
                    ) : teamRetainerships.total === 0 ? (
                        <p className="text-center text-muted-foreground">No retainership task found for your team.</p>
                    ) : (
                        <div className="">
                            <div className="space-y-3">
                                <SectionTable
                                    label="New Task"
                                    count={teamRetainerships.sectionCounts.todo ?? 0}
                                    tasks={teamRetainerships.sections.todo || []}
                                    retainershipTasks={true}
                                />
                                <SectionTable
                                    label="In Progress"
                                    count={teamRetainerships.sectionCounts.inprogress ?? 0}
                                    tasks={teamRetainerships.sections.inprogress || []}
                                    onTaskChanged={(taskId, patch) => setTeamRetainerships((prev) => moveToFollowUps(prev, taskId, patch))}
                                    retainershipTasks={true}
                                />
                                <SectionTable
                                    label="Instances"
                                    count={teamRetainerships.sectionCounts.followup ?? 0}
                                    tasks={teamRetainerships.sections.followup || []}
                                    retainershipTasks={true}
                                />
                                <SectionTable
                                    label="Hold"
                                    count={teamRetainerships.sectionCounts.hold ?? 0}
                                    tasks={teamRetainerships.sections.hold || []}
                                    retainershipTasks={true}
                                />
                                <SectionTable
                                    label="Completed"
                                    count={teamRetainerships.sectionCounts.completed ?? 0}
                                    tasks={teamRetainerships.sections.completed || []}
                                    retainershipTasks={true}
                                />
                            </div>
                        </div>
                    )}
                </TabsContent>
                <TabsContent value="my-trigger" className="space-y-6">
                    {loading ? (
                        <div className="flex justify-center items-center py-8">
                            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                        </div>
                    ) : triggerTotal === 0 ? (
                        <Card>
                            <CardContent className="text-center py-8 text-muted-foreground">
                                No future-trigger tasks assigned to you.
                            </CardContent>
                        </Card>
                    ) : (
                        <div className="space-y-[40px]">
                            <SectionTable
                                label="Upcoming Tasks"
                                count={triggerTotal}
                                tasks={triggerTask}
                                trigger={true}
                            />
                        </div>
                    )}
                </TabsContent>

                <TabsContent value="my-clients">
                    <Card>
                        <CardHeader>
                            <CardTitle>My Clients - Retainership</CardTitle>
                        </CardHeader>
                        <CardContent>
                            {loading ? (
                                <div className="flex justify-center items-center py-8">
                                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                                </div>
                            ) : myClients.length === 0 ? (
                                <p className="text-center text-muted-foreground">No clients assigned to you.</p>
                            ) : (
                                <div className="rounded-md border">
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead className="text-xs sm:text-sm">Client</TableHead>
                                                <TableHead className="text-xs sm:text-sm">Type</TableHead>
                                                <TableHead className="text-xs sm:text-sm">Contact Info</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {myClients.map((client: any) => (
                                                <TableRow key={client.id}>
                                                    <TableCell>
                                                        <div className="flex items-center space-x-3">
                                                            <Avatar className="h-10 w-10 flex-shrink-0">
                                                                <AvatarFallback>
                                                                    {client.clientType === "individual"
                                                                        ? `${client.firstName?.[0] ?? ''}${client.lastName?.[0] ?? ''}`
                                                                        : client.organizationName
                                                                            ?.toUpperCase()
                                                                            ?.split(" ")
                                                                            .map((n) => n[0])
                                                                            .join("")
                                                                            .slice(0, 2)}
                                                                </AvatarFallback>
                                                            </Avatar>
                                                            <div className="min-w-0">
                                                                <div className="font-medium text-sm truncate">
                                                                    {getClientDisplayName(client)
                                                                        ? getClientDisplayName(client)!.length > 35
                                                                            ? getClientDisplayName(client)!.slice(0, 35) + '...'
                                                                            : getClientDisplayName(client)
                                                                        : 'N/A'
                                                                    }
                                                                </div>                                                          <div className="text-xs text-muted-foreground truncate">
                                                                    {client.clientType === "organization" && client.authorizedPersonName && (
                                                                        <>Contact: {client.authorizedPersonName.charAt(0).toUpperCase() + client?.authorizedPersonName?.slice(1)}</>
                                                                    )}
                                                                    {client.clientType === "individual" && client.gender && (
                                                                        <>{client.gender.charAt(0).toUpperCase() + client.gender.slice(1)}</>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </TableCell>
                                                    <TableCell className="text-xs">{getClientTypeBadge(client.clientType)}</TableCell>
                                                    <TableCell>
                                                        <div className="space-y-0.5">
                                                            <div className="flex items-center gap-1 text-xs">
                                                                <Mail className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                                                                <span className="truncate text-xs">{client.email}</span>
                                                            </div>
                                                            <div className="flex items-center gap-1 text-xs">
                                                                <Phone className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                                                                <span className="truncate text-xs">{client.phoneNumber}</span>
                                                            </div>
                                                        </div>
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs >
        </div >
    )
}
