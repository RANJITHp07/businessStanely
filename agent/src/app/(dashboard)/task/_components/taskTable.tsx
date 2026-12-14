"use client";
import { useState, useEffect } from "react";
import { fetchWithAuth } from "@/lib/fetchWithAuth";
import { FOLLOW_UP_GROUP, isInFollowUpGroup } from "@/lib/taskFollowUp";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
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
  AlertCircle,
  Calendar,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef } from "react";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DropdownMenuCheckboxItem } from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { FileText, Search, Filter, ArrowUpDown } from "lucide-react";
import Link from "next/link";

import { Task } from "@/types";
import { useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import { useTablePage } from "@/hooks/useTablePage";
import ServiceFilter from "./serviceFilter";
import { useAgentContext } from "@/lib/agent-context";
import {
  DailyTrackCell,
  DailyTrackDueNotice,
  needsDailyTrack,
  useDailyTrack,
} from "@/components/DailyTrackCell";

const priorities = ["All Priorities", "Low", "Medium", "High"];
const statuses = ["All Status", "To Do", "In Progress", "Instances", "Hold", "Completed", "Abandoned"];
const durations = ["24hr", "48hr", "1w"];

const durationStyles: Record<string, { label: string; row: string; badge: string }> = {
  "24hr": { label: "24 hr", row: "bg-blue-100/70 border-l-4 border-l-blue-500", badge: "bg-blue-600 text-white" },
  "48hr": { label: "48 hr", row: "bg-amber-100/70 border-l-4 border-l-amber-500", badge: "bg-amber-500 text-white" },
  "1w": { label: "1 week", row: "bg-purple-100/70 border-l-4 border-l-purple-500", badge: "bg-purple-600 text-white" },
};

export default function TasksTable() {
  const router = useRouter();
  const currentAgent = useAgentContext();
  const { entries: dailyTrack, setEntry: setDailyTrack } = useDailyTrack();
  // Hide the create entry point when the admin has revoked the permission.
  // Undefined while the agent is still loading, so default to showing it.
  const canCreateTask = currentAgent?.canCreateTask !== false;
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  // Multi-select priorities (empty = all priorities)
  const [selectedPriorities, setSelectedPriorities] = useState<string[]>([]);
  // Multi-select statuses (empty = all statuses)
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  // Multi-select follow up durations
  const [selectedFollowUpDurations, setSelectedFollowUpDurations] = useState<string[]>([]);
  // Multi-select status check durations
  const [selectedStatusCheckDurations, setSelectedStatusCheckDurations] = useState<string[]>([]);
  const [clientUpdateFilter, setClientUpdateFilter] = useState<"all" | "updated" | "not-updated">("all");
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState("a-z");
  const { currentPage, setCurrentPage, itemsPerPage, setItemsPerPage, clampToTotalPages } =
      useTablePage("agent-dashboard-task-_components-taskTable");
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Map a status query param into the select label used by this component
  const mapQueryToStatusLabel = (q: string | null) => {
    if (!q) return "All Status";
    const k = q.toLowerCase().replace(/[-_\s]/g, "");
    if (k.includes("todo") || k === "to") return "To Do";
    if (k.includes("progress") || k.includes("inprogress"))
      return "In Progress";
    if (k.includes("completed")) return "Completed";
    if (k.includes("followup") || k.includes("instance")) return "Instances";
    if (k.includes("hold")) return "Hold";
    if (k.includes("abandoned")) return "Abandoned";
    // Fallback: title-case the provided value
    return q
      .split(/[-_\s]/)
      .map((s) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase())
      .join(" ");
  };

  // Read ?status=... from the URL and apply it to the status filter on mount
  const searchParams = useSearchParams();
  useEffect(() => {
    try {
      const q = searchParams?.get("status");
      if (q) {
        const mapped = mapQueryToStatusLabel(q);
        setSelectedStatuses([mapped]);
        setCurrentPage(1);
      }
    } catch (e) {
      // ignore
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  useEffect(() => {
    const fetchTasks = async () => {
      try {
        // Get assignedToId and status from searchParams if available
        const assignedToId = searchParams?.get('assignedToId');
        const status = searchParams?.get('status');
        const retainershipTasks = searchParams?.get("retainershipTasks")
        const retainershipId = searchParams?.get("retainershipId")
        const trigger = searchParams?.get("trigger")
        const scope = searchParams?.get("scope")
        const statuses = searchParams?.get("statuses");
        const statusCheckDuration = searchParams?.get("statusCheckDuration");
        const clientUpdate = searchParams?.get("clientUpdate");
        const search = searchParams?.get("search");
        const priorities = searchParams?.get("priorities");
        const followUpDurations = searchParams?.get("followUpDurations");
        const serviceIds = searchParams?.get("serviceIds");
        const assignedBy = searchParams?.get("assignedBy");
        let url = '/api/tasks';
        const params = [];
        if (assignedToId) params.push(`assignedToId=${assignedToId}`);
        // Assigned Tasks "View more": work this agent handed to a junior.
        if (assignedBy) params.push(`assignedBy=${encodeURIComponent(assignedBy)}`);
        if (retainershipTasks) params.push(`retainershipTasks=${retainershipTasks}`);
        if (retainershipId) params.push(`retainershipId=${encodeURIComponent(retainershipId)}`);
        if (trigger) params.push(`trigger=${trigger}`);
        // Narrows the trigger query to standard (non-legislation,
        // non-retainership) tasks when the Future Tasks section links here.
        if (trigger && scope) params.push(`scope=${encodeURIComponent(scope)}`);
        // Trigger tasks are completed/inactive occurrences; a status filter
        // (e.g. the "New Task" section's "To Do") would wrongly empty the list.
        if (status && !trigger) params.push(`status=${encodeURIComponent(status)}`);
        if (statuses) params.push(`statuses=${encodeURIComponent(statuses)}`);
        if (statusCheckDuration) params.push(`statusCheckDuration=${encodeURIComponent(statusCheckDuration)}`);
        if (clientUpdate) params.push(`clientUpdate=${encodeURIComponent(clientUpdate)}`);
        if (search) params.push(`search=${encodeURIComponent(search)}`);
        if (priorities) params.push(`priorities=${encodeURIComponent(priorities)}`);
        if (followUpDurations) params.push(`followUpDurations=${encodeURIComponent(followUpDurations)}`);
        if (serviceIds) params.push(`serviceIds=${encodeURIComponent(serviceIds)}`);
        if (params.length) url += `?${params.join('&')}`;
        const response = await fetchWithAuth(url);
        if (response.ok) {
          const data = await response.json();
          setTasks(data.tasks || data); // Handle both formats
        } else {
          console.error("Failed to fetch tasks");
          setTasks([]); // Set to empty array on error
        }
      } catch (error) {
        console.error("Error fetching tasks:", error);
        setTasks([]); // Set to empty array on error
      } finally {
        setLoading(false);
      }
    };

    fetchTasks();
  }, [searchParams]);

  // Sort function
  const sortTasks = (tasks: Task[], sortBy: string) => {
    return [...tasks].sort((a, b) => {
      if (sortBy === "a-z") {
        return a.title.localeCompare(b.title);
      } else if (sortBy === "z-a") {
        return b.title.localeCompare(a.title);
      }
      return 0;
    });
  };

  // Filter tasks based on search and filters only (backend already filters approved tasks)
  const filteredTasks = (tasks || []).filter((task) => {
    console.log(task.client)
    const matchesSearch =
      task.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (task.client &&
        (task.client.name
        )
          ?.toLowerCase()
          .includes(searchTerm.toLowerCase())) ||
      (task.assignedTo &&
        task.assignedTo.name
          .toLowerCase()
          .includes(searchTerm.toLowerCase())) ||
      (task.description &&
        task.description.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesPriority =
      selectedPriorities.length === 0 ||
      selectedPriorities.map((p) => p.toLowerCase()).includes((task.priority || "").toLowerCase());
    // "Instances" is a group, not a stored status: its tasks stay In Progress,
    // so "In Progress" alone leaves them out, the same split the server makes.
    const inGroup = isInFollowUpGroup(task);
    const matchesStatus =
      selectedStatuses.length === 0 ||
      (selectedStatuses.includes(task.status) && !inGroup) ||
      (selectedStatuses.includes(FOLLOW_UP_GROUP) && inGroup);
    const matchesFollowUp = selectedFollowUpDurations.length === 0 || (task.followUpDuration && selectedFollowUpDurations.includes(task.followUpDuration));
    const matchesStatusCheck = selectedStatusCheckDurations.length === 0 || (task.statusCheckDuration && selectedStatusCheckDurations.includes(task.statusCheckDuration));

    return matchesSearch && matchesPriority && matchesStatus && matchesFollowUp && matchesStatusCheck;
  });

  // Apply sorting to filtered tasks
  const sortedTasks = filteredTasks;

  // Pagination logic
  const totalPages = Math.ceil(sortedTasks.length / itemsPerPage);

  useEffect(() => {
      clampToTotalPages(totalPages)
  }, [totalPages, clampToTotalPages]);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const currentTasks = sortedTasks.slice(startIndex, endIndex);

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
  };

  const handleItemsPerPageChange = (value: string) => {
    setItemsPerPage(Number.parseInt(value));
    setCurrentPage(1);
  };

  // Update URL when filters change
  const updateUrlFilters = (
    priorities: string[],
    statuses: string[],
    search: string,
    followUpDurations: string[],
    statusCheckDuration: string[],
    clientUpdate: "all" | "updated" | "not-updated" = clientUpdateFilter,
    serviceIds: string[] = selectedServiceIds,
  ) => {
    const params = new URLSearchParams();
    const assignedToId = searchParams.get("assignedToId");
    const retainershipTasks = searchParams?.get("retainershipTasks")
    const retainershipId = searchParams?.get("retainershipId")
    const trigger = searchParams?.get("trigger")
    // Dropping `scope` on a filter change turned the standard Future Tasks
    // list into the legislation one.
    const scope = searchParams?.get("scope")
    const assignedBy = searchParams?.get("assignedBy")
    if (assignedToId) params.set("assignedToId", assignedToId);
    if (assignedBy) params.set("assignedBy", assignedBy);
    if (retainershipTasks) params.set("retainershipTasks", retainershipTasks);
    if (retainershipId) params.set("retainershipId", retainershipId);
    if (trigger) params.set("trigger", trigger);
    if (trigger && scope) params.set("scope", scope);
    if (search) params.set("search", search);
    if (priorities.length > 0) params.set("priorities", priorities.join(","));
    if (statuses.length > 0) params.set("statuses", statuses.join(","));
    if (followUpDurations.length > 0) params.set("followUpDurations", followUpDurations.join(","));
    if (statusCheckDuration.length > 0) params.set("statusCheckDuration", statusCheckDuration.join(","));
    if (clientUpdate !== "all") params.set("clientUpdate", clientUpdate);
    if (serviceIds.length > 0) params.set("serviceIds", serviceIds.join(","));
    const newUrl = params.toString() ? `?${params.toString()}` : window.location.pathname;
    router.replace(newUrl);
  };

  // Load filters from URL on mount
  useEffect(() => {
    try {
      const urlSearch = searchParams?.get("search");
      const urlPriorities = searchParams?.get("priorities");
      const urlStatuses = searchParams?.get("statuses");
      const urlFollowUpDurations = searchParams?.get("followUpDurations");
      const urlStatusCheckDurations = searchParams?.get("statusCheckDuration");
      const urlClientUpdate = searchParams?.get("clientUpdate");
      const urlServiceIds = searchParams?.get("serviceIds");
      setSelectedServiceIds(urlServiceIds ? urlServiceIds.split(",").filter(Boolean) : []);

      if (urlSearch) setSearchTerm(urlSearch);
      if (urlPriorities) setSelectedPriorities(urlPriorities.split(","));
      if (urlStatuses) setSelectedStatuses(urlStatuses.split(","));
      if (urlFollowUpDurations) setSelectedFollowUpDurations(urlFollowUpDurations.split(","));
      if (urlStatusCheckDurations) setSelectedStatusCheckDurations(urlStatusCheckDurations.split(","));
      if (urlClientUpdate === "updated" || urlClientUpdate === "not-updated") {
        setClientUpdateFilter(urlClientUpdate);
      }
    } catch (e) {
      // ignore
    }
  }, [searchParams]);

  const getPriorityBadge = (priority: string) => {
    const colors = {
      low: "bg-green-100 text-green-800 border-green-200",
      medium: "bg-yellow-100 text-yellow-800 border-yellow-200",
      high: "bg-red-100 text-red-800 border-red-200",
    };

    const icons = {
      low: <AlertCircle className="w-3 h-3 mr-1" />,
      medium: <AlertCircle className="w-3 h-3 mr-1" />,
      high: <AlertCircle className="w-3 h-3 mr-1" />,
    };

    return (
      <Badge className={`${colors[priority as keyof typeof colors]} border`}>
        {icons[priority as keyof typeof icons]}
        {priority.charAt(0).toUpperCase() + priority.slice(1)}
      </Badge>
    );
  };

  const formatDate = (dateString: string | undefined) => {
    if (!dateString) return "N/A";
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const resetFilter = () => {
    setSearchTerm("");
    setSelectedPriorities([]);
    setSelectedStatuses([]);
  };

  // Multi-select status helpers
  const statusOptions = statuses.filter((s) => s !== "All Status");
  const toggleStatus = (status: string) => {
    setSelectedStatuses((prev) =>
      prev.includes(status) ? prev.filter((s) => s !== status) : [...prev, status]
    );
  };

  const isOverdue = (dueDate: string | undefined, status: string) => {
    if (!dueDate) return false;
    return new Date(dueDate) < new Date() && status !== "Completed";
  };

  // if (loading) {
  //     return <p>Loading...</p>;
  // }

  return (
    <>
      <div className="container mx-auto p-6 max-w-7xl">
        <div className="mb-8">
          <div className="flex  flex-col md:flex-row  justify-between md:items-center  mb-6 md:mb-4">
            <div>
              <h1 className="text-3xl font-bold">
                {searchParams.get("trigger") === "true"
                  ? searchParams.get("scope") === "standard"
                    ? "Future Tasks"
                    : "Upcoming Tasks"
                  : searchParams.get("assignedBy") === "me"
                    ? "Assigned Tasks"
                    : "Task Management"}
              </h1>
              <p className="text-muted-foreground mt-2">
                {searchParams.get("trigger") === "true"
                  ? "Recurring tasks waiting for their next trigger date"
                  : searchParams.get("assignedBy") === "me"
                    ? "Tasks you have assigned to your team"
                    : "Manage and track all legal tasks and assignments"}
              </p>
            </div>
            {(canCreateTask || searchParams.get("retainershipTasks")) && (
              <Link href={
                searchParams.get("retainershipTasks")
                  ? `/task/create?retainershipTasks=${searchParams.get("retainershipTasks")}`
                  : "/task/create"
              }
                className="flex justify-end">
                <Button className=" mt-[20px] md:mt-none   text-white rounded-lg px-4 py-2 flex items-center gap-2 cursor-pointer shadow-none hover:shadow-md transition-shadow duration-300">
                  <Plus className="h-4 w-4" />
                  Create Task
                </Button>
              </Link>
            )}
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
                  <CardDescription>
                    Filter and search through your tasks
                  </CardDescription>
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
                              updateUrlFilters(selectedPriorities, selectedStatuses, value, selectedFollowUpDurations, selectedStatusCheckDurations);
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
                                updateUrlFilters([], selectedStatuses, searchTerm, selectedFollowUpDurations, selectedStatusCheckDurations);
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
                                  updateUrlFilters(newPriorities, selectedStatuses, searchTerm, selectedFollowUpDurations, selectedStatusCheckDurations);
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
                                  updateUrlFilters(newPriorities, selectedStatuses, searchTerm, selectedFollowUpDurations, selectedStatusCheckDurations);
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
                                updateUrlFilters(selectedPriorities, [], searchTerm, selectedFollowUpDurations, selectedStatusCheckDurations);
                              }
                            }}
                          >
                            All Status
                          </DropdownMenuCheckboxItem>
                          <DropdownMenuSeparator />
                          {statusOptions.map((status) => (
                            <DropdownMenuCheckboxItem
                              key={status}
                              checked={selectedStatuses.includes(status)}
                              onCheckedChange={() => {
                                const newStatuses = selectedStatuses.includes(status)
                                  ? selectedStatuses.filter((s) => s !== status)
                                  : [...selectedStatuses, status];
                                setSelectedStatuses(newStatuses);
                                updateUrlFilters(selectedPriorities, newStatuses, searchTerm, selectedFollowUpDurations, selectedStatusCheckDurations);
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
                                  const newStatuses = selectedStatuses.filter((s) => s !== status);
                                  setSelectedStatuses(newStatuses);
                                  updateUrlFilters(selectedPriorities, newStatuses, searchTerm, selectedFollowUpDurations, selectedStatusCheckDurations);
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
                      <Label>Instance Duration</Label>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="outline" className="w-full justify-between">
                            {selectedFollowUpDurations.length ? `${selectedFollowUpDurations.length} selected` : "All Durations"}
                            <Filter className="ml-2 h-4 w-4 opacity-60" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent className="w-56">
                          <DropdownMenuLabel>Filter by instance duration</DropdownMenuLabel>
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
                                updateUrlFilters(selectedPriorities, selectedStatuses, searchTerm, newDurations, selectedStatusCheckDurations);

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
                                  updateUrlFilters(selectedPriorities, selectedStatuses, searchTerm, newDurations, selectedStatusCheckDurations);
                                }}
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>
                    {/* 
                    <div className="space-y-2">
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
                                updateUrlFilters(selectedPriorities, selectedStatuses, searchTerm, selectedFollowUpDurations, newDurations);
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
                                  updateUrlFilters(selectedPriorities, selectedStatuses, searchTerm, selectedFollowUpDurations, newDurations);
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
                            searchTerm,
                            selectedFollowUpDurations,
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
                        setCurrentPage(1);
                        updateUrlFilters(
                          selectedPriorities,
                          selectedStatuses,
                          searchTerm,
                          selectedFollowUpDurations,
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
                        updateUrlFilters([], [], "", [], [], "all", []);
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
                Tasks ({sortedTasks.length})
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
                  <Select>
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
                        <TableHead className="w-20 text-center whitespace-nowrap">Day Track</TableHead>
                        <TableHead>Task</TableHead>
                        <TableHead>Client</TableHead>
                        <TableHead>Assigned To</TableHead>
                        <TableHead>Priority</TableHead>
                        <TableHead>Due Date</TableHead>
                        <TableHead>Progress</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>

                    <TableBody>
                      {currentTasks.length === 0 ? (
                        <TableRow>
                          <TableCell
                            colSpan={8}
                            className="text-center py-8 text-muted-foreground"
                          >
                            No tasks found matching your criteria.
                          </TableCell>
                        </TableRow>
                      ) : (
                        currentTasks.map((task) => {
                          return (
                            <TableRow
                              key={task.id}
                              onClick={() => router.push(`/task/${task.id}`)}
                              className={`cursor-pointer hover:bg-muted/50 ${durationStyles[task.followUpDuration ?? ""]?.row ?? ""} ${isOverdue(task.dueDate, task.status) ? "bg-red-50" : ""}`}
                            >
                              <TableCell
                                className="w-12"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {needsDailyTrack(task, currentAgent?.id) ? (
                                  <DailyTrackCell
                                    taskId={task.id}
                                    entry={dailyTrack[task.id]}
                                    onSaved={setDailyTrack}
                                    onTaskChanged={(taskId, patch) =>
                                      setTasks((prev) =>
                                        prev?.map((t) => (t.id === taskId ? { ...t, ...patch } : t)) ?? prev,
                                      )
                                    }
                                  />
                                ) : null}
                              </TableCell>
                              <TableCell className="max-w-36 truncate overflow-hidden whitespace-nowrap">
                                <div className="space-y-1">
                                  <div className="font-medium">
                                    {task.title}
                                  </div>
                                  {durationStyles[task.followUpDuration ?? ""] && (
                                    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${durationStyles[task.followUpDuration ?? ""].badge}`}>
                                      {durationStyles[task.followUpDuration ?? ""].label}
                                    </span>
                                  )}
                                  <DailyTrackDueNotice
                                    task={task}
                                    agentId={currentAgent?.id}
                                    done={!!dailyTrack[task.id]}
                                  />
                                  {/* Show approved category only */}
                                  {task.category &&
                                    task.category.status === "approved" && (
                                      <div className="text-xs mt-1">
                                        <span className="inline-block px-2 py-1 rounded bg-blue-100 text-blue-800 border border-blue-200">
                                          {task.category.name}
                                        </span>
                                      </div>
                                    )}
                                </div>
                              </TableCell>
                              <TableCell>
                                <div className="space-y-1">
                                  <div className="font-medium">
                                    {task.client
                                      ? task.client.name || "N/A"
                                      : "N/A"}
                                  </div>
                                  <div className="text-sm text-muted-foreground">
                                    {task.client?.email}
                                  </div>
                                </div>
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center space-x-2">
                                  <Avatar className="h-8 w-8">
                                    <AvatarFallback className="text-xs">
                                      {task.assignedTo?.name
                                        .toUpperCase()
                                        .split(" ")
                                        .map((n) => n[0])
                                        .join("")}
                                    </AvatarFallback>
                                  </Avatar>
                                  <div>
                                    <div className="font-medium text-sm">
                                      {task.assignedTo?.name}
                                    </div>
                                    <div className="text-xs text-muted-foreground">
                                      {task.assignedTo?.agentType}
                                    </div>
                                  </div>
                                </div>
                              </TableCell>
                              <TableCell>
                                {getPriorityBadge(task.priority)}
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <Calendar className="h-4 w-4 text-muted-foreground" />
                                  <span
                                    className={
                                      isOverdue(task.dueDate, task.status)
                                        ? "text-red-600 font-medium"
                                        : ""
                                    }
                                  >
                                    {task.dueDate
                                      ? formatDate(task.dueDate)
                                      : "N/A"}
                                  </span>
                                </div>
                                {task.dueDate &&
                                  isOverdue(task.dueDate, task.status) && (
                                    <Badge
                                      variant="destructive"
                                      className="text-xs mt-1"
                                    >
                                      Overdue
                                    </Badge>
                                  )}
                              </TableCell>
                              <TableCell>
                                <div className="space-y-2">
                                  <div className="flex items-center justify-between">
                                    <span className="text-sm font-medium whitespace-normal break-words">
                                      {task.status}
                                    </span>
                                  </div>
                                </div>
                              </TableCell>
                              <TableCell
                                className="text-right"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button
                                      variant="ghost"
                                      className="h-8 w-8 p-0"
                                    >
                                      <span className="sr-only">Open menu</span>
                                      <MoreHorizontal className="h-4 w-4" />
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end">
                                    <DropdownMenuLabel>
                                      Actions
                                    </DropdownMenuLabel>
                                    <DropdownMenuItem asChild>
                                      <Link href={`/task/${task.id}`}>
                                        <Eye className="mr-2 h-4 w-4" />
                                        View Details
                                      </Link>
                                    </DropdownMenuItem>
                                    <DropdownMenuItem asChild>
                                      <Link href={`/task/${task.id}/edit`}>
                                        <Edit className="mr-2 h-4 w-4" />
                                        Edit Task
                                      </Link>
                                    </DropdownMenuItem>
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
      </div >
    </>
  );
}
