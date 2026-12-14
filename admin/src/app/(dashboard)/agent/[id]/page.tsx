"use client";

import { useState, useEffect, useRef, Fragment } from "react";
import { notFound, useParams, useRouter, useSearchParams } from "next/navigation";
import { SectionTable } from "@/components/SectionTable";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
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

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Progress } from "@/components/ui/progress";
import { countOverdue, countPendingTriggers, countRunning } from "@/lib/taskCounts";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  User,
  Mail,
  Phone,
  Users,
  FileText,
  LayoutDashboard,
  MoreHorizontal,
  Edit,
  Eye,
  Clock,
  TrendingUp,
  CheckCircle,
  Building2,
  PlusCircle,
  AlertTriangle,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  RotateCcw,
  UserCheck,
  CalendarDays,
  ArrowRight,
  KeyRound,
  UserX,
} from "lucide-react";
import { toast } from "react-toastify";
import { Agent, Client, Task } from "@/types";
import Link from "next/link";
import dynamic from "next/dynamic";
import { fetchWithAuth } from "@/lib/fetchWithAuth";
import { hasAdvisorRole, hasExecutionRole } from "@/lib/agentRole";
import { cn } from "@/lib/utils";
import RestoreAgentDialog from "@/app/(dashboard)/agent/_component/restoreAgentDialog";
import AgentCredentialsDialog from "@/app/(dashboard)/agent/_component/agentCredentialsDialog";
import { CommentEditor } from "@/components/CommentEditor";
import { FormattedComment } from "@/components/FormattedComment";

// These live in dashboard pages that also pull in recharts, so they load only
// when a Leads or Opportunity tab opens.
const ProspectTable = dynamic(() =>
  import("@/app/(sales)/dashboard/prospects/tables/page").then((m) => m.ProspectTable),
);
const ProspectsTable = dynamic(() =>
  import("@/app/(sales)/dashboard/opportunities/tables/page").then((m) => m.ProspectsTable),
);

type ActivityEntityType = "task" | "prospect" | "opportunity" | "enquiry" | "timeEntry";

interface AgentActivity {
  entityType: ActivityEntityType | null;
  entityId: string | null;
  entityTitle: string | null;
  content: string;
  createdAt: string;
  startTime: string | null;
  endTime: string | null;
}

interface ServiceRecord {
  id: string;
  note: string;
  createdAt: string;
  createdBy: {
    id: string;
    username: string;
    adminType: string;
  };
}

interface TransferAuditSummary {
  completedTaskCount?: number;
  taskStatusBreakdown?: Record<string, number>;
  assignedLeadsTransferredCount?: number;
  createdLeadsTransferredCount?: number;
  convertedLeadsCount?: number;
  opportunitiesClosedWonCount?: number;
  opportunitiesClosedLossCount?: number;
}

interface CurrentUser {
  id: string;
  username: string;
  email: string;
  adminType: "owner" | "admin";
}

interface AgentLegislation {
  id: string;
  title: string;
  description?: string;
  assignedAgent?: {
    id: string;
    name: string;
    email: string;
  };
  retainership?: {
    client?: Client | null;
    clientId?: string;
  };
  tasks?: Task[];
}

interface AgentClient extends Client {
  retainershipCount?: number;
  statusCounts?: Record<string, number>;
}

interface DashboardTaskItem {
  id: string;
  title: string;
  followUpDuration: string | null;
  clientName: string;
  referenceAt: string;
  expectedDuration?: string;
}

const EMPTY_DASHBOARD: DashboardStatusResponse = {
  notTouchedTasks: [],
  clientNotUpdatedTasks: [],
  followUpStatusNotDoneTasks: [],
  overdueTasks: [],
};

const EMPTY_SECTION_COUNTS: SectionCounts = {
  todo: 0,
  inprogress: 0,
  followup: 0,
  completed: 0,
  hold: 0,
};

/** The list endpoints send totals; the page only lists a few rows of each. */
type StatusSummary = { total: number; statusCounts: Record<string, number> };

function countStatuses(summary: StatusSummary, ...statuses: string[]) {
  return Object.entries(summary.statusCounts).reduce(
    (sum, [status, count]) =>
      statuses.includes(normalizeStatus(status)) ? sum + count : sum,
    0,
  );
}

interface DashboardStatusResponse {
  notTouchedTasks: DashboardTaskItem[];
  clientNotUpdatedTasks: DashboardTaskItem[];
  followUpStatusNotDoneTasks: DashboardTaskItem[];
  overdueTasks: DashboardTaskItem[];
}

function parseTaskResponse(data: Task[] | { tasks?: Task[] }) {
  return Array.isArray(data) ? data : data.tasks || [];
}

function getClientDisplayName(client?: Client | null) {
  if (!client) return "N/A";
  if (client.clientType === "organization") {
    return client.organizationName || client.name || "N/A";
  }
  const fullName = `${client.firstName || ""} ${client.lastName || ""}`.trim();
  return fullName || client.name || "N/A";
}

function getClientInitials(client?: Client | null) {
  if (!client) return "NA";
  if (client.clientType === "organization") {
    return (client.organizationName || client.name || "NA")
      .toUpperCase()
      .split(" ")
      .map((part) => part[0])
      .join("")
      .slice(0, 2);
  }
  return `${client.firstName?.[0] || ""}${client.lastName?.[0] || ""}`.toUpperCase() || "NA";
}

function getClientTypeBadge(type?: string) {
  if (type === "organization") {
    return <Badge className="bg-violet-100 text-violet-800 border-violet-200 border">Organization</Badge>;
  }

  return <Badge className="bg-blue-100 text-blue-800 border-blue-200 border">Individual</Badge>;
}

type SectionCounts = { todo: number; inprogress: number; followup: number; completed: number; hold: number };

function sumSections(counts: SectionCounts) {
  return counts.todo + counts.inprogress + counts.followup + counts.completed + counts.hold;
}

function normalizeStatus(value?: string) {
  return (value || "").toLowerCase().replace(/\s+/g, " ").trim();
}

// Comments can sit on a task, a lead, an opportunity or an enquiry, and each
// has its own detail route.
function activityHref(activity: AgentActivity, agentId: string) {
  if (!activity.entityId) return null;
  switch (activity.entityType) {
    case "task":
      return `/task/${activity.entityId}?agentId=${agentId}`;
    case "prospect":
      return `/dashboard/prospects/${activity.entityId}`;
    case "opportunity":
      return `/dashboard/opportunities/${activity.entityId}`;
    case "enquiry":
      return `/dashboard/enquiries/${activity.entityId}`;
    default:
      return null;
  }
}

const ACTIVITY_TYPE_LABELS: Record<ActivityEntityType, string> = {
  task: "Task",
  prospect: "Lead",
  opportunity: "Opportunity",
  enquiry: "Enquiry",
  timeEntry: "Time Entry",
};

