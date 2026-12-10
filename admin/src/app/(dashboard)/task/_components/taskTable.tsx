"use client"
import { useState, useEffect } from "react"
import { fetchWithAuth } from "@/lib/fetchWithAuth"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Loader2 } from "lucide-react"
import { useRouter } from "next/navigation";
import { useRef } from "react";


import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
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
  FileText,
  Plus,
  Search,
  Filter,
  MoreHorizontal,
  Edit,
  Trash2,
  Eye,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  AlertCircle,
  Calendar,
  X,
  ArrowLeftRight,
} from "lucide-react"
import Link from "next/link"

import { Task } from "@/types"
import { useSearchParams } from "next/navigation"
import { useTablePage } from "@/hooks/useTablePage"
import ServiceFilter from "./serviceFilter"
import ConvertTaskDialog from "./convertTaskDialog"

const priorities = ["All Priorities", "Low", "Medium", "High"]
const statuses = ["All Status", "To Do", "In Progress", "Followups", "Hold", "Completed", "Abandoned"]
const durations = ["24hr", "48hr", "1w"]

const durationStyles: Record<string, { label: string; row: string; badge: string }> = {
  "24hr": { label: "24 hr", row: "bg-blue-100/70 border-l-4 border-l-blue-500", badge: "bg-blue-600 text-white" },
  "48hr": { label: "48 hr", row: "bg-amber-100/70 border-l-4 border-l-amber-500", badge: "bg-amber-500 text-white" },
  "1w": { label: "1 week", row: "bg-purple-100/70 border-l-4 border-l-purple-500", badge: "bg-purple-600 text-white" },
};

