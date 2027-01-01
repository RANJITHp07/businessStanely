"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface HistoryEvent {
  action: string;
  by: string;
  role?: string | null;
  at: string;
  note?: string | null;
}

/** Who did what to a quote or invoice. Reloads whenever `version` changes. */
export function DocHistory({ id, version }: { id: string; version: unknown }) {
  const [events, setEvents] = useState<HistoryEvent[] | null>(null);

  useEffect(() => {
    fetch(`/api/invoices/${id}/history`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then(setEvents)
      .catch(() => setEvents(null));
  }, [id, version]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>History</CardTitle>
      </CardHeader>
      <CardContent>
        {!events ? (
          <p className="text-sm text-muted-foreground">History is not available.</p>
        ) : (
          <ol className="space-y-3">
            {events.map((event, index) => (
              <li key={index} className="flex flex-wrap justify-between gap-x-4 border-b pb-3 text-sm last:border-0">
                <div>
                  <p className="font-medium">{event.action}</p>
                  <p className="text-muted-foreground">
                    By {event.by}
                    {event.role ? ` (${event.role})` : ""}
                    {event.note ? ` · ${event.note}` : ""}
                  </p>
                </div>
                <time className="text-muted-foreground">
                  {new Date(event.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                </time>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
