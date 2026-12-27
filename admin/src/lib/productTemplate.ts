export interface ProductItem {
  name: string;
  description?: string | null;
  sac?: string | null;
  rate?: number | null;
  taxRate?: number | null;
  /** Filled from the template on lookup. */
  terms?: string | null;
}

/** One product, or a package of several added to a document together. */
export interface ProductTemplate {
  id: string;
  name: string;
  items: ProductItem[];
  terms?: string | null;
}

export const productKey = (name: string) => name.trim().toLowerCase();

/** A template by its name, else a single product of that name inside any template. */
export function findProducts(templates: ProductTemplate[], name: string): ProductItem[] {
  const key = productKey(name);
  if (!key) return [];
  const template = templates.find((t) => productKey(t.name) === key);
  if (template) return template.items.map((item) => ({ ...item, terms: template.terms }));
  for (const t of templates) {
    const item = t.items.find((i) => productKey(i.name) === key);
    if (item) return [{ ...item, terms: t.terms }];
  }
  return [];
}

export const productNames = (templates: ProductTemplate[]) =>
  templates.flatMap((t) => [t.name, ...t.items.map((i) => i.name)]);

/**
 * Takes out the terms of products no longer on the document and adds those of
 * new ones. Text the user typed or changed is left alone.
 */
export function syncTerms(terms: string, before: string[], after: string[]) {
  let next = terms;
  for (const block of before) {
    if (!after.includes(block)) next = next.replace(block, "");
  }
  if (next !== terms) next = next.replace(/\n{2,}/g, "\n").trim();
  for (const block of after) {
    if (!before.includes(block) && !next.includes(block)) next = next ? `${next}\n${block}` : block;
  }
  return next;
}

/** Validates a product template from the editor; returns an error message or the data. */
export function parseProductTemplate(body: unknown) {
  const input = (body ?? {}) as { name?: unknown; items?: unknown; terms?: unknown };
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  const amount = (value: unknown) =>
    value === "" || value == null || !(Number(value) >= 0) ? null : Number(value);
  const name = text(input.name);
  if (!name) return { error: "Template name is required." };
  const items = (Array.isArray(input.items) ? (input.items as Record<string, unknown>[]) : [])
    .filter((item) => text(item?.name))
    .map((item) => ({
      name: text(item.name),
      description: text(item.description) || null,
      sac: text(item.sac) || null,
      rate: amount(item.rate),
      taxRate: amount(item.taxRate),
    }));
  if (!items.length) return { error: "Add at least one product." };
  return { data: { name, items, terms: text(input.terms) || null } };
}
