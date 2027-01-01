import type { InvoiceEvent } from "@prisma/client";

/** Who is acting, as stored on a history line. */
export const actorOf = (user: { username: string }) => ({ by: user.username, role: "Admin" });

/** The stored history with one more line, ready to save on the document. */
export const addEvent = (
  doc: { history?: InvoiceEvent[] | null },
  actor: { by: string; role: string },
  action: string,
  note: string | null = null,
  at: Date = new Date(),
) => [...(doc.history ?? []), { ...actor, action, note, at }];