// Only comments logged with a work session have start and end times.
function formatActivityTime(value: string | null) {
  if (!value) return "-";
  return new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatActivityDuration(activity: AgentActivity) {
  if (!activity.startTime || !activity.endTime) return "-";
  const minutes = Math.round(
    (new Date(activity.endTime).getTime() - new Date(activity.startTime).getTime()) / 60000
  );
  if (!(minutes > 0)) return "-";
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (hours === 0) return `${remainder}m`;
  return remainder === 0 ? `${hours}h` : `${hours}h ${remainder}m`;
}

/** When an interaction was logged, and the work session it covers. */
function ActivityTimeCell({ activity }: { activity: AgentActivity }) {
  const duration = formatActivityDuration(activity);
  const logged = new Date(activity.createdAt);
  return (
    <div className="min-w-[190px] space-y-1.5">
      <div className="flex items-center gap-1.5 text-sm font-medium whitespace-nowrap">
        <CalendarDays className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
        {logged.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
        <span className="text-muted-foreground font-normal">
          {logged.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
        </span>
      </div>
      {(activity.startTime || activity.endTime) && (
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="whitespace-nowrap" title="Start time">{formatActivityTime(activity.startTime)}</span>
          <ArrowRight className="h-3 w-3" aria-label="to" />
          <span className="whitespace-nowrap" title="End time">{formatActivityTime(activity.endTime)}</span>
          {duration !== "-" && (
            <Badge variant="secondary" className="ml-1 px-1.5 py-0 text-[11px] font-medium" title="Duration">
              {duration}
            </Badge>
          )}
        </div>
      )}
    </div>
  );
}

function groupActivitiesByDate(activities: AgentActivity[]) {
  return activities.reduce((acc, activity) => {
    // Store the ISO date string instead of localized string
    const date = new Date(activity.createdAt).toISOString().split('T')[0]; // "2024-01-15"
    if (!acc[date]) acc[date] = [];
    acc[date].push(activity);
    return acc;
  }, {} as Record<string, AgentActivity[]>);
}
function formatDateDMY(dateString: string) {
  if (!dateString) return "-";
  const d = new Date(dateString);
  if (isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("en-GB", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function toISODate(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDateDDMMYY(value: Date) {
  const day = String(value.getDate()).padStart(2, "0");
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const year = String(value.getFullYear()).slice(-2);
  return `${day}/${month}/${year}`;
}

function mergeTeamMembers(agentData: Agent) {
  const combinedMembers = [
    ...(agentData.subordinates || []),
    ...(agentData.advisorSubordinates || []),
  ];

  return combinedMembers.filter(
    (member, index, members) =>
      member.status?.trim().toLowerCase() !== "inactive" &&
      members.findIndex((candidate) => candidate.id === member.id) === index,
  );
}


export default function AgentDetails() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const id = params.id as string;
  const [agent, setAgent] = useState<Agent | null>(null);
  // The agent's latest delete or role removal that can still be undone.
  const [restorable, setRestorable] = useState<{
    kind: "delete" | "remove-role";
    removedRole: "execution" | "advisor" | null;
    mode: "transfer" | "soft-delete" | null;
    at: string;
  } | null>(null);
  const [restoreDialogOpen, setRestoreDialogOpen] = useState(false);
  const [credentialsDialogOpen, setCredentialsDialogOpen] = useState(false);
  const [savingLoginAccess, setSavingLoginAccess] = useState(false);
  // The agent's standard tasks: the newest three of each section plus totals.
  const [agentTaskSections, setAgentTaskSections] = useState<Record<string, Task[]>>({});
  const [standardSectionCounts, setStandardSectionCounts] = useState<SectionCounts>(EMPTY_SECTION_COUNTS);
  const [agentTasksTotal, setAgentTasksTotal] = useState(0);
  // The agent's retainership tasks: the newest three of each section plus totals.
  const [retainershipTaskSections, setRetainershipTaskSections] = useState<Record<string, Task[]>>({});
  const [retainershipSectionCounts, setRetainershipSectionCounts] = useState<SectionCounts>(EMPTY_SECTION_COUNTS);
  const [agentTriggerTasks, setAgentTriggerTasks] = useState<Task[]>([]);
  // Only the first rows of future triggers are fetched; this is the full count.
  const [agentTriggerTotal, setAgentTriggerTotal] = useState(0);
  const [agentStandardFutureTasks, setAgentStandardFutureTasks] = useState<Task[]>([]);
  // Only the first rows of future tasks are fetched; this is the full count.
  const [agentStandardFutureTotal, setAgentStandardFutureTotal] = useState(0);
  // Tasks this agent assigned to a junior: the newest few per status, keyed
  // "todo" | "inprogress" | "followup" | "completed" | "hold", plus each section's size.
  const [assignedTaskSections, setAssignedTaskSections] = useState<Record<string, Task[]>>({});
  const [assignedSectionCounts, setAssignedSectionCounts] = useState<SectionCounts>(EMPTY_SECTION_COUNTS);
  const [agentLegislations, setAgentLegislations] = useState<AgentLegislation[]>([]);
  const [legislationPage, setLegislationPage] = useState(1);
  const [legislationPageSize] = useState(10);
  const [legislationTotal, setLegislationTotal] = useState(0);
  const [agentClients, setAgentClients] = useState<AgentClient[]>([]);
  const [agentLeads, setAgentLeads] = useState<Task[]>([]);
  const [agentOpportunities, setAgentOpportunities] = useState<Task[]>([]);
  const [leadSummary, setLeadSummary] = useState<StatusSummary>({ total: 0, statusCounts: {} });
  const [opportunitySummary, setOpportunitySummary] = useState<StatusSummary>({ total: 0, statusCounts: {} });
  const [teamMembers, setTeamMembers] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  // Covers the task list behind the stats, and the leads and opportunities.
  const [tasksLoading, setTasksLoading] = useState(true);
  // Covers the rest of the Tasks tab, which loads when the tab is first opened.
  const [tasksTabLoading, setTasksTabLoading] = useState(true);
  const loadedSections = useRef(new Set<string>());
  const [activeTab, setActiveTab] = useState<string>(searchParams.get("tab") || "details");
  const [taskOverviewTab, setTaskOverviewTab] = useState("standard-tasks");
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardData, setDashboardData] = useState<DashboardStatusResponse>(EMPTY_DASHBOARD);
  const [dashboardDate, setDashboardDate] = useState<Date | undefined>(
    () => new Date(),
  );

  // Keep activeTab in sync with the tab query param
  useEffect(() => {
    // Only a URL change moves the tab. Reacting to activeTab as well put a click
    // straight back on the old tab until the router caught up with the URL, and
    // `location` rather than `searchParams` so a late update cannot undo a newer click.
    const tabParam = new URLSearchParams(window.location.search).get("tab");
    if (tabParam) setActiveTab(tabParam);
  }, [searchParams]);
  const [activities, setActivities] = useState<AgentActivity[]>([]);
  const [activitiesLoading, setActivitiesLoading] = useState(true);
  const [serviceRecords, setServiceRecords] = useState<ServiceRecord[]>([]);
  const [serviceRecordsLoading, setServiceRecordsLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [newNote, setNewNote] = useState("");
  const [addingNote, setAddingNote] = useState(false);
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const parseLatestTransferAudit = (
    records: ServiceRecord[],
  ): TransferAuditSummary | null => {
    for (const record of records) {
      if (!record.note?.startsWith("AUTO_TRANSFER_AUDIT ")) continue;

      const jsonPayload = record.note.replace("AUTO_TRANSFER_AUDIT ", "").trim();
      try {
        const parsed = JSON.parse(jsonPayload) as TransferAuditSummary;
        return parsed;
      } catch (error) {
        console.error("Failed to parse transfer audit summary:", error);
      }
    }

    return null;
  };

  useEffect(() => {
    // Load current user from localStorage
    const userStr = localStorage.getItem("user");
    if (userStr) {
      try {
        const userData = JSON.parse(userStr);
        setCurrentUser(userData);
      } catch (err) {
        console.error("Error parsing user data:", err);
      }
    }
  }, []);

  const fetchDashboardStatus = async (date?: Date) => {
    try {
      setDashboardLoading(true);
      const params = new URLSearchParams({ assignedToId: id });
      if (date) params.set("date", toISODate(date));
      const response = await fetchWithAuth(`/api/agents/dashboard-status?${params.toString()}`);
      if (response.ok) {
        const data = (await response.json()) as DashboardStatusResponse;
        setDashboardData({
          notTouchedTasks: data.notTouchedTasks || [],
          clientNotUpdatedTasks: data.clientNotUpdatedTasks || [],
          followUpStatusNotDoneTasks: data.followUpStatusNotDoneTasks || [],
          overdueTasks: data.overdueTasks || [],
        });
      } else {
        setDashboardData(EMPTY_DASHBOARD);
      }
    } catch (error) {
      console.error("Error fetching dashboard status:", error);
      setDashboardData(EMPTY_DASHBOARD);
    } finally {
      setDashboardLoading(false);
    }
  };

  const fetchAgentLegislations = async (page = 1) => {
    if (!id) return;
    try {
      const response = await fetchWithAuth(
        `/api/legislation?assignedAgent=${id}&lite=true&page=${page}&pageSize=${legislationPageSize}`
      );
      if (response.ok) {
        const data = await response.json();
        setAgentLegislations(data.data || []);
        setLegislationTotal(data.total || 0);
        setLegislationPage(page);
      } else {
        setAgentLegislations([]);
        setLegislationTotal(0);
      }
    } catch (error) {
      console.error("Error fetching agent legislations:", error);
      setAgentLegislations([]);
      setLegislationTotal(0);
    }
  };

  useEffect(() => {
    if (!id) return;
    fetchWithAuth(`/api/agents/${id}/restore`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => setRestorable(data?.restorable ?? null))
      .catch(() => setRestorable(null));
  }, [id]);

  useEffect(() => {
    if (!id) return;
    const fetchAgent = async () => {
      try {
        const response = await fetch(`/api/agents/${id}?view=details`);
        if (response.ok) {
          const data = await response.json();
          setAgent(data);

          const tabParam = searchParams.get("tab");
          const hasExecutionAccess = hasExecutionRole(data?.agentRole);
          const hasAdvisorAccess = hasAdvisorRole(data?.agentRole);

          if (!tabParam) {
            setActiveTab(
              hasExecutionAccess ? "dashboard" : "leads",
            );
          }

          // The page renders now; each tab has its own loading state.
          setTeamMembers(mergeTeamMembers(data));
          setLoading(false);

          const dataRequests: Promise<void>[] = [];

          if (hasExecutionAccess) {
            dataRequests.push(fetchAgentTasks());
          }

          if (hasAdvisorAccess) {
            dataRequests.push(fetchAgentLeads(), fetchAgentOpportunity());
          }

          if (dataRequests.length > 0) {
            await Promise.all(dataRequests);
          }
        } else {
          notFound();
        }
      } catch (error) {
        console.error("Error fetching agent:", error);
        notFound();
      } finally {
        setTasksLoading(false);
        setLoading(false);
      }
    };

    const fetchAgentTasks = async () => {
      try {
        const response = await fetch(`/api/tasks?assignedToId=${id}&summary=true&limit=3&view=section`);
        if (response.ok) {
          const data = await response.json();
          setAgentTaskSections(data.sections || {});
          setStandardSectionCounts(data.sectionCounts);
          setAgentTasksTotal(data.counts?.total ?? 0);
        }
      } catch (error) {
        console.error("Error fetching agent tasks:", error);
      }
    };

    const fetchAgentLeads = async () => {
      try {
        const response = await fetch(`/api/prospects?assignedAgentId=${id}&view=agent-summary`);
        if (response.ok) {
          const data = await response.json();
          setAgentLeads(data.prospects);
          setLeadSummary({ total: data.total, statusCounts: data.statusCounts });
        }
      } catch (error) {
        console.error("Error fetching agent leads:", error);
      }
    };

    const fetchAgentOpportunity = async () => {
      try {
        const response = await fetch(`/api/opportunities?assignedAgentId=${id}&view=agent-summary`);
        if (response.ok) {
          const data = await response.json();
          setAgentOpportunities(data.opportunities);
          setOpportunitySummary({ total: data.total, statusCounts: data.statusCounts });
        }
      } catch (error) {
        console.error("Error fetching agent opportunities:", error);
      }
    };

    fetchAgent();
  }, [id]);

  // Data only one tab shows is fetched when that tab first opens, so the page
  // does not pay for every tab up front.
  useEffect(() => {
    if (!agent || agent.id !== id) return;

    // The API already holds back completed recurring rows (those belong to
    // Future Triggers); completed one-offs stay in Completed.
    const fetchAgentRetainershipTasks = async () => {
      try {
        const response = await fetchWithAuth(
          `/api/tasks?assignedToId=${id}&retainershipTasks=true&summary=true&limit=3&view=section`,
        );
        if (response.ok) {
          const data = await response.json();
          setRetainershipTaskSections(data.sections || {});
          setRetainershipSectionCounts({ ...EMPTY_SECTION_COUNTS, ...data.sectionCounts });
        } else {
          setRetainershipTaskSections({});
          setRetainershipSectionCounts(EMPTY_SECTION_COUNTS);
        }
      } catch (error) {
        console.error("Error fetching agent retainership tasks:", error);
        setRetainershipTaskSections({});
        setRetainershipSectionCounts(EMPTY_SECTION_COUNTS);
      }
    };

    // `trigger=true` now returns the full future-trigger set (scheduled
    // legislation tasks that are deactivated or completed), so this matches
    // what the section's "View more" link opens on /task.
    const fetchAgentTriggerTasks = async () => {
      try {
        const response = await fetchWithAuth(
          `/api/tasks?assignedToId=${id}&trigger=true&page=1&limit=3&view=section`,
        );
        const data = response.ok ? await response.json() : null;
        const rows = data ? parseTaskResponse(data) : [];
        setAgentTriggerTasks(rows);
        setAgentTriggerTotal(typeof data?.total === "number" ? data.total : rows.length);
      } catch (error) {
        console.error("Error fetching agent trigger tasks:", error);
        setAgentTriggerTasks([]);
        setAgentTriggerTotal(0);
      }
    };

    // Normal tasks waiting on their trigger date (scheduled to start later, or
    // completed and due to recur). Only the section's first rows are shown.
    const fetchAgentStandardFutureTasks = async () => {
      try {
        const response = await fetchWithAuth(
          `/api/tasks?assignedToId=${id}&trigger=standard&page=1&limit=3&view=section`,
        );

        const data = response.ok ? await response.json() : null;
        const rows = data ? parseTaskResponse(data) : [];
        setAgentStandardFutureTasks(rows);
        setAgentStandardFutureTotal(
          typeof data?.total === "number" ? data.total : rows.length,
        );
      } catch (error) {
        console.error("Error fetching agent future tasks:", error);
        setAgentStandardFutureTasks([]);
        setAgentStandardFutureTotal(0);
      }
    };

    // Work this agent owns (ownerShipId) but handed to someone else. Summary
    // mode returns the first rows of each status section and each section's
    // size, which is all the tab shows; "View more" opens the full list.
    const fetchAgentAssignedTasks = async () => {
      try {
        const response = await fetchWithAuth(
          `/api/tasks?assignedById=${id}&summary=true&limit=3&view=section`,
        );
        if (response.ok) {
          const data = await response.json();
          setAssignedTaskSections(data.sections || {});
          setAssignedSectionCounts({ ...EMPTY_SECTION_COUNTS, ...data.sectionCounts });
        } else {
          setAssignedTaskSections({});
          setAssignedSectionCounts(EMPTY_SECTION_COUNTS);
        }
      } catch (error) {
        console.error("Error fetching agent assigned tasks:", error);
        setAssignedTaskSections({});
        setAssignedSectionCounts(EMPTY_SECTION_COUNTS);
      }
    };

    const fetchAgentClients = async () => {
      try {
        const response = await fetchWithAuth(`/api/clients?assignedToId=${id}&view=agent-table`);
        if (response.ok) {
          const data = await response.json();
          setAgentClients(data || []);
        } else {
          setAgentClients([]);
        }
      } catch (error) {
        console.error("Error fetching agent clients:", error);
        setAgentClients([]);
      }
    };

    const fetchAgentActivities = async () => {
      try {
        const response = await fetch(
          `/api/comments/agent-activities?agentId=${id}`
        );
        if (response.ok) {
          const data = await response.json();
          setActivities(data);
        }
      } catch (error) {
        console.error("Error fetching agent activities:", error);
      } finally {
        setActivitiesLoading(false);
      }
    };

    const fetchServiceRecords = async () => {
      try {
        setServiceRecordsLoading(true);
        const response = await fetchWithAuth(`/api/agents/${id}/service-records`);

        if (response.ok) {
          const data = await response.json();
          setServiceRecords(data.serviceRecords || []);
        } else if (response.status === 401) {
          console.error('Unauthorized access to service records');
          setServiceRecords([]);
        } else {
          console.error('Failed to fetch service records');
          setServiceRecords([]);
        }
      } catch (error) {
        console.error("Error fetching service records:", error);
        setServiceRecords([]);
      } finally {
        setServiceRecordsLoading(false);
      }
    };

    const loadOnce = (section: string, load: () => void) => {
      const key = `${id}:${section}`;
      if (loadedSections.current.has(key)) return;
      loadedSections.current.add(key);
      load();
    };

    if (activeTab === "dashboard" && hasExecutionRole(agent.agentRole)) {
      loadOnce("dashboard", () => fetchDashboardStatus(new Date()));
    }
    if (activeTab === "tasks" && hasExecutionRole(agent.agentRole)) {
      loadOnce("tasks", () => {
        setTasksTabLoading(true);
        Promise.all([
          fetchAgentAssignedTasks(),
          fetchAgentRetainershipTasks(),
          fetchAgentTriggerTasks(),
          fetchAgentStandardFutureTasks(),
          fetchAgentLegislations(),
          fetchAgentClients(),
        ]).finally(() => setTasksTabLoading(false));
      });
    }
    if (activeTab === "activities") loadOnce("activities", fetchAgentActivities);
    // An inactive agent's stats come from the transfer audit in these records.
    if (activeTab === "service-records" || agent.status === "inactive") {
      loadOnce("service-records", fetchServiceRecords);
    }
  }, [activeTab, agent, id]);

  // const getPriorityBadge = (priority: string) => {
  //   const colors = {
  //     Low: "bg-green-100 text-green-800 border-green-200",
  //     Medium: "bg-yellow-100 text-yellow-800 border-yellow-200",
  //     High: "bg-red-100 text-red-800 border-red-200",
  //     low: "bg-green-100 text-green-800 border-green-200",
  //     medium: "bg-yellow-100 text-yellow-800 border-yellow-200",
  //     high: "bg-red-100 text-red-800 border-red-200",
  //   };

  //   return (
  //     <Badge
  //       className={`${
  //         colors[priority as keyof typeof colors] ||
  //         "bg-gray-100 text-gray-800 border-gray-200"
  //       } border`}
  //     >
  //       {priority.charAt(0).toUpperCase() + priority.slice(1)}
  //     </Badge>
  //   );
  // };

  // const getStatusBadge = (status: string) => {
  //   const colors = {
  //     "To Do": "bg-gray-100 text-gray-800 border-gray-200",
  //     "In Progress": "bg-blue-100 text-blue-800 border-blue-200",
  //     Completed: "bg-green-100 text-green-800 border-green-200",
  //     Done: "bg-green-100 text-green-800 border-green-200",
  //     Pending: "bg-yellow-100 text-yellow-800 border-yellow-200",
  //     Overdue: "bg-red-100 text-red-800 border-red-200",
  //   };

  //   const icons = {
  //     "To Do": <Clock className="w-3 h-3 mr-1" />,
  //     "In Progress": <AlertTriangle className="w-3 h-3 mr-1" />,
  //     Completed: <CheckCircle className="w-3 h-3 mr-1" />,
  //     Done: <CheckCircle className="w-3 h-3 mr-1" />,
  //     Pending: <Clock className="w-3 h-3 mr-1" />,
  //     Overdue: <AlertTriangle className="w-3 h-3 mr-1" />,
  //   };

  //   return (
  //     <Badge
  //       className={`${
  //         colors[status as keyof typeof colors] ||
  //         "bg-gray-100 text-gray-800 border-gray-200"
  //       } border`}
  //     >
  //       {icons[status as keyof typeof icons] || (
  //         <Clock className="w-3 h-3 mr-1" />
  //       )}
  //       {status}
  //     </Badge>
  //   );
  // };

  const getAgentTypeBadge = (type: string) => {
    const colors = {
      "Senior Partner": "bg-purple-100 text-purple-800",
      Partner: "bg-blue-100 text-blue-800",
      Associate: "bg-green-100 text-green-800",
      "Junior Associate": "bg-yellow-100 text-yellow-800",
      Paralegal: "bg-orange-100 text-orange-800",
    };

    return (
      <Badge
        className={
          colors[type as keyof typeof colors] || "bg-gray-100 text-gray-800"
        }
      >
        {type}
      </Badge>
    );
  };

  // const formatDate = (dateString: string) => {
  //   return new Date(dateString).toLocaleDateString("en-US", {
  //     year: "numeric",
  //     month: "long",
  //     day: "numeric",
  //   });
  // };

  const handleAddNote = async () => {
    if (!newNote.trim() || !currentUser) return;

    setAddingNote(true);
    try {
      const response = await fetchWithAuth(`/api/agents/${id}/service-records`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          note: newNote
        }),
      });

      if (response.ok) {
        const data = await response.json();
        setServiceRecords([data.serviceRecord, ...serviceRecords]);
        setNewNote("");
      } else {
        const errorData = await response.json().catch(() => ({ error: "Unknown error" }));
        console.error("Failed to add service record:", errorData.error);
        alert(errorData.error || "Failed to add service record");
      }
    } catch (error) {
      console.error("Error adding service record:", error);
      if (error instanceof Error && error.message !== "Unauthorized") {
        alert("Error adding service record. Please try again.");
      }
      // Don't show alert for Unauthorized as fetchWithAuth handles the redirect
    } finally {
      setAddingNote(false);
    }
  };

  const toggleLoginAccess = async () => {
    if (!agent) return;
    const loginDisabled = !agent.loginDisabled;
    setSavingLoginAccess(true);
    try {
      const response = await fetchWithAuth(`/api/agents/${agent.id}/login-access`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ loginDisabled }),
      });
      if (!response.ok) throw new Error("Request failed");
      setAgent((prev) => (prev ? { ...prev, loginDisabled } : prev));
      toast.success(loginDisabled ? "Agent is now inactive" : "Agent is active again");
    } catch (error) {
      console.error("Error changing agent login access:", error);
      toast.error("Failed to update agent");
    } finally {
      setSavingLoginAccess(false);
    }
  };

  if (loading) {
    return (
      <>
        <div className="container mx-auto p-6 max-w-7xl">
          {/* Header Skeleton */}
          <div className="mb-8">
            <div className="flex flex-col md:flex-row justify-between md:items-center mb-6 md:mb-4">
              <div>
                <Skeleton className="h-8 w-40 mb-2" />
                <Skeleton className="h-5 w-80" />
              </div>
              <Skeleton className="h-10 w-32 mt-[20px] md:mt-0" />
            </div>
            <Card>
              <CardContent className="p-6">
                <div className="space-y-4">
                  <Skeleton className="h-6 w-1/2 mb-2" />
                  <Skeleton className="h-4 w-full mb-4" />
                  <div className="flex flex-col md:flex-row md:items-center gap-4 md:gap-6 p-0 md:p-4 bg-muted/30 rounded-lg">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-4 w-40 md:ml-auto" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
          {/* Tabs Skeleton */}
          <Skeleton className="h-10 w-full mb-6" />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              <Card>
                <CardHeader>
                  <Skeleton className="h-6 w-40" />
                </CardHeader>
                <CardContent className="space-y-4">
                  <Skeleton className="h-4 w-full mb-2" />
                  <Skeleton className="h-4 w-full mb-2" />
                  <Skeleton className="h-4 w-full mb-2" />
                  <Skeleton className="h-4 w-full" />
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <Skeleton className="h-6 w-40" />
                </CardHeader>
                <CardContent className="space-y-4">
                  <Skeleton className="h-4 w-full mb-2" />
                  <Skeleton className="h-4 w-full mb-2" />
                  <Skeleton className="h-4 w-full" />
                </CardContent>
              </Card>
            </div>
            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <Skeleton className="h-6 w-40" />
                </CardHeader>
                <CardContent className="space-y-4">
                  <Skeleton className="h-4 w-full mb-2" />
                  <Skeleton className="h-3 w-full" />
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </>
    );
  }

  if (!agent) {
    return notFound();
  }

  const showExecutionTabs = hasExecutionRole(agent.agentRole);
  const showAdvisorTabs = hasAdvisorRole(agent.agentRole);
  const tabCount = 4 + (showExecutionTabs ? 2 : 0) + (showAdvisorTabs ? 2 : 0);
  // Each section lists only its newest three rows, so the section labels carry
  // the real counts and each tab's total is the sum of its sections.
  const standardTasksTotal = sumSections(standardSectionCounts);
  const retainershipTasksTotal = sumSections(retainershipSectionCounts);
  const assignedTasksTotal = sumSections(assignedSectionCounts);
  // Tab labels show open work only; completed rows stay listed in their section.
  const standardOpenTasks = standardTasksTotal - standardSectionCounts.completed;
  const retainershipOpenTasks = retainershipTasksTotal - retainershipSectionCounts.completed;
  const assignedOpenTasks = assignedTasksTotal - assignedSectionCounts.completed;

  const transferAuditSummary =
    agent.status === "inactive" ? parseLatestTransferAudit(serviceRecords) : null;

  const isAdvisorOnly = showAdvisorTabs && !showExecutionTabs;
  const isDualRole = showAdvisorTabs && showExecutionTabs;

  const statusCounts: Record<string, number> = {
    Completed: standardSectionCounts.completed,
    "To Do": standardSectionCounts.todo,
    "In Progress": standardSectionCounts.inprogress,
    Instances: standardSectionCounts.followup,
    Hold: standardSectionCounts.hold,
  };

  const taskStatusBreakdown = transferAuditSummary?.taskStatusBreakdown || {};
  const staticTotalTasks = Object.values(taskStatusBreakdown).reduce(
    (total, count) => total + Number(count || 0),
    0,
  );
  const staticCompletedTasks = Number(transferAuditSummary?.completedTaskCount || 0);

  const totalTasksForStats =
    agent.status === "inactive" ? staticTotalTasks : agentTasksTotal;
  const completedForStats =
    agent.status === "inactive"
      ? staticCompletedTasks
      : statusCounts["Completed"] || 0;
  const completionRateForStats =
    totalTasksForStats > 0
      ? Math.round((completedForStats / totalTasksForStats) * 100)
      : 0;

  const liveTotalLeads = leadSummary.total;
  const liveConvertedLeads = countStatuses(leadSummary, "converted");
  const liveClosedWon = countStatuses(opportunitySummary, "closed as won");
  const liveClosedLoss = countStatuses(opportunitySummary, "closed as loss", "closed as lost");

  const staticTotalLeads = Number(
    transferAuditSummary?.assignedLeadsTransferredCount || 0,
  );
  const staticConvertedLeads = Number(
    transferAuditSummary?.convertedLeadsCount || 0,
  );
  const staticClosedWon = Number(
    transferAuditSummary?.opportunitiesClosedWonCount || 0,
  );
  const staticClosedLoss = Number(
    transferAuditSummary?.opportunitiesClosedLossCount || 0,
  );

  const totalLeadsForStats =
    agent.status === "inactive" ? staticTotalLeads : liveTotalLeads;
  const convertedLeadsForStats =
    agent.status === "inactive" ? staticConvertedLeads : liveConvertedLeads;
  const closedWonForStats =
    agent.status === "inactive" ? staticClosedWon : liveClosedWon;
  const closedLossForStats =
    agent.status === "inactive" ? staticClosedLoss : liveClosedLoss;
  const conversionRateForStats =
    totalLeadsForStats > 0
      ? Math.round((convertedLeadsForStats / totalLeadsForStats) * 100)
      : 0;
  const advisorSuccessCountForStats = convertedLeadsForStats + closedWonForStats;
  const advisorSuccessRateForStats =
    totalLeadsForStats > 0
      ? Math.round((advisorSuccessCountForStats / totalLeadsForStats) * 100)
      : 0;

  const formatDashboardDateTimeWithTime = (value?: string | null) => {
    if (!value) return "-";
    const date = new Date(value);
    if (isNaN(date.getTime())) return "-";
    return `${formatDateDDMMYY(date)} ${date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
  };

  const renderDashboardTable = (
    title: string,
    description: string,
    rows: DashboardTaskItem[],
    accentColor: string = "border-l-gray-300",
    referenceLabel: string = "Last Relevant Interaction",
    showFollowUp: boolean = true,
    showClientUpdate: boolean = false,
  ) => {
    return (
      <Card className={`border-l-4 h-[560px] min-w-[560px] ${accentColor}`}>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-semibold">{title}</CardTitle>
            <Badge
              variant={rows.length > 0 ? "destructive" : "secondary"}
              className="text-xs px-2 py-0.5"
            >
              {rows.length} {rows.length === 1 ? "task" : "tasks"}
            </Badge>
          </div>
          <CardDescription className="text-xs leading-snug">{description}</CardDescription>
        </CardHeader>
        <CardContent className="pt-0">
          {rows.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
              <CheckCircle className="h-8 w-8 mb-2 text-green-400" />
              <p className="text-sm font-medium">All clear</p>
              <p className="text-xs">No tasks require attention</p>
            </div>
          ) : (
            <div className="rounded-md border overflow-hidden">
              <div className="h-[420px] overflow-y-auto overflow-x-auto no-scrollbar">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/40 hover:bg-muted/40">
                      <TableHead className="text-xs font-semibold w-8">#</TableHead>
                      <TableHead className="text-xs font-semibold">Task</TableHead>
                      <TableHead className="text-xs font-semibold max-w-32">Client</TableHead>
                      <TableHead className="text-xs font-semibold">{referenceLabel}</TableHead>
                      {showFollowUp && <TableHead className="text-xs font-semibold">Instance</TableHead>}
                      {showClientUpdate && <TableHead className="text-xs font-semibold">Client Update</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((item, idx) => (
                      <TableRow
                        key={item.id}
                        className="cursor-pointer hover:bg-muted/50 transition-colors"
                        onClick={() => router.push(`/task/${item.id}`)}
                      >
                        <TableCell className="text-xs text-muted-foreground">{idx + 1}</TableCell>
                        <TableCell className="font-medium text-sm max-w-32 truncate">{item.title}</TableCell>
                        <TableCell className="text-sm max-w-24 truncate">{item.clientName || "N/A"}</TableCell>
                        <TableCell className="text-sm">{formatDashboardDateTimeWithTime(item.referenceAt)}</TableCell>
                        {showFollowUp && (
                          <TableCell className="text-sm">
                            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${item.followUpDuration === "24hr" ? "bg-blue-100 text-blue-700" :
                              item.followUpDuration === "48hr" ? "bg-amber-100 text-amber-700" :
                                item.followUpDuration === "1w" ? "bg-purple-100 text-purple-700" :
                                  "bg-gray-100 text-gray-500"
                              }`}>{(item.followUpDuration && item.followUpDuration !== "Working" ? item.followUpDuration : "Normal")}</span>
                          </TableCell>
                        )}
                        {showClientUpdate && (
                          <TableCell className="text-sm">
                            <span
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${item.expectedDuration === "24hr" ? "bg-blue-100 text-blue-700" :
                                item.expectedDuration === "48hr" ? "bg-amber-100 text-amber-700" :
                                  item.expectedDuration === "1w" ? "bg-purple-100 text-purple-700" :
                                    "bg-gray-100 text-gray-500"
                                }`}
                            >
                              {(item.expectedDuration && item.expectedDuration !== "Working" ? item.expectedDuration : "Normal")}
                            </span>
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="container mx-auto p-6 max-w-7xl">
      {/* Header */}
      <div className="mb-8">
        <div className="flex flex-col md:flex-row justify-between md:items-center mb-6 md:mb-4">
          <div>
            <h1 className="text-[28px] md:text-3xl font-bold">Agent Details</h1>
            <p className="text-[18px] md:text-[16px] text-muted-foreground mt-2">
              Comprehensive view of agent information and performance
            </p>
          </div>
          {
            agent.status == "active" &&
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                className="mt-5 md:mt-0"
                onClick={() => window.open(`/agent/${agent?.id}/diary`, "_blank")}
              >
                <FileText className="h-4 w-4 mr-2" />
                Open Diary
              </Button>
              <Button
                variant="outline"
                className="mt-5 md:mt-0 cursor-pointer"
                onClick={() => setCredentialsDialogOpen(true)}
              >
                <KeyRound className="h-4 w-4 mr-2" />
                Login Details
              </Button>
              <Button
                variant="outline"
                className="mt-5 md:mt-0 cursor-pointer"
                disabled={savingLoginAccess}
                onClick={toggleLoginAccess}
              >
                {agent.loginDisabled ? (
                  <UserCheck className="h-4 w-4 mr-2" />
                ) : (
                  <UserX className="h-4 w-4 mr-2" />
                )}
                {agent.loginDisabled ? "Make Active" : "Make Inactive"}
              </Button>
              <Link href={`/agent/${agent?.id}/edit`}>
                <Button className="mt-[20px] md:mt-0 w-fit bg-[#003459] hover:bg-[#003459] text-white rounded-lg px-4 py-2 flex items-center gap-2 cursor-pointer shadow-none hover:shadow-md transition-shadow duration-300">
                  <Edit className="h-4 w-4" />
                  Edit Agent
                </Button>
              </Link>
            </div>
          }
        </div>

        {agent.status === "active" && agent.loginDisabled && (
          <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            This agent is inactive and cannot log in. They keep their work and can
            still be assigned new work.
          </div>
        )}

        {restorable && (
          <div className="mb-4 flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <span>
              {restorable.kind === "delete"
                ? "This agent was deleted"
                : `The ${restorable.removedRole === "execution" ? "Execution" : "Advisor"} role was removed`}{" "}
              on {new Date(restorable.at).toLocaleDateString("en-GB")}
              {restorable.mode === "soft-delete"
                ? ", and its open work was hidden."
                : restorable.mode === "transfer"
                  ? ", and its work was transferred."
                  : "."}
            </span>
            <Button
              variant="outline"
              size="sm"
              className="w-fit cursor-pointer"
              onClick={() => setRestoreDialogOpen(true)}
            >
              <RotateCcw className="h-4 w-4 mr-2" />
              {restorable.kind === "delete"
                ? "Restore agent"
                : `Restore ${restorable.removedRole === "execution" ? "Execution" : "Advisor"} role`}
            </Button>
          </div>
        )}

        <AgentCredentialsDialog
          agent={agent}
          open={credentialsDialogOpen}
          onOpenChange={setCredentialsDialogOpen}
          onUpdated={(email) =>
            setAgent((prev) => (prev ? { ...prev, email } : prev))
          }
        />

        <RestoreAgentDialog
          agent={agent}
          kind={restorable?.kind === "remove-role" ? "role" : "agent"}
          roleLabel={restorable?.removedRole === "execution" ? "Execution" : "Advisor"}
          open={restoreDialogOpen}
          onOpenChange={setRestoreDialogOpen}
          // Role, tasks, leads and stats all change, so start the page over.
          onRestored={() => window.location.reload()}
        />

        {/* Agent Summary Card */}
        <Card>
          <CardContent className="p-6">
            <div className="flex flex-col md:flex-row items-start justify-between gap-6">
              <div className="flex items-center gap-5">
                <Avatar className="h-20 w-20">
                  <AvatarImage src={agent.photo || ""} />
                  <AvatarFallback className="text-lg">
                    {agent.name
                      .split(" ")
                      .map((n) => n[0])
                      .join("")}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <h2 className="text-2xl font-bold">{agent.name}</h2>
                    {getAgentTypeBadge(agent.agentType)}
                  </div>
                  <div className="text-sm text-muted-foreground">
                    <div className="flex items-center gap-2">
                      <Mail className="h-4 w-4" />
                      <span>{agent.email}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Phone className="h-4 w-4" />
                      <span>{agent.phoneNumber}</span>
                    </div>
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div className="grid grid-cols-2 gap-4 text-center">
                  <div>
                    <div className="text-2xl font-bold text-blue-600">
                      {showAdvisorTabs ? convertedLeadsForStats : completedForStats}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {showAdvisorTabs ? "Leads Converted" : "Completed"}
                    </div>
                  </div>
                  <div>
                    <div className="text-2xl font-bold text-green-600">
                      {showAdvisorTabs ? advisorSuccessRateForStats : completionRateForStats}
                      %
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Success Rate
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs
        value={activeTab}
        onValueChange={(value) => {
          const validTabs = new Set([
            "dashboard", "details", "tasks", "leads", "opportunity",
            "team", "activities", "service-records",
          ]);
          if (!validTabs.has(value)) return;
          setActiveTab(value);
          const url = new URL(window.location.href);
          url.searchParams.set('tab', value);
          window.history.replaceState({}, '', url.toString());
        }}
        className="space-y-6"
      >
        <div className="w-full">
          <TabsList className="grid h-auto w-full gap-1" style={{ gridTemplateColumns: `repeat(${tabCount}, minmax(0, 1fr))` }}>
            {showExecutionTabs && (
              <TabsTrigger value="dashboard" className="flex items-center gap-2 whitespace-nowrap">
                <LayoutDashboard className="h-4 w-4 hidden md:block" />
                <p className="text-[10px] md:text-[12px]">Dashboard</p>
              </TabsTrigger>
            )}
            <TabsTrigger value="details" className="flex items-center gap-2 whitespace-nowrap">
              <User className="h-4 w-4 hidden md:block" />
              <p className="text-[10px] md:text-[12px]">Agent Details</p>
            </TabsTrigger>
            {showExecutionTabs && (
              <TabsTrigger value="tasks" className="flex items-center gap-2 whitespace-nowrap">
                <FileText className="h-4 w-4 hidden md:block" />
                <p className="text-[10px] md:text-[12px]">
                  Tasks ({tasksLoading ? "…" : agentTasksTotal - standardSectionCounts.completed})
                </p>
              </TabsTrigger>
            )}
            {showAdvisorTabs && (
              <TabsTrigger value="leads" className="flex items-center gap-2 whitespace-nowrap">
                <FileText className="h-4 w-4 hidden md:block" />
                <p className="text-[10px] md:text-[12px]">
                  Leads ({tasksLoading ? "…" : leadSummary.total})
                </p>
              </TabsTrigger>
            )}
            {showAdvisorTabs && (
              <TabsTrigger value="opportunity" className="flex items-center gap-2 whitespace-nowrap">
                <FileText className="h-4 w-4 hidden md:block" />
                <p className="text-[10px] md:text-[12px]">
                  Opportunity ({tasksLoading ? "…" : opportunitySummary.total})
                </p>
              </TabsTrigger>
            )}

            <TabsTrigger value="team" className="flex items-center gap-2 whitespace-nowrap">
              <Users className="h-4 w-4 hidden md:block" />
              <p className="text-[10px] md:text-[12px]">
                Team ({teamMembers.length})
              </p>
            </TabsTrigger>
            <TabsTrigger value="activities" className="flex items-center gap-2 whitespace-nowrap">
              <Clock className="h-4 w-4 hidden md:block" />
              <p className="text-[10px] md:text-[12px]">Activities</p>
            </TabsTrigger>
            <TabsTrigger value="service-records" className="flex h-auto items-center gap-2 whitespace-normal px-1 py-1.5">
              <FileText className="h-4 w-4 hidden md:block shrink-0" />
              <p className="text-[10px] md:text-[12px] text-center leading-tight">Instructions and Service Records</p>
            </TabsTrigger>
          </TabsList>
        </div>

        {showExecutionTabs && (
          <TabsContent value="dashboard" className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold">SLA Dashboard</h2>
                <p className="text-muted-foreground text-sm">
                  Task attention overview for <span className="font-medium text-foreground">{agent.name}</span>
                </p>
              </div>
              {/* Date snapshot filter */}
              <div className="flex items-center gap-2 flex-wrap">
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        "h-8 w-56 justify-start text-left font-normal",
                        !dashboardDate && "text-muted-foreground",
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {dashboardDate
                        ? formatDateDDMMYY(dashboardDate)
                        : "Select date"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="end">
                    <Calendar
                      mode="single"
                      selected={dashboardDate}
                      onSelect={setDashboardDate}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
                <Button
                  size="sm"
                  className="h-8"
                  onClick={() => fetchDashboardStatus(dashboardDate)}
                >
                  Apply
                </Button>
                {dashboardDate && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8"
                    onClick={() => {
                      const today = new Date();
                      setDashboardDate(today);
                      fetchDashboardStatus(today);
                    }}
                  >
                    Today
                  </Button>
                )}
              </div>
            </div>

            {dashboardLoading ? (
              <div className="flex flex-col items-center justify-center py-20 text-muted-foreground gap-3">
                <Clock className="h-8 w-8 animate-spin text-primary/60" />
                <p className="text-sm">Loading dashboard data...</p>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Summary stat cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <Card className="border-l-4 border-l-amber-500">
                    <CardContent className="p-4 flex items-center justify-between">
                      <div>
                        <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">Not Touched</p>
                        <p className="text-2xl font-bold mt-0.5">{dashboardData.notTouchedTasks.length}</p>
                      </div>
                      <div className="h-10 w-10 rounded-full bg-amber-50 flex items-center justify-center shrink-0">
                        <Clock className="h-5 w-5 text-amber-600" />
                      </div>
                    </CardContent>
                  </Card>
                  <Card className="border-l-4 border-l-red-500">
                    <CardContent className="p-4 flex items-center justify-between">
                      <div>
                        <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">Client Not Updated</p>
                        <p className="text-2xl font-bold mt-0.5">{dashboardData.clientNotUpdatedTasks.length}</p>
                      </div>
                      <div className="h-10 w-10 rounded-full bg-red-50 flex items-center justify-center shrink-0">
                        <AlertTriangle className="h-5 w-5 text-red-500" />
                      </div>
                    </CardContent>
                  </Card>
                  <Card className="border-l-4 border-l-purple-500">
                    <CardContent className="p-4 flex items-center justify-between">
                      <div>
                        <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">Instance Issues</p>
                        <p className="text-2xl font-bold mt-0.5">{dashboardData.followUpStatusNotDoneTasks.length}</p>
                      </div>
                      <div className="h-10 w-10 rounded-full bg-purple-50 flex items-center justify-center shrink-0">
                        <CheckCircle className="h-5 w-5 text-purple-500" />
                      </div>
                    </CardContent>
                  </Card>
                  <Card className="border-l-4 border-l-rose-500">
                    <CardContent className="p-4 flex items-center justify-between">
                      <div>
                        <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">Overdue</p>
                        <p className="text-2xl font-bold mt-0.5">{dashboardData.overdueTasks.length}</p>
                      </div>
                      <div className="h-10 w-10 rounded-full bg-rose-50 flex items-center justify-center shrink-0">
                        <AlertTriangle className="h-5 w-5 text-rose-600" />
                      </div>
                    </CardContent>
                  </Card>
                </div>

                {/* Side-by-side compact tables */}
                <div className="flex flex-col lg:flex-row gap-6 items-start">
                  <div className="flex-1 min-w-0">
                    {renderDashboardTable(
                      "Touchbased Not Yet",
                      "All Tasks other than Instances has to be Touchbased once every day. ",
                      dashboardData.notTouchedTasks,
                      "border-l-amber-500",
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    {renderDashboardTable(
                      "Tasks where Client not updated",
                      "Every Client has to be updated at least once in 48 hours.",
                      dashboardData.clientNotUpdatedTasks,
                      "border-l-red-500",
                      "Last Relevant Interaction",
                      false,
                      true,
                    )}
                  </div>
                </div>

                <div className="flex flex-col lg:flex-row gap-6 items-start">
                  <div className="flex-1 min-w-0">
                    {renderDashboardTable(
                      "Instance & Status Not Done (24/48hrs /1-Week)",
                      "All Task has to be updated based on the Periodicity of Instance&StatusCheck",
                      dashboardData.followUpStatusNotDoneTasks,
                      "border-l-purple-500",
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    {renderDashboardTable(
                      "Overdue Tasks",
                      "The following Task Due date has crossed and require immediate completion",
                      dashboardData.overdueTasks,
                      "border-l-rose-500",
                      "Due Date",
                    )}
                  </div>
                </div>
              </div>
            )}
          </TabsContent>
        )}

        {/* Agent Details Tab */}
        <TabsContent value="details" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Personal Information */}
            <div className="lg:col-span-2 space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Personal Information</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">
                        Full Name
                      </label>
                      <p className="font-medium">{agent.name}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">
                        Agent Type
                      </label>
                      <div className="mt-1">
                        {getAgentTypeBadge(agent.agentType)}
                      </div>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">
                        Email
                      </label>
                      <p className="font-medium">{agent.email}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">
                        Phone
                      </label>
                      <p className="font-medium">{agent.phoneNumber}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">
                        Jurisdiction
                      </label>
                      <p className="font-medium">{agent.jurisdiction}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">
                        Employee ID
                      </label>
                      <p className="font-medium">{agent.barAssociationId}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Specializations */}
              <Card>
                <CardHeader>
                  <CardTitle>Specializations</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-wrap gap-2">
                    {agent.specializations.map((spec) => (
                      <Badge key={spec} variant="outline" className="text-sm">
                        {spec}
                      </Badge>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Performance Stats */}
            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 justify-between">
                    <span className="flex items-center gap-2">
                      <TrendingUp className="h-5 w-5" />
                      Performance Stats
                    </span>
                    {agent.status === "inactive" && (
                      <Badge variant="outline">Static Snapshot</Badge>
                    )}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {showExecutionTabs && (
                    <>
                      {isDualRole && (
                        <div className="text-sm font-semibold text-muted-foreground">Task Metrics</div>
                      )}
                      <div className="space-y-3">
                        <div className="flex justify-between items-center">
                          <span className="text-sm font-medium">Total Tasks</span>
                          <span className="text-lg font-bold">
                            {totalTasksForStats}
                          </span>
                        </div>
                        {[
                          "Completed",
                          "To Do",
                          "In Progress",
                          "Instances",
                          "Hold"
                        ].map((status) => (
                          <div className="flex justify-between items-center" key={status}>
                            <span className="text-sm font-medium">{status}</span>
                            <span className={
                              `text-lg font-bold ` +
                              (status === "Completed"
                                ? "text-green-600"
                                : status === "To Do"
                                  ? "text-orange-600"
                                  : status === "In Progress"
                                    ? "text-blue-600"
                                    : status === "Hold"
                                      ? "text-gray-500"
                                      : "text-gray-800")
                            }>
                              {agent.status === "inactive"
                                ? Number(taskStatusBreakdown[status] || 0)
                                : Number(statusCounts[status] || 0)}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="text-sm font-medium">
                            Completion Rate
                          </span>
                          <span className="text-sm font-bold">
                            {completionRateForStats}
                            %
                          </span>
                        </div>
                        <Progress
                          value={completionRateForStats}
                          className="h-2"
                        />
                      </div>
                    </>
                  )}

                  {showAdvisorTabs && (
                    <>
                      {isDualRole && <div className="border-t my-2" />}
                      {isDualRole && (
                        <div className="text-sm font-semibold text-muted-foreground">Lead & Opportunity Metrics</div>
                      )}
                      <div className="space-y-3">
                        <div className="flex justify-between items-center">
                          <span className="text-sm font-medium">Total Leads</span>
                          <span className="text-lg font-bold">{totalLeadsForStats}</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-sm font-medium">Leads Converted to Opportunity</span>
                          <span className="text-lg font-bold text-blue-600">{convertedLeadsForStats}</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-sm font-medium">Opportunities Closed as Won</span>
                          <span className="text-lg font-bold text-green-600">{closedWonForStats}</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-sm font-medium">Opportunities Closed as Loss</span>
                          <span className="text-lg font-bold text-red-600">{closedLossForStats}</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-sm font-medium">Success Count (Converted + Won)</span>
                          <span className="text-lg font-bold text-emerald-600">{advisorSuccessCountForStats}</span>
                        </div>
                      </div>
                      <div className="space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="text-sm font-medium">Success Rate</span>
                          <span className="text-sm font-bold">{advisorSuccessRateForStats}%</span>
                        </div>
                        <Progress value={advisorSuccessRateForStats} className="h-2" />
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        {/* Tasks Tab */}
        {showExecutionTabs && (
          <TabsContent value="tasks" className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-semibold">Task Management</h2>
                <p className="text-muted-foreground text-sm">
                  Manage and track tasks, work assigned to juniors, retainership work, future triggers, legislation, and retainership clients for {agent.name}
                </p>
              </div>
            </div>

            {tasksLoading || tasksTabLoading ? (
              <div className="flex justify-center items-center py-16 text-muted-foreground">
                <Clock className="h-6 w-6 animate-spin mr-2" /> Loading tasks...
              </div>
            ) : (
              <Tabs value={taskOverviewTab} onValueChange={setTaskOverviewTab} className="space-y-6">
                <div className="w-full overflow-x-auto">
                  <TabsList className="grid h-auto min-w-max w-full grid-cols-6">
                    <TabsTrigger value="standard-tasks" className="flex items-center gap-1 px-2 py-3 text-[10px] lg:text-sm whitespace-nowrap">
                      <FileText className="h-4 w-4 hidden lg:block flex-shrink-0" />
                      Standard Tasks ({standardOpenTasks})
                    </TabsTrigger>
                    <TabsTrigger value="assigned-tasks" className="flex items-center gap-1 px-2 py-3 text-[10px] lg:text-sm whitespace-nowrap">
                      <UserCheck className="h-4 w-4 hidden lg:block flex-shrink-0" />
                      Assigned Tasks ({assignedOpenTasks})
                    </TabsTrigger>
                    <TabsTrigger value="retainership-tasks" className="flex items-center gap-1 px-2 py-3 text-[10px] lg:text-sm whitespace-nowrap">
                      <CheckCircle className="h-4 w-4 hidden lg:block flex-shrink-0" />
                      Retainership Tasks ({retainershipOpenTasks})
                    </TabsTrigger>
                    <TabsTrigger value="future-triggers" className="flex items-center gap-1 px-2 py-3 text-[10px] lg:text-sm whitespace-nowrap">
                      <Clock className="h-4 w-4 hidden lg:block flex-shrink-0" />
                      Future Triggers ({agentTriggerTotal})
                    </TabsTrigger>
                    <TabsTrigger value="legislation-tab" className="flex items-center gap-1 px-2 py-3 text-[10px] lg:text-sm whitespace-nowrap">
                      <CheckCircle className="h-4 w-4 hidden lg:block flex-shrink-0" />
                      Legislations ({legislationTotal})
                    </TabsTrigger>
                    <TabsTrigger value="clients" className="flex items-center gap-1 px-2 py-3 text-[10px] lg:text-sm whitespace-nowrap">
                      <Users className="h-4 w-4 hidden lg:block flex-shrink-0" />
                      Clients ({agentClients.length})
                    </TabsTrigger>
                  </TabsList>
                </div>

                <TabsContent value="standard-tasks" className="space-y-6">
                  {agentTasksTotal === 0 && agentStandardFutureTasks.length === 0 ? (
                    <Card>
                      <CardContent className="text-center py-8 text-muted-foreground">
                        No standard tasks assigned to this agent.
                      </CardContent>
                    </Card>
                  ) : (
                    <div className="space-y-[40px]">
                      <SectionTable
                        label="New Task"
                        count={standardSectionCounts.todo}
                        tasks={agentTaskSections.todo || []}
                        agentId={id}
                      />
                      <SectionTable
                        label="In Progress"
                        count={standardSectionCounts.inprogress}
                        tasks={agentTaskSections.inprogress || []}
                        agentId={id}
                      />
                      <SectionTable
                        label="Instances"
                        count={standardSectionCounts.followup}
                        tasks={agentTaskSections.followup || []}
                        agentId={id}
                      />
                      <SectionTable
                        label="Hold"
                        count={standardSectionCounts.hold}
                        tasks={agentTaskSections.hold || []}
                        agentId={id}
                      />
                      <SectionTable
                        label="Future Tasks"
                        count={agentStandardFutureTotal}
                        tasks={agentStandardFutureTasks}
                        agentId={id}
                        trigger="standard"
                      />
                      <SectionTable
                        label="Completed"
                        count={standardSectionCounts.completed}
                        tasks={agentTaskSections.completed || []}
                        agentId={id}
                      />
                    </div>
                  )}
                </TabsContent>

                {/* Tasks this agent handed to a junior. "Assigned To" in each
                    section is that junior. */}
                <TabsContent value="assigned-tasks" className="space-y-6">
                  {assignedTasksTotal === 0 ? (
                    <Card>
                      <CardContent className="text-center py-8 text-muted-foreground">
                        No tasks assigned to juniors by this agent.
                      </CardContent>
                    </Card>
                  ) : (
                    <div className="space-y-[40px]">
                      <SectionTable
                        label="New Task"
                        count={assignedSectionCounts.todo}
                        tasks={assignedTaskSections.todo || []}
                        viewMoreHref={`/task?assignedById=${id}&status=${encodeURIComponent("To Do")}`}
                      />
                      <SectionTable
                        label="In Progress"
                        count={assignedSectionCounts.inprogress}
                        tasks={assignedTaskSections.inprogress || []}
                        viewMoreHref={`/task?assignedById=${id}&status=${encodeURIComponent("In Progress")}`}
                      />
                      <SectionTable
                        label="Instances"
                        count={assignedSectionCounts.followup}
                        tasks={assignedTaskSections.followup || []}
                        viewMoreHref={`/task?assignedById=${id}&status=${encodeURIComponent("Instances")}`}
                      />
                      <SectionTable
                        label="Hold"
                        count={assignedSectionCounts.hold}
                        tasks={assignedTaskSections.hold || []}
                        viewMoreHref={`/task?assignedById=${id}&status=Hold`}
                      />
                      <SectionTable
                        label="Completed"
                        count={assignedSectionCounts.completed}
                        tasks={assignedTaskSections.completed || []}
                        viewMoreHref={`/task?assignedById=${id}&status=Completed`}
                      />
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="legislation-tab" className="space-y-6">
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <CheckCircle className="h-5 w-5" />
                        Assigned Legislation ({legislationTotal})
                      </CardTitle>
                      <CardDescription>
                        Legislation assigned to {agent.name}, including task health and quick actions.
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="rounded-md border overflow-x-auto">
                        <Table className="min-w-[700px] table-fixed">
                          <colgroup>
                            <col className="w-[200px]" />
                            <col className="w-[240px]" />
                            <col className="w-[160px]" />
                            <col className="w-[130px]" />
                            <col className="w-[60px]" />
                          </colgroup>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Client</TableHead>
                              <TableHead>Legislation</TableHead>
                              <TableHead>Tasks</TableHead>
                              <TableHead>Assigned Agent</TableHead>
                              <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {agentLegislations.length === 0 ? (
                              <TableRow>
                                <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                                  No legislation assigned to this agent.
                                </TableCell>
                              </TableRow>
                            ) : (
                              agentLegislations.map((legislation) => {
                                const client = legislation.retainership?.client;
                                const runningCount = countRunning(legislation.tasks);
                                const overdueCount = countOverdue(legislation.tasks);
                                const pendingTriggerCount = countPendingTriggers(legislation.tasks);

                                return (
                                  <TableRow
                                    key={legislation.id}
                                    className="cursor-pointer hover:bg-muted/50"
                                    onClick={() => legislation.id && router.push(`/legislation/${legislation.id}`)}
                                  >
                                    <TableCell>
                                      <div className="flex items-center gap-3">
                                        <Avatar className="h-8 w-8 flex-shrink-0">
                                          <AvatarFallback className="text-xs">{getClientInitials(client)}</AvatarFallback>
                                        </Avatar>
                                        <div className="min-w-0">
                                          <div className="truncate font-medium text-sm">{getClientDisplayName(client)}</div>
                                          <div className="truncate text-xs text-muted-foreground">{client?.email || "No email"}</div>
                                        </div>
                                      </div>
                                    </TableCell>
                                    <TableCell className="align-top">
                                      <div className="font-medium text-sm truncate">{legislation.title}</div>
                                      <div className="text-xs text-muted-foreground h-[36px] overflow-hidden leading-[18px] line-clamp-2 mt-0.5">{legislation.description || "No description"}</div>
                                    </TableCell>
                                    <TableCell>
                                      <div className="grid grid-cols-2 gap-1">
                                        <Badge variant="outline" className="text-[10px] px-1.5 py-0.5 justify-center">T: {legislation.tasks?.length || 0}</Badge>
                                        <Badge variant="outline" className="text-[10px] px-1.5 py-0.5 justify-center">R: {runningCount}</Badge>
                                        <Badge variant="outline" className="text-[10px] px-1.5 py-0.5 justify-center">OD: {overdueCount}</Badge>
                                        <Badge variant="outline" className="text-[10px] px-1.5 py-0.5 justify-center">PT: {pendingTriggerCount}</Badge>
                                      </div>
                                    </TableCell>
                                    <TableCell className="text-sm truncate">{legislation.assignedAgent?.name || agent.name}</TableCell>
                                    <TableCell className="text-right">
                                      <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                          <Button variant="ghost" className="h-8 w-8 p-0" onClick={(event) => event.stopPropagation()}>
                                            <span className="sr-only">Open menu</span>
                                            <MoreHorizontal className="h-4 w-4" />
                                          </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end">
                                          <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                          {legislation.id && (
                                            <DropdownMenuItem asChild>
                                              <Link href={`/legislation/${legislation.id}`} onClick={(event) => event.stopPropagation()}>
                                                <Eye className="mr-2 h-4 w-4" />
                                                View Details
                                              </Link>
                                            </DropdownMenuItem>
                                          )}
                                          <DropdownMenuItem asChild>
                                            <Link
                                              href={`/task/create?legislationId=${legislation.id}&assignedAgent=${legislation.assignedAgent?.id || id}&client=${legislation.retainership?.clientId || ""}`}
                                              onClick={(event) => event.stopPropagation()}
                                            >
                                              <PlusCircle className="mr-2 h-4 w-4" />
                                              Create Task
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
                      {Math.ceil(legislationTotal / legislationPageSize) > 1 && (
                        <div className="flex items-center justify-between pt-4">
                          <div className="text-sm text-muted-foreground">
                            Page {legislationPage} of {Math.ceil(legislationTotal / legislationPageSize)}
                          </div>
                          <div className="flex items-center gap-1">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => fetchAgentLegislations(1)}
                              disabled={legislationPage === 1}
                            >
                              <ChevronsLeft className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => fetchAgentLegislations(legislationPage - 1)}
                              disabled={legislationPage === 1}
                            >
                              <ChevronLeft className="h-4 w-4" />
                            </Button>
                            {Array.from(
                              { length: Math.min(5, Math.ceil(legislationTotal / legislationPageSize)) },
                              (_, i) => {
                                const totalPages = Math.ceil(legislationTotal / legislationPageSize);
                                const pageNum = Math.max(1, Math.min(totalPages - 4, legislationPage - 2)) + i;
                                if (pageNum > totalPages) return null;
                                return (
                                  <Button
                                    key={pageNum}
                                    variant={legislationPage === pageNum ? "default" : "outline"}
                                    size="sm"
                                    onClick={() => fetchAgentLegislations(pageNum)}
                                  >
                                    {pageNum}
                                  </Button>
                                );
                              }
                            )}
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => fetchAgentLegislations(legislationPage + 1)}
                              disabled={legislationPage === Math.ceil(legislationTotal / legislationPageSize)}
                            >
                              <ChevronRight className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => fetchAgentLegislations(Math.ceil(legislationTotal / legislationPageSize))}
                              disabled={legislationPage === Math.ceil(legislationTotal / legislationPageSize)}
                            >
                              <ChevronsRight className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="retainership-tasks" className="space-y-6">
                  {retainershipTasksTotal === 0 ? (
                    <Card>
                      <CardContent className="text-center py-8 text-muted-foreground">
                        No retainership tasks assigned to this agent.
                      </CardContent>
                    </Card>
                  ) : (
                    <div className="space-y-[40px]">
                      <SectionTable
                        label="New Task"
                        count={retainershipSectionCounts.todo}
                        tasks={retainershipTaskSections.todo || []}
                        agentId={id}
                        retainershipTasks={true}
                      />
                      <SectionTable
                        label="In Progress"
                        count={retainershipSectionCounts.inprogress}
                        tasks={retainershipTaskSections.inprogress || []}
                        agentId={id}
                        retainershipTasks={true}
                      />
                      <SectionTable
                        label="Instances"
                        count={retainershipSectionCounts.followup}
                        tasks={retainershipTaskSections.followup || []}
                        agentId={id}
                        retainershipTasks={true}
                      />
                      <SectionTable
                        label="Hold"
                        count={retainershipSectionCounts.hold}
                        tasks={retainershipTaskSections.hold || []}
                        agentId={id}
                        retainershipTasks={true}
                      />
                      <SectionTable
                        label="Completed"
                        count={retainershipSectionCounts.completed}
                        tasks={retainershipTaskSections.completed || []}
                        agentId={id}
                        retainershipTasks={true}
                      />
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="future-triggers" className="space-y-6">
                  {agentTriggerTotal === 0 ? (
                    <Card>
                      <CardContent className="text-center py-8 text-muted-foreground">
                        No future-trigger tasks assigned to this agent.
                      </CardContent>
                    </Card>
                  ) : (
                    <div className="space-y-[40px]">
                      <SectionTable
                        label="Upcoming Tasks"
                        count={agentTriggerTotal}
                        tasks={agentTriggerTasks}
                        agentId={id}
                        trigger={true}
                      />
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="clients" className="space-y-6">
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Users className="h-5 w-5" />
                        Retainership Clients ({agentClients.length})
                      </CardTitle>
                      <CardDescription>
                        Clients linked to retainership legislation assigned to {agent.name}.
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="rounded-md border">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Client</TableHead>
                              <TableHead>Type</TableHead>
                              <TableHead>Contact</TableHead>
                              <TableHead>Retainerships</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {agentClients.length === 0 ? (
                              <TableRow>
                                <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                                  No retainership clients assigned to this agent.
                                </TableCell>
                              </TableRow>
                            ) : (
                              agentClients.map((client) => (
                                <TableRow
                                  key={client.id}
                                  onClick={() => router.push(`/client/${client.id}`)}
                                  className="cursor-pointer hover:bg-muted/50"
                                >
                                  <TableCell>
                                    <div className="flex items-center gap-3">
                                      <Avatar className="h-10 w-10 flex-shrink-0">
                                        <AvatarFallback>
                                          {client.clientType === "organization" ? (
                                            <Building2 className="h-4 w-4" />
                                          ) : (
                                            getClientInitials(client)
                                          )}
                                        </AvatarFallback>
                                      </Avatar>
                                      <div className="min-w-0">
                                        <div className="truncate font-medium">{getClientDisplayName(client)}</div>
                                        <div className="truncate text-xs text-muted-foreground">{client.authorizedPersonName || client.gender || "No secondary details"}</div>
                                      </div>
                                    </div>
                                  </TableCell>
                                  <TableCell>{getClientTypeBadge(client.clientType)}</TableCell>
                                  <TableCell>
                                    <div className="space-y-1 text-sm">
                                      <div className="truncate">{client.email || "No email"}</div>
                                      <div className="truncate text-muted-foreground">{client.phoneNumber || "No phone"}</div>
                                    </div>
                                  </TableCell>
                                  <TableCell>{client.retainershipCount || 0}</TableCell>
                                </TableRow>
                              ))
                            )}
                          </TableBody>
                        </Table>
                      </div>
                    </CardContent>
                  </Card>
                </TabsContent>
              </Tabs>
            )}
          </TabsContent>
        )}
        {showAdvisorTabs && (
          <>
            <TabsContent value="leads" className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-semibold">Leads Management</h2>
                  <p className="text-muted-foreground text-sm">
                    Manage and track leads assigned to {agent.name}
                  </p>
                </div>
              </div>

              {tasksLoading ? (
                <div className="flex justify-center items-center py-16 text-muted-foreground">
                  <Clock className="h-6 w-6 animate-spin mr-2" /> Loading leads...
                </div>
              ) : agentLeads.length === 0 ? (
                <Card>
                  <CardContent className="text-center py-8">
                    <p className="text-muted-foreground">
                      No leads assigned to this agent.
                    </p>
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-[40px]">
                  <ProspectTable
                    label="New Prospects"
                    prospects={agentLeads.filter((p) => p.status === "New").slice(0, 5)}
                    statusFilter="New" totalCount={leadSummary.statusCounts["New"] ?? 0}
                    assignedId={id}
                  />

                  <ProspectTable
                    label="In Progress Prospects"
                    prospects={agentLeads.filter((p) => p.status === "In Progress").slice(0, 5)}
                    statusFilter="In Progress" totalCount={leadSummary.statusCounts["In Progress"] ?? 0}
                    assignedId={id}

                  />

                  <ProspectTable
                    label="Relevant but not Now Prospects"
                    prospects={agentLeads
                      .filter((p) => p.status === "Relevant but not Now")
                      .slice(0, 5)}
                    statusFilter="Relevant but not Now" totalCount={leadSummary.statusCounts["Relevant but not Now"] ?? 0}
                    assignedId={id}

                  />

                  <ProspectTable
                    label="Career Prospects"
                    prospects={agentLeads.filter((p) => p.status === "Career").slice(0, 5)}
                    statusFilter="Career" totalCount={leadSummary.statusCounts["Career"] ?? 0}
                    assignedId={id}

                  />

                  <ProspectTable
                    label="Not Relevant Prospects"
                    prospects={agentLeads.filter((p) => p.status === "Not Relevant").slice(0, 5)}
                    statusFilter="Not Relevant" totalCount={leadSummary.statusCounts["Not Relevant"] ?? 0}
                    assignedId={id}

                  />
                </div>
              )}
            </TabsContent>
            <TabsContent value="opportunity" className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-semibold">Opportunity Management</h2>
                  <p className="text-muted-foreground text-sm">
                    Manage and track opportunity assigned to {agent.name}
                  </p>
                </div>
              </div>

              {tasksLoading ? (
                <div className="flex justify-center items-center py-16 text-muted-foreground">
                  <Clock className="h-6 w-6 animate-spin mr-2" /> Loading opportunities...
                </div>
              ) : agentOpportunities.length === 0 ? (
                <Card>
                  <CardContent className="text-center py-8">
                    <p className="text-muted-foreground">
                      No opportunities assigned to this agent.
                    </p>
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-[40px]">
                  <ProspectsTable label="New Opportunity" prospects={agentOpportunities.filter((prospect) => prospect.status == "New Opportunity").slice(0, 5)} statusFilter="New Opportunity" totalCount={opportunitySummary.statusCounts["New Opportunity"] ?? 0} assignedId={id} />

                  <ProspectsTable label="Proposal Issued" prospects={agentOpportunities.filter((prospect) => prospect.status == "Proposal Issued").slice(0, 5)} statusFilter="Proposal Issued" totalCount={opportunitySummary.statusCounts["Proposal Issued"] ?? 0} assignedId={id} />
                  <ProspectsTable
                    label="Closed as Won Prospects"
                    prospects={agentOpportunities.filter((prospect) => prospect.status == "Closed as Won").slice(0, 5)}
                    statusFilter="Closed as Won" totalCount={opportunitySummary.statusCounts["Closed as Won"] ?? 0}
                    assignedId={id}
                  />
                  <ProspectsTable
                    label="Closed as Loss Prospects"
                    prospects={agentOpportunities.filter((prospect) => prospect.status == "Closed as Loss").slice(0, 5)}
                    statusFilter="Closed as Loss" totalCount={opportunitySummary.statusCounts["Closed as Loss"] ?? 0}
                    assignedId={id}
                  />
                </div>
              )}
            </TabsContent>
          </>
        )}


        {/* Team Tab */}
        <TabsContent value="team" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span>Team Members</span>
              </CardTitle>
              <CardDescription>
                Team members reporting to {agent.name}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {teamMembers.length === 0 ? (
                <div className="text-center py-8">
                  <p className="text-muted-foreground">
                    No team members found for this agent.
                  </p>
                </div>
              ) : (
                <div className="rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Team Member</TableHead>
                        <TableHead>Role</TableHead>
                        <TableHead>Jurisdiction</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {teamMembers.map((member) => (
                        <TableRow key={member.id}>
                          <TableCell>
                            <div className="flex items-center space-x-3">
                              <Avatar className="h-10 w-10">
                                <AvatarImage src={member.photo || ""} />
                                <AvatarFallback>
                                  {member.name
                                    .split(" ")
                                    .map((n) => n[0])
                                    .join("")}
                                </AvatarFallback>
                              </Avatar>
                              <div>
                                <div className="font-medium">{member.name}</div>
                                <div className="text-sm text-muted-foreground">
                                  {member.email}
                                </div>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            {getAgentTypeBadge(member.agentType)}
                          </TableCell>
                          <TableCell>
                            <div className="text-sm">{member.jurisdiction}</div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="default">Active</Badge>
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
                                <DropdownMenuItem asChild>
                                  <Link href={`/agent/${member.id}`}>
                                    <Eye className="mr-2 h-4 w-4" />
                                    View Profile
                                  </Link>
                                </DropdownMenuItem>
                                <DropdownMenuItem asChild>
                                  <Link href={`/agent/${member.id}/edit`}>
                                    <Edit className="mr-2 h-4 w-4" />
                                    Edit Member
                                  </Link>
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent >

        {/* Activities Tab */}
        < TabsContent value="activities" className="space-y-6" >
          <Card>
            <CardHeader>
              <CardTitle>Agent Activities</CardTitle>
              <CardDescription>
                Comments and time entries logged by this agent
              </CardDescription>
            </CardHeader>
            <CardContent>
              {activitiesLoading ? (
                <div className="text-center py-8">
                  <p className="text-muted-foreground">Loading activities...</p>
                </div>
              ) : activities.length === 0 ? (
                <div className="text-center py-8">
                  <p className="text-muted-foreground">
                    No activities found for this agent.
                  </p>
                </div>
              ) : (
                <div className="space-y-6">
                  {Object.entries(groupActivitiesByDate(activities)).map(([date, acts]) => (
                    <Card key={date} className="border shadow-sm">
                      <CardHeader className="bg-muted/40 rounded-t-lg">
                        <CardTitle className="text-base text-center">{formatDateDMY(date)}</CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-2">
                        <div className="rounded-md border overflow-x-auto">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Related To</TableHead>
                                <TableHead>Interaction</TableHead>
                                <TableHead>Date & Time</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {acts.map((activity, idx) => {
                                const href = activityHref(activity, id);
                                return (
                                <TableRow key={idx}>
                                  <TableCell className="break-words whitespace-pre-line align-top" style={{ wordBreak: 'break-word', whiteSpace: 'pre-line', width: '33%', minWidth: 120, maxWidth: 240 }}>
                                    {activity.entityType && (
                                      <Badge variant="outline" className="mb-1 text-[10px]">
                                        {ACTIVITY_TYPE_LABELS[activity.entityType]}
                                      </Badge>
                                    )}
                                    {href ? (
                                      <Link
                                        href={href}
                                        className="text-blue-600 hover:underline break-words whitespace-pre-line block"
                                        style={{ wordBreak: 'break-word', whiteSpace: 'pre-line' }}
                                      >
                                        {activity.entityTitle || "Untitled"}
                                      </Link>
                                    ) : activity.entityType === "timeEntry" ? (
                                      <span className="break-words whitespace-pre-line block">
                                        {activity.entityTitle || "Untitled"}
                                      </span>
                                    ) : (
                                      <span className="text-muted-foreground">Unknown</span>
                                    )}
                                  </TableCell>
                                  <TableCell style={{ wordBreak: 'break-word', whiteSpace: 'pre-line', maxWidth: 200 }}>
                                    <FormattedComment content={activity.content} />
                                  </TableCell>
                                  <TableCell className="align-top">
                                    <ActivityTimeCell activity={activity} />
                                  </TableCell>
                                </TableRow>
                                );
                              })}
                            </TableBody>
                          </Table>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent >

        {/* Service Records Tab */}
        < TabsContent value="service-records" className="space-y-6" >
          <Card>
            <CardHeader>
              <CardTitle>Instructions and Service Records</CardTitle>
              <CardDescription>
                Administrative notes and remarks for {agent.name}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {/* Add Note Section - Only for Admin/Owner */}
              {currentUser && (currentUser.adminType === "admin" || currentUser.adminType === "owner") && (
                <Card className="mb-6">
                  <CardHeader>
                    <CardTitle className="text-base">Add Note</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div>
                      <textarea
                        id="note"
                        className="w-full min-h-[100px] p-3 border rounded-md resize-vertical"
                        placeholder="Enter your note or remark here..."
                        value={newNote}
                        disabled={agent.status !== "active"}
                        onChange={(e) => setNewNote(e.target.value)}
                      />
                    </div>
                    <Button
                      onClick={handleAddNote}
                      disabled={!newNote.trim() || addingNote}
                      className="bg-[#003459] hover:bg-[#003459] text-white"
                    >
                      {addingNote ? "Adding..." : "Add Note"}
                    </Button>
                  </CardContent>
                </Card>
              )}

              {/* Service Records List */}
              {serviceRecordsLoading ? (
                <div className="text-center py-8">
                  <p className="text-muted-foreground">Loading instructions and service records...</p>
                </div>
              ) : serviceRecords.length === 0 ? (
                <div className="text-center py-8">
                  <p className="text-muted-foreground">
                    No instructions and service records found for this agent.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {serviceRecords.map((record) => (
                    <Card key={record.id} className="border-l-4 border-l-blue-500">
                      <CardContent className="p-4">
                        <div className="flex justify-between items-start mb-2">
                          <div className="flex items-center gap-2">
                            <Avatar className="h-8 w-8">
                              <AvatarFallback className="text-xs">
                                {record.createdBy?.username?.charAt(0)?.toUpperCase() || "U"}
                              </AvatarFallback>
                            </Avatar>
                            <div>
                              <p className="font-medium text-sm">{record.createdBy?.username || "Unknown"}</p>
                              <p className="text-xs text-muted-foreground">
                                {record.createdBy?.adminType === "owner" ? "Owner" : "Admin"}
                              </p>
                            </div>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {new Date(record.createdAt).toLocaleDateString("en-US", {
                              year: "numeric",
                              month: "long",
                              day: "numeric",
                            })} at{" "}
                            {new Date(record.createdAt).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </p>
                        </div>
                        <div className="mt-3">
                          <p className="text-sm whitespace-pre-wrap">{record.note}</p>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent >
      </Tabs >

      {/* AlertDialog for Delete Confirmation */}
      {
        taskToDelete && (
          <AlertDialog open={!!taskToDelete} onOpenChange={() => setTaskToDelete(null)}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                <AlertDialogDescription>
                  This action cannot be undone. This will permanently delete the task &quot;{taskToDelete?.title}&quot;.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel onClick={() => setTaskToDelete(null)}>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={async () => {
                    if (!taskToDelete) return; // Ensure taskToDelete is not null
                    setIsDeleting(true);
                    try {
                      const response = await fetch(`/api/tasks/${taskToDelete.id}`, {
                        method: "DELETE",
                      });
                      if (response.ok) {
                        router.push(`/agent/${id}?tab=tasks`); // Redirect back to tasks tab
                      } else {
                        alert("Failed to delete the task. Please try again.");
                      }
                    } catch (error) {
                      console.error("Error deleting task:", error);
                      alert("An error occurred while deleting the task.");
                    } finally {
                      setIsDeleting(false);
                      setTaskToDelete(null);
                    }
                  }}
                  disabled={isDeleting}
                >
                  {isDeleting ? "Deleting..." : "Delete"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )
      }
    </div >
  );
}
