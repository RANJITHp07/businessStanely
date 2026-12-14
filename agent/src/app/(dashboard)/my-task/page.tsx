"use client";
import React, { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useAgentContext } from "@/lib/agent-context";
import { Task } from "@/types";
import { fetchWithAuth } from "@/lib/fetchWithAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  ClipboardList,
  CheckCircle2,
  Loader2,
  Clock,
  Eye,
  Plus,
  Calendar,
} from "lucide-react";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";
import { Progress } from "@/components/ui/progress";
import Link from "next/link";
import {
  DailyTrackCell,
  DailyTrackDueNotice,
  needsDailyTrack,
  useDailyTrack,
  type DailyTrackTaskPatch,
  moveToFollowUps,
} from "@/components/DailyTrackCell";
import { durationStyles } from "@/lib/durationStyles";

function formatDate(dateString?: string) {
  if (!dateString) return "-";
  const d = new Date(dateString);
  if (isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function statusKey(s?: string) {
  const k = (s || "").toLowerCase().replace(/\s+/g, "");
  if (["todo", "pending"].includes(k)) return "todo";
  if (["inprogress", "progress"].includes(k)) return "inprogress";
  if (["completed"].includes(k)) return "completed";
  return k || "todo";
}

function sectionLabelToStatus(label: string) {
  const l = label.toLowerCase();
  if (l.includes("progress")) return "In Progress";
  if (l.includes("completed")) return "Completed";
  if (l.includes("instance")) return "Instances";
  if (l.includes("hold")) return "Hold";
  // default for New Task / todo
  return "To Do";
}

type StatVariant = "total" | "completed" | "inprogress" | "pending";

const STAT_STYLES: Record<
  StatVariant,
  {
    bar: string;
    iconWrap: string;
    value: string;
    title: string;
    light: string;
    indicator: string;
  }
> = {
  total: {
    bar: "bg-blue-500",
    iconWrap: "text-blue-700 bg-blue-100",
    value: "text-blue-800",
    title: "text-blue-800",
    light: "bg-blue-50",
    indicator: "[&_[data-slot=progress-indicator]]:bg-blue-500",
  },
  completed: {
    bar: "bg-green-500",
    iconWrap: "text-green-700 bg-green-100",
    value: "text-green-800",
    title: "text-green-800",
    light: "bg-green-50",
    indicator: "[&_[data-slot=progress-indicator]]:bg-green-500",
  },
  inprogress: {
    bar: "bg-sky-500",
    iconWrap: "text-sky-700 bg-sky-100",
    value: "text-sky-800",
    title: "text-sky-800",
    light: "bg-sky-50",
    indicator: "[&_[data-slot=progress-indicator]]:bg-sky-500",
  },
  pending: {
    bar: "bg-amber-500",
    iconWrap: "text-amber-700 bg-amber-100",
    value: "text-amber-800",
    title: "text-amber-800",
    light: "bg-amber-50",
    indicator: "[&_[data-slot=progress-indicator]]:bg-amber-500",
  },
};

export function StatCard({
  title,
  value,
  percent,
  Icon,
  variant,
}: {
  title: string;
  value: number;
  percent: number;
  Icon: React.ComponentType<{ className?: string }>;
  variant: StatVariant;
}) {
  const s = STAT_STYLES[variant];
  return (
    <Card className="relative overflow-hidden border border-border">
      <span className={`absolute inset-x-0 top-0 h-1 ${s.bar}`} />
      <CardHeader className="pb-1">
        <div className="flex items-center justify-between">
          <CardTitle className={`text-sm font-semibold ${s.title}`}>
            {title}
          </CardTitle>
          <div className={`rounded-full p-2 ${s.iconWrap}`}>
            <Icon className="h-5 w-5" />
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="flex items-baseline justify-between">
          <div className={`text-4xl leading-none font-bold ${s.value}`}>
            {value}
          </div>
          <div className="text-xs font-medium text-muted-foreground">
            {percent}%
          </div>
        </div>
        <Progress value={percent} className={`${s.light} ${s.indicator}`} />
      </CardContent>
    </Card>
  );
}

export function SectionTable({ label, tasks, retainershipTasks, trigger, triggerScope, assignedByMe, onTaskChanged, count }: { label: string; count?: number; tasks: Task[], retainershipTasks?: boolean, trigger?: boolean, triggerScope?: string, assignedByMe?: boolean, onTaskChanged?: (taskId: string, patch: DailyTrackTaskPatch) => void }) {
  const heading = count === undefined ? label : `${label} (${count})`;
  const labelColor = (() => {
    const l = label.toLowerCase();
    if (l.includes("progress")) return "text-sky-600";
    if (l.includes("completed")) return "text-green-600";
    if (l.includes("hold")) return "text-gray-600";
    return "text-blue-600"; // New Task
  })();

  // Day track applies to the agent's own In Progress work, so only that
  // section gets the checkbox column.
  const { agent } = useAuth();
  const showDailyTrack =
    label.toLowerCase().includes("progress") &&
    !assignedByMe &&
    !trigger;
  const { entries: dailyTrack, setEntry: setDailyTrack } =
    useDailyTrack(showDailyTrack);

  return (
    <>
      <div className="flex items-center gap-4 min-w-0">
        {/* Rotated label column shown on md+ (stretch to full height of the table/card) */}
        <div className="w-[96px] h-auto hidden md:flex items-center justify-center self-stretch flex-shrink-0 bg-white rounded-lg py-6 px-2">
          <span
            className={`block rotate-[-90deg] origin-center ${label.toLowerCase().includes("instance") ? "w-[230px] text-center whitespace-normal leading-tight" : "whitespace-nowrap"} tracking-widest font-semibold select-none text-[24px] ${labelColor}`}
          >
            {heading}
          </span>
        </div>

        <div className="flex-1 min-w-0">
          <Card className="min-h-[250px] py-0 gap-0 rounded-md shadow-sm">
            <CardContent className="p-0">
              {/* Mobile heading */}
              <div
                className={`md:hidden flex items-center justify-center px-4 py-4 rounded-lg shadow-sm border border-gray-100 font-semibold ${labelColor} text-2xl tracking-widest`}
              >
                {heading}
              </div>

              {/* Desktop table */}
              <div className="rounded-md overflow-hidden hidden md:block bg-white shadow-sm">
                <Table className="w-full table-fixed text-sm [&_th]:py-3 [&_th]:h-12 [&_td]:py-3">
                  <colgroup>
                    {showDailyTrack && <col className="w-[56px]" />}
                    <col className="w-[180px]" />
                    <col className="w-[130px]" />
                    <col className="w-[140px]" />
                    <col className="w-[90px]" />
                    <col className="w-[100px]" />
                    <col className="w-[110px]" />
                    <col className="w-[60px]" />
                  </colgroup>
                  <TableHeader>
                    <TableRow className="bg-[#002FFF]">
                      {showDailyTrack && (
                        <TableHead className="text-white text-center px-1">
                         Day Track 
                        </TableHead>
                      )}
                      <TableHead className="text-white">Task</TableHead>
                      <TableHead className="text-white">Client</TableHead>
                      <TableHead className="text-white">Assigned To</TableHead>
                      <TableHead className="text-white">Priority</TableHead>
                      <TableHead className="text-white">Due Date</TableHead>
                      <TableHead className="text-white">
                        {retainershipTasks || trigger ? "Next Trigger Date" : "Progress"}
                      </TableHead>
                      <TableHead className="text-right text-white">
                        Actions
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {tasks.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={showDailyTrack ? 8 : 7}
                          className="text-center py-4 text-muted-foreground"
                        >
                          No tasks found.
                        </TableCell>
                      </TableRow>
                    ) : (
                      tasks.map((t) => {
                        const clientName = t.client?.name || ""
                        // On Assigned Tasks the owner is the viewing agent, so
                        // show the junior the task was handed to instead.
                        const owner = assignedByMe
                          ? t.assignedTo
                          : t.ownerShipBy?.status?.toLowerCase() === "inactive"
                            ? t.assignedTo
                            : t.ownerShipBy ?? t.assignedTo;
                        const ownerName = owner?.name ?? "-";
                        const shortId = `T-${t.id.slice(0, 6).toUpperCase()}`;
                        // build richer cells: category badge, client email, assigned role, priority badge, due date with overdue
                        const categoryName = t.category?.name;
                        const clientEmail = t.client?.email ?? "";
                        const assignedRole = t.assignedTo?.agentType ?? "";
                        const priority = (t.priority || "").toLowerCase();
                        const isOverdue = t.dueDate
                          ? new Date(t.dueDate) < new Date() &&
                          statusKey(t.status) !== "completed"
                          : false;
                        const statusLabel = (() => {
                          const k = statusKey(t.status);
                          if (k === "completed") return "Completed";
                          if (k === "inprogress") return "In Progress";
                          if (k === "hold") return "Hold";
                          return "To Do";
                        })();

                        const priorityBadge = (p: string) => {
                          if (!p)
                            return (
                              <span className="text-muted-foreground">-</span>
                            );
                          if (p.includes("high"))
                            return (
                              <span className="inline-flex items-center gap-2 bg-red-100 text-red-700 px-3 py-1 rounded-full text-sm">
                                {" "}
                                <span className="text-xs">❗</span> High
                              </span>
                            );
                          if (p.includes("medium"))
                            return (
                              <span className="inline-flex items-center gap-2 bg-amber-100 text-amber-800 px-3 py-1 rounded-full text-sm">
                                {" "}
                                <span className="text-xs">⚠️</span> Medium
                              </span>
                            );
                          return (
                            <span className="inline-flex items-center gap-2 bg-green-100 text-green-800 px-3 py-1 rounded-full text-sm">
                              Low
                            </span>
                          );
                        };

                        return (
                          <TableRow
                            key={t.id}
                            className="hover:bg-muted/50 even:bg-muted/30"
                          >
                            {showDailyTrack && (
                              <TableCell className="align-top px-1">
                                {needsDailyTrack(t, agent?.id) ? (
                                  <DailyTrackCell
                                    taskId={t.id}
                                    entry={dailyTrack[t.id]}
                                    onSaved={setDailyTrack}
                                    onTaskChanged={onTaskChanged}
                                  />
                                ) : null}
                              </TableCell>
                            )}
                            <TableCell
                              className="truncate max-w-[260px] aligne-top"
                              title={t.title || shortId}
                            >
                              <div className="flex flex-col">
                                <Link
                                  href={`/task/${t.id}`}
                                  className="text-foreground font-medium hover:underline truncate"
                                >
                                  {t.title || shortId}
                                </Link>
                                {durationStyles[t.followUpDuration ?? ""] && (
                                  <span className={`mt-1 inline-block w-fit rounded-full px-2 py-0.5 text-xs font-semibold ${durationStyles[t.followUpDuration ?? ""].badge}`}>
                                    {durationStyles[t.followUpDuration ?? ""].label}
                                  </span>
                                )}
                                {showDailyTrack && (
                                  <DailyTrackDueNotice
                                    task={t}
                                    agentId={agent?.id}
                                    done={!!dailyTrack[t.id]}
                                  />
                                )}
                                {categoryName ? (
                                  <div className="mt-2">
                                    <span className="inline-block bg-blue-50 text-blue-600 px-2 py-1 rounded-md text-xs">
                                      {categoryName}
                                    </span>
                                  </div>
                                ) : null}
                              </div>
                            </TableCell>

                            <TableCell
                              className="truncate max-w-[180px] align-top"
                              title={clientName || clientEmail}
                            >
                              <div className="flex flex-col">
                                <span className="font-medium truncate">
                                  {clientName || "-"}
                                </span>
                                {clientEmail ? (
                                  <span className="text-muted-foreground text-sm truncate">
                                    {clientEmail}
                                  </span>
                                ) : null}
                              </div>
                            </TableCell>

                            <TableCell className="truncate max-w-[200px] align-top">
                              <div className="flex items-center gap-3">
                                <Avatar className="h-8 w-8 flex-shrink-0">
                                  <AvatarFallback className="text-[10px]">
                                    {(ownerName || "?")
                                      .split(" ")
                                      .map((n) => n[0])
                                      .join("")}
                                  </AvatarFallback>
                                </Avatar>
                                <div className="flex flex-col min-w-0">
                                  <span
                                    className="font-medium truncate"
                                    title={ownerName}
                                  >
                                    {ownerName}
                                  </span>
                                  {assignedRole ? (
                                    <span className="text-xs text-muted-foreground truncate">
                                      {assignedRole}
                                    </span>
                                  ) : null}
                                </div>
                              </div>
                            </TableCell>

                            <TableCell className="whitespace-nowrap align-top">
                              {priorityBadge(priority)}
                            </TableCell>

                            <TableCell
                              className="whitespace-nowrap align-top"
                              title={t.dueDate || ""}
                            >
                              <div className="flex flex-col">
                                <div className="flex items-center gap-2">
                                  <Calendar className="h-4 w-4 text-muted-foreground" />
                                  <span
                                    className={`${isOverdue
                                      ? "text-red-600 font-semibold"
                                      : "text-foreground"
                                      }`}
                                  >
                                    {formatDate(t.dueDate)}
                                  </span>
                                </div>
                                {isOverdue ? (
                                  <div className="mt-2">
                                    <span className="inline-block bg-red-600 text-white text-xs px-2 py-0.5 rounded-full">
                                      Overdue
                                    </span>
                                  </div>
                                ) : null}
                              </div>
                            </TableCell>

                            <TableCell className="max-w-[160px] align-top">
                              {trigger ? (
                                <div className="flex flex-col gap-0.5 text-xs">
                                  <span className="text-muted-foreground">Next task period:</span>
                                  <span className="font-medium">
                                    {formatDate(t.currentPeriodStart ?? t.triggerDate)} to{" "}
                                    {formatDate(t.triggerDate ?? t.nextDueDate)}
                                  </span>
                                  <span className="text-muted-foreground mt-1">
                                    Next Due Date:{" "}
                                    <span className="font-medium text-foreground">
                                      {formatDate(t.nextDueDate ?? t.triggerDate)}
                                    </span>
                                  </span>
                                </div>
                              ) : retainershipTasks ? (
                                <div className="font-medium inline-flex items-center gap-2">
                                  <Calendar className="h-4 w-4 text-muted-foreground" />
                                  {formatDate(t.triggerDate ?? t.nextDueDate)}
                                </div>
                              ) : (
                                <div className="font-medium truncate" title={statusLabel}>
                                  {statusLabel}
                                </div>
                              )}
                            </TableCell>

                            <TableCell className="text-right align-top">
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Link
                                    href={`/task/${t.id}`}
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-muted"
                                    aria-label="View task details"
                                  >
                                    <Eye className="h-5 w-5" />
                                  </Link>
                                </TooltipTrigger>
                                <TooltipContent sideOffset={6}>
                                  View task details
                                </TooltipContent>
                              </Tooltip>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile list */}
              <div className="md:hidden px-4 pb-4 space-y-3">
                {tasks.length === 0 ? (
                  <div className="text-center py-6 text-muted-foreground">
                    No tasks found.
                  </div>
                ) : (
                  tasks.map((t) => {
                    const clientName = t.client
                      ? t.client.clientType === "individual"
                        ? `${t.client.firstName ?? ""} ${t.client.lastName ?? ""
                          }`.trim()
                        : t.client.organizationName ?? ""
                      : "-";
                    const owner = assignedByMe
                      ? t.assignedTo
                      : t.ownerShipBy?.status?.toLowerCase() === "inactive"
                        ? t.assignedTo
                        : t.ownerShipBy ?? t.assignedTo;
                    const ownerName = owner?.name ?? "-";
                    const shortId = `T-${t.id.slice(0, 6).toUpperCase()}`;
                    return (
                      <div
                        key={t.id}
                        className="rounded-md border bg-white p-3 shadow-sm"
                      >
                        <div className="flex items-center justify-between gap-3">
                          {showDailyTrack && needsDailyTrack(t, agent?.id) ? (
                            <DailyTrackCell
                              taskId={t.id}
                              entry={dailyTrack[t.id]}
                              onSaved={setDailyTrack}
                              onTaskChanged={onTaskChanged}
                            />
                          ) : null}
                          <div className="flex flex-col flex-1 min-w-0">
                            <Link
                              href={`/task/${t.id}`}
                              className="font-medium text-[#1f7aff]"
                            >
                              {shortId}
                            </Link>
                            <span className="text-xs text-muted-foreground">
                              {t.title || "-"}
                            </span>
                            {durationStyles[t.followUpDuration ?? ""] && (
                              <span className={`mt-1 inline-block w-fit rounded-full px-2 py-0.5 text-xs font-semibold ${durationStyles[t.followUpDuration ?? ""].badge}`}>
                                {durationStyles[t.followUpDuration ?? ""].label}
                              </span>
                            )}
                            {showDailyTrack && (
                              <DailyTrackDueNotice
                                task={t}
                                agentId={agent?.id}
                                done={!!dailyTrack[t.id]}
                              />
                            )}
                          </div>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Link
                                href={`/task/${t.id}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-muted"
                                aria-label="View task details"
                              >
                                <Eye className="h-4 w-4" />
                              </Link>
                            </TooltipTrigger>
                            <TooltipContent sideOffset={6}>
                              View task details
                            </TooltipContent>
                          </Tooltip>
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-2 text-sm text-muted-foreground">
                          <div>
                            <div className="font-medium text-foreground">
                              Client
                            </div>
                            <div
                              className="truncate max-w-[160px]"
                              title={clientName}
                            >
                              {clientName || "-"}
                            </div>
                          </div>
                          <div>
                            <div className="font-medium text-foreground">
                              Assigned To
                            </div>
                            <div className="flex items-center gap-2">
                              <Avatar className="h-6 w-6">
                                <AvatarFallback className="text-[9px]">
                                  {(ownerName || "-")
                                    .toUpperCase()
                                    .split(" ")
                                    .map((n) => n[0])
                                    .join("") || "?"}
                                </AvatarFallback>
                              </Avatar>
                              <span
                                className="truncate max-w-[120px]"
                                title={ownerName}
                              >
                                {ownerName}
                              </span>
                            </div>
                          </div>

                          <div>
                            <div className="font-medium text-foreground">
                              Priority
                            </div>
                            <div className="truncate max-w-[160px]">
                              {t.priority || "-"}
                            </div>
                          </div>
                          <div>
                            <div className="font-medium text-foreground">
                              Due Date
                            </div>
                            <div>{formatDate(t.dueDate)}</div>
                          </div>

                          <div className="col-span-2">
                            <div className="font-medium text-foreground">
                              {trigger ? "Trigger" : retainershipTasks ? "Next Trigger Date" : "Progress"}
                            </div>
                            {trigger ? (
                              <div className="mt-1 flex flex-col gap-0.5">
                                <span>
                                  Next task period: {formatDate(t.currentPeriodStart ?? t.triggerDate)} to{" "}
                                  {formatDate(t.triggerDate ?? t.nextDueDate)}
                                </span>
                                <span>Next Due Date: {formatDate(t.nextDueDate ?? t.triggerDate)}</span>
                              </div>
                            ) : retainershipTasks ? (
                              <div className="mt-1 flex items-center gap-2">
                                <Calendar className="h-4 w-4 text-muted-foreground" />
                                <span>{formatDate(t.triggerDate ?? t.nextDueDate)}</span>
                              </div>
                            ) : (
                              <div className="mt-1 w-full">
                                <Progress value={t.progress ?? 0} />
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="flex justify-end">
        <Link
          href={(() => {
            const params = new URLSearchParams();
            // Trigger tasks are the scheduled/inactive occurrences, which the
            // task list selects with `trigger=true`. A status filter would
            // contradict that -- they are matched on triggerDate and active
            // state, not status -- so the two are mutually exclusive.
            if (trigger) {
              params.set("trigger", "true");
              // Without the scope the task list falls back to the
              // legislation-only trigger query, which is a different set of
              // tasks than the section the link sits under.
              if (triggerScope) params.set("scope", triggerScope);
            } else {
              params.set("status", sectionLabelToStatus(label));
            }
            if (retainershipTasks) params.set("retainershipTasks", "true");
            if (assignedByMe) params.set("assignedBy", "me");
            return `/task?${params.toString()}`;
          })()}
          className="bg-[#003459] cursor-pointer text-white text-[14px] py-[10px] mt-[10px] px-[10px] rounded-[5px] inline-block"
        >
          View more
        </Link>
      </div>
    </>
  );
}

const SECTION_LIMIT = 3;

export default function MyTasksPage() {
  const [sections, setSections] = useState<Record<string, Task[]>>({});
  const [sectionCounts, setSectionCounts] = useState<Record<string, number>>({});
  const [counts, setCounts] = useState({
    total: 0,
    completed: 0,
    inprogress: 0,
    todo: 0,
  });
  const [loading, setLoading] = useState(true);
  const [futureTasks, setFutureTasks] = useState<Task[]>([]);
  const [futureTotal, setFutureTotal] = useState(0);
  const { agent, isLoading: authLoading } = useAuth();
  // Read the permission from the live profile rather than the localStorage copy
  // in useAuth, so an admin revoking it takes effect without a re-login.
  const currentAgent = useAgentContext();
  const canCreateTask = currentAgent?.canCreateTask !== false;

  useEffect(() => {
    // The future list is supplementary: it loads on its own so the status
    // sections never wait for it, and a failure here cannot blank them.
    const loadFuture = async (agentId: string) => {
      try {
        // A completed recurring standard task drops out of every status
        // section until the cron rolls it over, so the agent had no way to see
        // when it comes back. `scope=standard` returns exactly those upcoming
        // occurrences (no legislation, no retainership) for the Future Tasks
        // section.
        const res = await fetchWithAuth(
          `/api/tasks?trigger=true&scope=standard&lite=true&limit=${SECTION_LIMIT}&assignedToId=${encodeURIComponent(
            agentId
          )}`,
          { silent401: true }
        );
        const data = res.ok ? await res.json() : null;
        setFutureTasks(data?.tasks ?? []);
        setFutureTotal(data?.total ?? data?.tasks?.length ?? 0);
      } catch (e) {
        console.error(e);
        setFutureTasks([]);
        setFutureTotal(0);
      }
    };

    const load = async () => {
      if (!agent) {
        setSections({});
        setLoading(false);
        return;
      }
      loadFuture(agent.id);
      try {
        const res = await fetchWithAuth(
          `/api/tasks?summary=true&limit=${SECTION_LIMIT}&assignedToId=${encodeURIComponent(
            agent.id
          )}`
        );
        if (!res.ok) throw new Error("Failed to fetch tasks");
        const data = await res.json();
        setSections(data.sections ?? {});
        setSectionCounts(data.sectionCounts ?? {});
        setCounts(
          data.counts ?? {
            total: 0,
            completed: 0,
            inprogress: 0,
            todo: 0,
          }
        );
      } catch (e) {
        console.error(e);
        setSections({});
      } finally {
        setLoading(false);
      }
    };
    if (!authLoading) {
      load();
    }
  }, [agent, authLoading]);

  const { total, completed, inprogress, todo } = counts;

  const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0);

  const handleDayTrackMove = (taskId: string, patch: DailyTrackTaskPatch) => {
    const next = moveToFollowUps({ sections, sectionCounts }, taskId, patch);
    setSections(next.sections);
    setSectionCounts(next.sectionCounts);
  };

  const tasksNew = sections.todo ?? [];
  const tasksInProgress = sections.inprogress ?? [];
  const tasksCompleted = sections.completed ?? [];
  const tasksHold = sections.hold ?? [];

  return (
    <section className="container mx-auto p-6 max-w-7xl space-y-8 overflow-x-hidden min-w-0">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">My Tasks</h1>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <StatCard
          title="Total Tasks"
          value={total}
          percent={100}
          Icon={ClipboardList}
          variant="total"
        />
        <StatCard
          title="Completed"
          value={completed}
          percent={pct(completed)}
          Icon={CheckCircle2}
          variant="completed"
        />
        <StatCard
          title="In Progress"
          value={inprogress}
          percent={pct(inprogress)}
          Icon={Loader2}
          variant="inprogress"
        />
        <StatCard
          title="Pending"
          value={todo}
          percent={pct(todo)}
          Icon={Clock}
          variant="pending"
        />
      </div>

      {/* Sub header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">Task Management</h2>
          <p className="text-muted-foreground text-sm">
            Manage and track your legal tasks
          </p>
        </div>
        {canCreateTask && (
          <Link href="/task/create">
            <Button className="bg-[#003459] cursor-pointer hover:bg-[#003459] text-white">
              <Plus className="h-4 w-4 mr-2" /> Add New Task
            </Button>
          </Link>
        )}
      </div>

      {/* Tables */}
      {loading ? (
        <div className="flex justify-center items-center py-16 text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin mr-2" /> Loading tasks...
        </div>
      ) : (
        <div className="space-y-[40px]">
          <SectionTable label="New Task" count={sectionCounts.todo} tasks={tasksNew} />
          <SectionTable label="In Progress" count={sectionCounts.inprogress} tasks={tasksInProgress} onTaskChanged={handleDayTrackMove} />
          <SectionTable label="Instances" count={sectionCounts.followup} tasks={sections.followup ?? []} />
          <SectionTable label="Hold" count={sectionCounts.hold} tasks={tasksHold} />
          {futureTasks.length > 0 && (
            <SectionTable
              label="Future Tasks"
              count={futureTotal}
              tasks={futureTasks.slice(0, SECTION_LIMIT)}
              trigger={true}
              triggerScope="standard"
            />
          )}
          <SectionTable label="Completed" count={sectionCounts.completed} tasks={tasksCompleted} />
        </div>
      )}
    </section>
  );
}