export default function TasksTable() {
  const [tasks, setTasks] = useState<Task[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState("")
  // Multi-select priorities (empty = all priorities)
  const [selectedPriorities, setSelectedPriorities] = useState<string[]>([])
  // Multi-select statuses: empty = all statuses
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([])
  // Multi-select follow up durations
  const [selectedFollowUpDurations, setSelectedFollowUpDurations] = useState<string[]>([])
  // Multi-select status check durations
  const [selectedStatusCheckDurations, setSelectedStatusCheckDurations] = useState<string[]>([])
  const [clientUpdateFilter, setClientUpdateFilter] = useState<"all" | "updated" | "not-updated">("all")
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([])
  const searchParams = useSearchParams();
  // "true" (Upcoming Tasks) or "standard" (Future Tasks): recurring tasks
  // waiting for their next trigger date rather than live work.
  const triggerView = searchParams.get("trigger")
  // The future-trigger lists keep their own saved page. Sharing the main
  // list's slot opened "View more" on whatever page the full task list was
  // last left on, partway through the upcoming rows.
  const { currentPage, setCurrentPage, itemsPerPage, setItemsPerPage, clampToTotalPages } =
      useTablePage(
        triggerView
          ? `admin-dashboard-task-_components-taskTable-trigger-${triggerView}`
          : "admin-dashboard-task-_components-taskTable",
      )
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null)
  const [taskToConvert, setTaskToConvert] = useState<Task | null>(null)
  // Bumped after a conversion: the converted task usually leaves this view
  // (normal and legislation tasks are listed separately), so the page reloads.
  const [reloadKey, setReloadKey] = useState(0)
  // Row count for the *whole* filtered set, not just the page in `tasks`.
  const [totalTasks, setTotalTasks] = useState(0)
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const router = useRouter();

  // Update URL when filters change
  const updateUrlFilters = (
    priorities: string[],
    statuses: string[],
    followUpDurations: string[],
    search: string,
    statusCheckDuration: string[],
    clientUpdate: "all" | "updated" | "not-updated" = clientUpdateFilter,
    serviceIds: string[] = selectedServiceIds,
  ) => {
    const params = new URLSearchParams();
    const assignedToId = searchParams.get("assignedToId");
    const assignedById = searchParams.get("assignedById");
    const clientId = searchParams.get("clientId");
    const retainershipTasks = searchParams.get("retainershipTasks");
    const retainershipId = searchParams.get("retainershipId");
    const trigger = searchParams.get("trigger");
    const categoryId = searchParams.get("categoryId");
    if (assignedToId) params.set("assignedToId", assignedToId);
    if (assignedById) params.set("assignedById", assignedById);
    if (clientId) params.set("clientId", clientId);
    if (retainershipTasks) params.set("retainershipTasks", retainershipTasks);
    if (retainershipId) params.set("retainershipId", retainershipId);
    if (trigger) params.set("trigger", trigger);
    if (categoryId) params.set("categoryId", categoryId);
    if (search) params.set("search", search);
    if (priorities.length > 0) params.set("priorities", priorities.join(","));
    if (statuses.length > 0) params.set("statuses", statuses.join(","));
    if (followUpDurations.length > 0) params.set("followUpDurations", followUpDurations.join(","));
    if (statusCheckDuration.length > 0) params.set("statusCheckDuration", statusCheckDuration.join(","));
    if (clientUpdate !== "all") params.set("clientUpdate", clientUpdate);
    if (serviceIds.length > 0) params.set("serviceIds", serviceIds.join(","));
    const newUrl = params.toString() ? `?${params.toString()}` : window.location.pathname;
    // Paging is server-side now, so a narrower filter can leave the current
    // page past the end of the new result set. Start over at page 1.
    setCurrentPage(1);
    router.replace(newUrl);
  };

  // Load filters from URL on mount and when searchParams change
  useEffect(() => {
    try {
      const urlSearch = searchParams?.get("search");
      const urlPriorities = searchParams?.get("priorities");
      const urlStatuses = searchParams?.get("statuses");
      const urlStatus = searchParams?.get("status");
      const urlFollowUpDurations = searchParams?.get("followUpDurations");
      const urlStatusCheckDurations = searchParams?.get("statusCheckDuration");
      const urlClientUpdate = searchParams?.get("clientUpdate");
      const urlServiceIds = searchParams?.get("serviceIds");
      setSelectedServiceIds(urlServiceIds ? urlServiceIds.split(",").filter(Boolean) : []);
      if (urlSearch) setSearchTerm(urlSearch);
      if (urlPriorities) setSelectedPriorities(urlPriorities.split(","));
      if (urlStatuses) setSelectedStatuses(urlStatuses.split(","));
      else if (urlStatus) setSelectedStatuses([urlStatus]);
      if (urlFollowUpDurations) setSelectedFollowUpDurations(urlFollowUpDurations.split(","));
      if (urlStatusCheckDurations) setSelectedStatusCheckDurations(urlStatusCheckDurations.split(","));
      if (urlClientUpdate === "updated" || urlClientUpdate === "not-updated") {
        setClientUpdateFilter(urlClientUpdate);
      } else {
        setClientUpdateFilter("all");
      }
    } catch {
      // ignore
    }
  }, [searchParams]);

  useEffect(() => {
    // Filters and page can change while a request is in flight (the saved page
    // is restored just after mount, for one). Only the latest request may
    // write rows, or a slower earlier response lands on top of it.
    let ignore = false;
    const fetchTasks = async () => {
      try {
        // Get assignedToId, status, or statuses from URL
        const assignedToId = searchParams.get("assignedToId");
        // Set by an agent's Assigned Tasks "View more": tasks that agent
        // handed to a junior.
        const assignedById = searchParams.get("assignedById");
        const clientId = searchParams.get("clientId");
        const status = searchParams.get("status");
        const statuses = searchParams.get("statuses");
        const statusCheckDuration = searchParams.get("statusCheckDuration");
        const retainershipTasks = searchParams.get("retainershipTasks");
        const retainershipId = searchParams.get("retainershipId");
        const trigger = searchParams.get("trigger");
        // Set by a service page's "View more": every task of that service,
        // legislation ones included, whatever the service's approval state.
        const categoryId = searchParams.get("categoryId");
        const clientUpdate = searchParams.get("clientUpdate");
        const search = searchParams.get("search");
        const priorities = searchParams.get("priorities");
        const followUpDurations = searchParams.get("followUpDurations");
        const serviceIds = searchParams.get("serviceIds");
        let url = "/api/tasks";
        const params = [];
        if (assignedToId) params.push(`assignedToId=${encodeURIComponent(assignedToId)}`);
        if (assignedById) params.push(`assignedById=${encodeURIComponent(assignedById)}`);
        if (clientId) params.push(`clientId=${encodeURIComponent(clientId)}`);
        if (status) params.push(`status=${encodeURIComponent(status)}`);
        if (statuses) params.push(`statuses=${encodeURIComponent(statuses)}`);
        if (statusCheckDuration) params.push(`statusCheckDuration=${encodeURIComponent(statusCheckDuration)}`);
        if (retainershipTasks) params.push(`retainershipTasks=${encodeURIComponent(retainershipTasks)}`);
        if (retainershipId) params.push(`retainershipId=${encodeURIComponent(retainershipId)}`);
        if (trigger) params.push(`trigger=${encodeURIComponent(trigger)}`);
        if (categoryId) params.push(`categoryId=${encodeURIComponent(categoryId)}`);
        if (clientUpdate) params.push(`clientUpdate=${encodeURIComponent(clientUpdate)}`);
        if (search) params.push(`search=${encodeURIComponent(search)}`);
        if (priorities) params.push(`priorities=${encodeURIComponent(priorities)}`);
        if (followUpDurations) params.push(`followUpDurations=${encodeURIComponent(followUpDurations)}`);
        if (serviceIds) params.push(`serviceIds=${encodeURIComponent(serviceIds)}`);
        // Page server-side. Sending these switches the API to its
        // `{ tasks, total, ... }` shape and keeps the response small enough for
        // the deployed function's body limit.
        params.push(`page=${currentPage}`);
        params.push(`limit=${itemsPerPage}`);
        if (params.length > 0) url += `?${params.join("&")}`;
        const response = await fetchWithAuth(url);
        if (ignore) return;
        if (response.ok) {
          const data = await response.json();
          if (ignore) return;
          const rows = data.tasks || data;
          setTasks(rows);
          setTotalTasks(
            typeof data.total === "number" ? data.total : rows.length,
          );
        } else {
          console.error("Failed to fetch tasks");
          setTasks([]);
          setTotalTasks(0);
        }
      } catch (error) {
        if (ignore) return;
        console.error("Error fetching tasks:", error);
        setTasks([]);
        setTotalTasks(0);
      } finally {
        if (!ignore) setLoading(false);
      }
    };
    fetchTasks();
    return () => {
      ignore = true;
    };
  }, [searchParams, currentPage, itemsPerPage, reloadKey]);

  const handleDelete = async () => {
    if (!taskToDelete) return

    try {
      // Upcoming/Future rows are already inactive (or completed), so
      // deactivating them would change nothing; remove them for real.
      const response = await fetchWithAuth(`/api/tasks/${taskToDelete.id}${triggerView ? "?remove=true" : ""}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        setTasks((tasks || []).filter((task) => task.id !== taskToDelete.id));
        setTaskToDelete(null);
      } else {
        console.error("Failed to delete task");
      }
    } catch (error) {
      console.error("Error deleting task:", error);
    }
  }

  // Sort function
  // const sortTasks = (tasks: Task[]) => {
  //   return [...tasks].sort((a, b) => {
  //     return a.title.localeCompare(b.title) // Default A-Z sorting
  //   })
  // }

  // Search, priority, status, and duration filters are all applied by the API
  // (see /api/tasks). Re-applying them here would filter only the rows in the
  // current page, silently hiding matches that live on other pages.
  const currentTasks = tasks || []

  // Pagination logic — page size and offset are handled server-side, so this is
  // derived from the API's `total` rather than the length of the loaded page.
  const totalPages = Math.ceil(totalTasks / itemsPerPage)

  useEffect(() => {
      clampToTotalPages(totalPages)
  }, [totalPages, clampToTotalPages])

  const handlePageChange = (page: number) => {
    setCurrentPage(page)
  }

  const handleItemsPerPageChange = (value: string) => {
    setItemsPerPage(Number.parseInt(value))
    setCurrentPage(1)
  }

  const getPriorityBadge = (priority: string) => {
    const colors = {
      low: "bg-green-100 text-green-800 border-green-200",
      medium: "bg-yellow-100 text-yellow-800 border-yellow-200",
      high: "bg-red-100 text-red-800 border-red-200",
    }

    const icons = {
      low: <AlertCircle className="w-3 h-3 mr-1" />,
      medium: <AlertCircle className="w-3 h-3 mr-1" />,
      high: <AlertCircle className="w-3 h-3 mr-1" />,
    }

    return (
      <Badge className={`${colors[priority as keyof typeof colors]} border`}>
        {icons[priority as keyof typeof icons]}
        {priority.charAt(0).toUpperCase() + priority.slice(1)}
      </Badge>
    )
  }

  const formatDate = (dateString: string | undefined) => {
    if (!dateString) return 'N/A';
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    })
  }

  // const resetFilter = () => {
  //   setSearchTerm("");
  // setSelectedPriorities([])
  //   setSelectedStatuses([])
  // }

  const isOverdue = (dueDate: string | undefined, status: string) => {
    // A task waiting for its trigger still carries the finished period's due
    // date, so it is not overdue.
    if (triggerView) return false;
    if (!dueDate) return false;
    return new Date(dueDate) < new Date() && status !== "Completed"
  }

  // if (loading) {
  //     return <p>Loading...</p>;
  // }

  // Multi-select status helpers
  // const statusOptions = statuses.filter((s) => s !== "All Status")
  // const toggleStatus = (status: string) => {
  //   setSelectedStatuses((prev) =>
  //     prev.includes(status) ? prev.filter((s) => s !== status) : [...prev, status]
  //   )
  // }

  return (
    <div className="container mx-auto p-6 max-w-7xl">
      <div className="mb-8">
        <div className="flex  flex-col md:flex-row  justify-between md:items-center  mb-6 md:mb-4">
          <div>
            <h1 className="text-3xl font-bold">
              {searchParams.get("trigger") === "true"
                ? "Upcoming Tasks"
                : searchParams.get("trigger") === "standard"
                  ? "Future Tasks"
                  : searchParams.get("assignedById")
                    ? "Assigned Tasks"
                    : "Task Management"}
            </h1>
            <p className="text-muted-foreground mt-2">
              {searchParams.get("trigger")
                ? "Recurring tasks waiting for their next trigger date"
                : searchParams.get("assignedById")
                  ? "Tasks this agent has assigned to juniors"
                  : "Manage and track all legal tasks and assignments"}
            </p>
          </div>
          <Link href="/task/create" className="flex justify-end">
            <Button className=" mt-[20px] md:mt-none   bg-[#003459] hover:bg-[#003459] text-white rounded-lg px-4 py-2 flex items-center gap-2 cursor-pointer shadow-none hover:shadow-md transition-shadow duration-300">
              <Plus className="h-4 w-4" />
              Create Task
            </Button>
          </Link>
        </div>

        {/* Filters */}
        {/* <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Filter className="h-5 w-5" />
                            Filters & Search
                        </CardTitle>
                        <CardDescription>Filter and search through your tasks</CardDescription>
                    </CardHeader> */}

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
                <CardDescription>Filter and search through your tasks</CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                {/* Search */}
                <div className="flex items-center gap-4">
                  <div className="flex-1">
                    <Label htmlFor="search">Search Tasks</Label>
                    <div className="relative my-2">
                      <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="search"
                        placeholder="Search by task name, client, agent, or description..."
                        value={searchTerm}
                        onChange={(e) => {
                          const value = e.target.value;
                          setSearchTerm(value);
                          if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
                          searchDebounceRef.current = setTimeout(() => {
                            updateUrlFilters(selectedPriorities, selectedStatuses, selectedFollowUpDurations, value, selectedStatusCheckDurations);
                          }, 350);
                        }}
                        className="pl-10"
                      />
                    </div>
                  </div>
                </div>

                {/* Filter Controls */}
                <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                  <div className="space-y-2">
                    <Label>Priority</Label>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="outline" className="w-full justify-between">
                          {selectedPriorities.length ? `${selectedPriorities.length} selected` : "All Priorities"}
                          <Filter className="ml-2 h-4 w-4 opacity-60" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent className="w-56">
                        <DropdownMenuLabel>Filter by priority</DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        <DropdownMenuCheckboxItem
                          checked={selectedPriorities.length === 0}
                          onCheckedChange={(checked) => {
                            if (checked) {
                              setSelectedPriorities([]);
                            }
                          }}
                        >
                          All Priorities
                        </DropdownMenuCheckboxItem>
                        <DropdownMenuSeparator />
                        {priorities
                          .filter((p) => p !== "All Priorities")
                          .map((priority) => (
                            <DropdownMenuCheckboxItem
                              key={priority}
                              checked={selectedPriorities.includes(priority)}
                              onCheckedChange={() => {
                                const newPriorities = selectedPriorities.includes(priority)
                                  ? selectedPriorities.filter((p) => p !== priority)
                                  : [...selectedPriorities, priority];
                                setSelectedPriorities(newPriorities);
                                updateUrlFilters(newPriorities, selectedStatuses, selectedFollowUpDurations, searchTerm, selectedStatusCheckDurations);
                              }}
                            >
                              {priority}
                            </DropdownMenuCheckboxItem>
                          ))}
                      </DropdownMenuContent>
                    </DropdownMenu>

                    {selectedPriorities.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-2 justify-end">
                        {selectedPriorities.map((priority) => (
                          <Badge key={priority} variant="secondary" className="px-2 py-1">
                            <span>{priority}</span>
                            <button
                              type="button"
                              aria-label={`Remove ${priority}`}
                              className="ml-1 inline-flex h-4 w-4 items-center justify-center rounded hover:bg-muted/70"
                              onClick={() => {
                                const newPriorities = selectedPriorities.filter((p) => p !== priority);
                                setSelectedPriorities(newPriorities);
                                updateUrlFilters(newPriorities, selectedStatuses, selectedFollowUpDurations, searchTerm, selectedStatusCheckDurations);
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
                    <Label>Status</Label>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="outline" className="w-full justify-between">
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
                            if (checked) {
                              setSelectedStatuses([]);
                            }
                          }}
                        >
                          All Status
                        </DropdownMenuCheckboxItem>
                        <DropdownMenuSeparator />
                        {statuses.filter((s) => s !== "All Status").map((status) => (
                          <DropdownMenuCheckboxItem
                            key={status}
                            checked={selectedStatuses.includes(status)}
                            onCheckedChange={() => {
                              const newStatuses = selectedStatuses.includes(status)
                                ? selectedStatuses.filter((s) => s !== status)
                                : [...selectedStatuses, status];
                              setSelectedStatuses(newStatuses);
                              updateUrlFilters(selectedPriorities, newStatuses, selectedFollowUpDurations, searchTerm, selectedStatusCheckDurations);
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
                                let newStatuses = selectedStatuses.filter((s) => s !== status);

                                setSelectedStatuses(newStatuses);

                                updateUrlFilters(
                                  selectedPriorities,
                                  newStatuses,
                                  selectedFollowUpDurations,
                                  searchTerm,
                                  selectedStatusCheckDurations
                                );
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
                    <Label>Follow Up Duration</Label>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="outline" className="w-full justify-between">
                          {selectedFollowUpDurations.length ? `${selectedFollowUpDurations.length} selected` : "All Durations"}
                          <Filter className="ml-2 h-4 w-4 opacity-60" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent className="w-56">
                        <DropdownMenuLabel>Filter by follow up duration</DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        <DropdownMenuCheckboxItem
                          checked={selectedFollowUpDurations.length === 0}
                          onCheckedChange={(checked) => {
                            if (checked) {
                              setSelectedFollowUpDurations([]);
                            }
                          }}
                        >
                          All Durations
                        </DropdownMenuCheckboxItem>
                        <DropdownMenuSeparator />
                        {durations.map((duration) => (
                          <DropdownMenuCheckboxItem
                            key={duration}
                            checked={selectedFollowUpDurations.includes(duration)}
                            onCheckedChange={() => {
                              const newDurations = selectedFollowUpDurations.includes(duration)
                                ? selectedFollowUpDurations.filter((d) => d !== duration)
                                : [...selectedFollowUpDurations, duration];
                              setSelectedFollowUpDurations(newDurations);
                              updateUrlFilters(selectedPriorities, selectedStatuses, newDurations, searchTerm, selectedStatusCheckDurations);
                            }}
                          >
                            {duration}
                          </DropdownMenuCheckboxItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>

                    {selectedFollowUpDurations.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-2 justify-end">
                        {selectedFollowUpDurations.map((duration) => (
                          <Badge key={duration} variant="secondary" className="px-2 py-1">
                            <span>{duration}</span>
                            <button
                              type="button"
                              aria-label={`Remove ${duration}`}
                              className="ml-1 inline-flex h-4 w-4 items-center justify-center rounded hover:bg-muted/70"
                              onClick={() => {
                                const newDurations = selectedFollowUpDurations.filter((d) => d !== duration);
                                setSelectedFollowUpDurations(newDurations);
                                updateUrlFilters(selectedPriorities, selectedStatuses, newDurations, searchTerm, selectedStatusCheckDurations);
                              }}
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* <div className="space-y-2">
                    <Label>Status Check Duration</Label>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="outline" className="w-full justify-between">
                          {selectedStatusCheckDurations.length ? `${selectedStatusCheckDurations.length} selected` : "All Durations"}
                          <Filter className="ml-2 h-4 w-4 opacity-60" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent className="w-56">
                        <DropdownMenuLabel>Filter by status check duration</DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        <DropdownMenuCheckboxItem
                          checked={selectedStatusCheckDurations.length === 0}
                          onCheckedChange={(checked) => {
                            if (checked) {
                              setSelectedStatusCheckDurations([]);
                            }
                          }}
                        >
                          All Durations
                        </DropdownMenuCheckboxItem>
                        <DropdownMenuSeparator />
                        {durations.map((duration) => (
                          <DropdownMenuCheckboxItem
                            key={duration}
                            checked={selectedStatusCheckDurations.includes(duration)}
                            onCheckedChange={() => {
                              const newDurations = selectedStatusCheckDurations.includes(duration)
                                ? selectedStatusCheckDurations.filter((d) => d !== duration)
                                : [...selectedStatusCheckDurations, duration];
                              setSelectedStatusCheckDurations(newDurations);
                              updateUrlFilters(selectedPriorities, selectedStatuses, selectedFollowUpDurations, searchTerm, newDurations);
                            }}
                          >
                            {duration}
                          </DropdownMenuCheckboxItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>

                    {selectedStatusCheckDurations.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-2 justify-end">
                        {selectedStatusCheckDurations.map((duration) => (
                          <Badge key={duration} variant="secondary" className="px-2 py-1">
                            <span>{duration}</span>
                            <button
                              type="button"
                              aria-label={`Remove ${duration}`}
                              className="ml-1 inline-flex h-4 w-4 items-center justify-center rounded hover:bg-muted/70"
                              onClick={() => {
                                const newDurations = selectedStatusCheckDurations.filter((d) => d !== duration);
                                setSelectedStatusCheckDurations(newDurations);
                                updateUrlFilters(selectedPriorities, selectedStatuses, selectedFollowUpDurations, searchTerm, newDurations);
                              }}
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div> */}

                  <div className="space-y-2">
                    <Label>Client Update</Label>
                    <Select
                      value={clientUpdateFilter}
                      onValueChange={(value: "all" | "updated" | "not-updated") => {
                        setClientUpdateFilter(value);
                        updateUrlFilters(
                          selectedPriorities,
                          selectedStatuses,
                          selectedFollowUpDurations,
                          searchTerm,
                          selectedStatusCheckDurations,
                          value,
                        );
                      }}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="All" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All</SelectItem>
                        <SelectItem value="updated">Updated Client</SelectItem>
                        <SelectItem value="not-updated">Not Updated Client</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <ServiceFilter
                    selectedIds={selectedServiceIds}
                    onChange={(ids) => {
                      setSelectedServiceIds(ids);
                      updateUrlFilters(
                        selectedPriorities,
                        selectedStatuses,
                        selectedFollowUpDurations,
                        searchTerm,
                        selectedStatusCheckDurations,
                        clientUpdateFilter,
                        ids,
                      );
                    }}
                  />
                </div>

                {/* Results Summary */}
                <div className="flex items-center justify-end gap-2 text-sm text-muted-foreground">
                  <Button
                    onClick={() => {
                      setSearchTerm("");
                      setSelectedPriorities([]);
                      setSelectedStatuses([]);
                      setSelectedFollowUpDurations([]);
                      setSelectedStatusCheckDurations([]);
                      setClientUpdateFilter("all");
                      setSelectedServiceIds([]);
                      updateUrlFilters([], [], [], "", [], "all", []);
                    }}
                    className="cursor-pointer hover:text-white text-white bg-[#f42b03] hover:bg-[#f42b03] rounded-lg px-4 py-2 shadow-none hover:shadow-lg transition-shadow duration-300"
                    variant="outline"
                  >
                    Clear
                  </Button>
                </div>
              </CardContent>
            </>
          )}
        </Card>
      </div>



      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Tasks ({totalTasks})
            </CardTitle>
            {/* <div className="flex items-center gap-2">
              <ArrowUpDown className="h-4 w-4 text-muted-foreground" />
              <Select value={sortBy} onValueChange={setSortBy}>
                <SelectTrigger className="w-32">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="a-z">A-Z</SelectItem>
                  <SelectItem value="z-a">Z-A</SelectItem>
                </SelectContent>
              </Select>
              <Select  >
                <SelectTrigger className="w-28">
                  <SelectValue className="text-black" placeholder="Priority" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                </SelectContent>
              </Select>
              <Select defaultValue="newest">
                <SelectTrigger className="w-32">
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


        {loading ? (<div className="flex justify-center items-center py-8">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
        ) : (
          <>
            <CardContent>
              <div className="rounded-md border">
                <Table className="table-fixed min-w-[900px]">
                  <colgroup>
                    {/* Task */}
                    <col className="w-[200px]" />
                    {/* Client */}
                    <col className="w-[140px]" />
                    {/* Ownership to */}
                    <col className="w-[140px]" />
                    {/* Priority */}
                    <col className="w-[100px]" />
                    {/* Due Date */}
                    <col className="w-[120px]" />
                    {/* Last Completion Date */}
                    <col className="w-[150px]" />
                    {/* Progress */}
                    <col className="w-[100px]" />
                    {/* Actions */}
                    <col className="w-[70px]" />
                  </colgroup>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Task</TableHead>
                      <TableHead>Client</TableHead>
                      <TableHead>Ownership to</TableHead>
                      <TableHead>Priority</TableHead>
                      <TableHead>{triggerView ? "Next Trigger" : "Due Date"}</TableHead>
                      <TableHead>Last Completion</TableHead>
                      <TableHead>{triggerView ? "Prev Progress" : "Progress"}</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>


                  <TableBody>
                    {currentTasks.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                          No tasks found matching your criteria.
                        </TableCell>
                      </TableRow>
                    ) : (
                      currentTasks.map((task) => {
                        const clientName = task.client
                          ? (task.client.clientType === "individual"
                            ? `${task.client.firstName} ${task.client.lastName}`
                            : (task.client.organizationName ?? "N/A"))
                          : "N/A";
                        const clientEmail = task.client?.email ?? "";
                        const owner =
                          task.ownerShipBy?.status?.toLowerCase() === "inactive"
                            ? task.assignedTo
                            : task.ownerShipBy ?? task.assignedTo;
                        const ownerName = owner?.name ?? "";
                        const ownerType = owner?.agentType ?? "";
                        return (
                          <TableRow
                            key={task.id}
                            onClick={() => router.push(`/task/${task.id}`)}
                            className={`cursor-pointer hover:bg-muted/50 ${durationStyles[task.followUpDuration ?? ""]?.row ?? ""} ${isOverdue(task.dueDate, task.status) ? "bg-red-50" : ""}`}
                          >
                            <TableCell className="overflow-hidden">
                              <div className="space-y-1">
                                <div className="font-medium truncate" title={task.title}>{task.title}</div>
                                {durationStyles[task.followUpDuration ?? ""] && (
                                  <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${durationStyles[task.followUpDuration ?? ""].badge}`}>
                                    {durationStyles[task.followUpDuration ?? ""].label}
                                  </span>
                                )}
                                {task.category && (
                                  <div className="text-xs mt-1 flex flex-wrap items-center gap-1">
                                    <span className="inline-block px-2 py-1 rounded bg-blue-100 text-blue-800 border border-blue-200">
                                      {task.category.name}
                                    </span>
                                    {task.category.status !== 'approved' && (
                                      <span
                                        className="inline-block px-2 py-1 rounded bg-amber-100 text-amber-800 border border-amber-200"
                                        title="This service is awaiting approval"
                                      >
                                        Service pending approval
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className="overflow-hidden">
                              <div className="space-y-1">
                                <div className="font-medium truncate" title={clientName === "N/A" ? undefined : clientName}>
                                  {clientName}
                                </div>
                                <div className="text-sm text-muted-foreground truncate" title={clientEmail}>{clientEmail}</div>
                              </div>
                            </TableCell>
                            <TableCell className="overflow-hidden">
                              <div className="flex items-center space-x-2">
                                <Avatar className="h-8 w-8">
                                  <AvatarFallback className="text-xs">
                                    {owner?.name
                                      .toUpperCase()
                                      .split(" ")
                                      .map((n) => n[0])
                                      .join("")}
                                  </AvatarFallback>
                                </Avatar>
                                <div>
                                  <div className="font-medium text-sm truncate" title={ownerName || undefined}>{ownerName}</div>
                                  <div className="text-xs text-muted-foreground truncate" title={ownerType || undefined}>{ownerType}</div>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell>{getPriorityBadge(task.priority)}</TableCell>
                            <TableCell>
                              {triggerView ? (
                                <>
                                  <div className="flex items-center gap-1">
                                    <Calendar className="h-4 w-4 text-muted-foreground" />
                                    <span className="font-medium">
                                      {task.triggerDate ? formatDate(task.triggerDate) : "N/A"}
                                    </span>
                                  </div>
                                  {task.nextDueDate && (
                                    <div className="text-xs text-muted-foreground mt-1">
                                      Due {formatDate(task.nextDueDate)}
                                    </div>
                                  )}
                                </>
                              ) : (
                                <div className="flex items-center gap-1">
                                  <Calendar className="h-4 w-4 text-muted-foreground" />
                                  <span className={isOverdue(task.dueDate, task.status) ? "text-red-600 font-medium" : ""}>
                                    {task.dueDate ? formatDate(task.dueDate) : "N/A"}
                                  </span>
                                </div>
                              )}
                              {task.dueDate && isOverdue(task.dueDate, task.status) && (
                                <Badge variant="destructive" className="text-xs mt-1">
                                  Overdue
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-1">
                                <Calendar className="h-4 w-4 text-muted-foreground" />
                                <span>
                                  {task.lastCompletedDate ? formatDate(task.lastCompletedDate) : "N/A"}
                                </span>
                              </div>
                            </TableCell>
                            <TableCell>
                              <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                  <span className="text-sm font-medium whitespace-normal break-words">{task.status}</span>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell
                              className="text-right overflow-visible"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" className="h-8 w-8 p-0">
                                    <span className="sr-only">Open menu</span>
                                    <MoreHorizontal className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                  <DropdownMenuItem asChild>
                                    <Link href={`/task/${task.id}`}>
                                      <Eye className="mr-2 h-4 w-4" />
                                      View Details
                                    </Link>
                                  </DropdownMenuItem>
                                  {/* Upcoming/Future rows are recurring tasks waiting
                                      for their trigger date, so they are usually
                                      inactive. They must still be editable (e.g. to
                                      change the next trigger date or schedule). */}
                                  {(task.active || triggerView) && (
                                    <DropdownMenuItem asChild>
                                      <Link href={`/task/${task.id}/edit`}>
                                        <Edit className="mr-2 h-4 w-4" />
                                        Edit Task
                                      </Link>
                                    </DropdownMenuItem>
                                  )}
                                  {task.active && (
                                    <DropdownMenuItem onClick={() => setTaskToConvert(task)}>
                                      <ArrowLeftRight className="mr-2 h-4 w-4" />
                                      {task.legislationId || task.retainershipId
                                        ? "Convert to Normal Task"
                                        : "Convert to Legislation Task"}
                                    </DropdownMenuItem>
                                  )}
                                  {(task.active || triggerView) && (
                                    <>
                                      <DropdownMenuSeparator />
                                      <DropdownMenuItem
                                        className="text-destructive"
                                        onClick={() => setTaskToDelete(task)}
                                      >
                                        <Trash2 className="mr-2 h-4 w-4" />
                                        Delete Task
                                      </DropdownMenuItem>
                                    </>
                                  )}

                                </DropdownMenuContent>
                              </DropdownMenu>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>



                </Table>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between space-x-2 py-4">
                  <div className="text-sm text-muted-foreground">
                    Page {currentPage} of {totalPages}
                  </div>
                  <div className="flex items-center space-x-2">
                    <Select value={itemsPerPage.toString()} onValueChange={handleItemsPerPageChange}>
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
                    <Button variant="outline" size="sm" onClick={() => handlePageChange(1)} disabled={currentPage === 1}>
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
                    {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                      const pageNumber = Math.max(1, Math.min(totalPages - 4, currentPage - 2)) + i
                      if (pageNumber <= totalPages) {
                        return (
                          <Button
                            key={pageNumber}
                            variant={currentPage === pageNumber ? "default" : "outline"}
                            size="sm"
                            onClick={() => handlePageChange(pageNumber)}
                          >
                            {pageNumber}
                          </Button>
                        )
                      }
                      return null
                    })}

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
          </>)}




      </Card>
      <AlertDialog open={!!taskToDelete} onOpenChange={() => setTaskToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the task and remove its data from our servers.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {taskToConvert && (
        <ConvertTaskDialog
          open={!!taskToConvert}
          onOpenChange={(open) => {
            if (!open) setTaskToConvert(null)
          }}
          taskId={taskToConvert.id}
          taskTitle={taskToConvert.title}
          isLegislationTask={Boolean(taskToConvert.legislationId || taskToConvert.retainershipId)}
          legislationTitle={taskToConvert.legislation?.title}
          onConverted={() => setReloadKey((key) => key + 1)}
        />
      )}
    </div >
  )
}
