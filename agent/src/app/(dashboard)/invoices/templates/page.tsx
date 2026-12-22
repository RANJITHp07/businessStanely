"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "react-toastify";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Edit,
  FileText,
  Filter,
  Loader2,
  MoreHorizontal,
  Plus,
  Search,
  Star,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useTablePage } from "@/hooks/useTablePage";
import { formatInvoiceNumber, TEMPLATE_STYLES, type InvoiceTemplate } from "@/lib/invoice";

const ALL_STATES = "All States";
const ALL_DESIGNS = "All Designs";

export default function InvoiceTemplatesPage() {
  const router = useRouter();
  const [templates, setTemplates] = useState<InvoiceTemplate[] | null>(null);
  const [deleting, setDeleting] = useState<InvoiceTemplate | null>(null);

  const [search, setSearch] = useState("");
  const [state, setState] = useState(ALL_STATES);
  const [design, setDesign] = useState(ALL_DESIGNS);
  const { currentPage, setCurrentPage, itemsPerPage, setItemsPerPage, clampToTotalPages } =
    useTablePage("admin-invoice-templates");

  const term = search.trim().toLowerCase();
  const filtered = (templates ?? []).filter(
    (t) =>
      (state === ALL_STATES || t.state === state) &&
      (design === ALL_DESIGNS || t.templateStyle === design) &&
      [t.name, t.businessName, t.gstin, t.numberPrefix].some((v) => v.toLowerCase().includes(term)),
  );
  const states = [...new Set((templates ?? []).map((t) => t.state).filter(Boolean))].sort();
  const totalPages = Math.ceil(filtered.length / itemsPerPage);
  const rows = filtered.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  useEffect(() => {
    clampToTotalPages(totalPages);
  }, [totalPages, clampToTotalPages]);

  const resetFilters = () => {
    setSearch("");
    setState(ALL_STATES);
    setDesign(ALL_DESIGNS);
  };

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/invoices/templates", { cache: "no-store" });
      if (!res.ok) throw new Error();
      const all: InvoiceTemplate[] = await res.json();
      setTemplates(all.filter((t) => !t.deletedAt));
    } catch {
      toast.error("Failed to load templates");
      setTemplates([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const request = async (id: string, init: RequestInit, success: string) => {
    try {
      const res = await fetch(`/api/invoices/templates/${id}`, {
        ...init,
        headers: { "Content-Type": "application/json" },
      });
      if (!res.ok) throw new Error((await res.json()).error || "Something went wrong");
      toast.success(success);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong");
    }
  };

  return (
    <div className="w-full container mx-auto px-3 sm:px-4 md:px-6 py-4 md:py-6 max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:justify-between md:items-center">
        <div className="flex items-start gap-3">
          <Button variant="ghost" size="icon" onClick={() => router.push("/invoices")} aria-label="Back">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold break-words">Invoice Templates</h1>
            <p className="text-sm sm:text-base text-muted-foreground mt-2">
              One per company: details, numbering, bank and design
            </p>
          </div>
        </div>
        <Link href="/invoices/templates/new" className="w-full md:w-auto">
          <Button className="w-full md:w-auto bg-[#003459] hover:bg-[#003459] text-white rounded-lg px-4 py-2 flex items-center justify-center gap-2 cursor-pointer shadow-none hover:shadow-md transition-shadow duration-300">
            <Plus className="h-4 w-4" />
            Create Template
          </Button>
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Filter className="h-5 w-5" />
            Filters &amp; Search
          </CardTitle>
          <CardDescription>Filter and search through your templates</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="search" className="text-sm sm:text-base">
              Search Templates
            </Label>
            <div className="relative mt-2">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                id="search"
                placeholder="Search by template, company, GSTIN, prefix..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-10 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
            <div className="space-y-2">
              <Label className="text-sm sm:text-base">State</Label>
              <Select value={state} onValueChange={setState}>
                <SelectTrigger className="w-full text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[ALL_STATES, ...states].map((value) => (
                    <SelectItem key={value} value={value} className="text-sm">
                      {value}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-sm sm:text-base">Design</Label>
              <Select value={design} onValueChange={setDesign}>
                <SelectTrigger className="w-full text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[{ value: ALL_DESIGNS, label: ALL_DESIGNS }, ...TEMPLATE_STYLES].map((style) => (
                    <SelectItem key={style.value} value={style.value} className="text-sm">
                      {style.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="flex justify-end">
            <Button
              onClick={resetFilters}
              className="cursor-pointer hover:text-white text-white bg-[#f42b03] hover:bg-[#f42b03] rounded-lg px-3 sm:px-4 py-2 text-xs sm:text-sm shadow-none hover:shadow-lg transition-shadow duration-300"
              variant="outline"
            >
              Clear
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg sm:text-xl">
            <FileText className="h-5 w-5 flex-shrink-0" />
            Templates ({filtered.length})
          </CardTitle>
        </CardHeader>
        {!templates ? (
          <div className="flex justify-center items-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <CardContent className="px-3 sm:px-6">
            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs sm:text-sm">Template</TableHead>
                    <TableHead className="text-xs sm:text-sm">Company</TableHead>
                    <TableHead className="text-xs sm:text-sm">GSTIN</TableHead>
                    <TableHead className="text-xs sm:text-sm">State</TableHead>
                    <TableHead className="text-xs sm:text-sm">Next invoice #</TableHead>
                    <TableHead className="text-xs sm:text-sm">Design</TableHead>
                    <TableHead className="text-xs sm:text-sm text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-8 text-sm text-muted-foreground">
                        {templates.length === 0 ? "No templates yet." : "No templates found matching your criteria."}
                      </TableCell>
                    </TableRow>
                  ) : (
                    rows.map((template) => (
                      <TableRow
                        key={template.id}
                        className="cursor-pointer hover:bg-muted/50"
                        onClick={() => router.push(`/invoices/templates/${template.id}`)}
                      >
                        <TableCell className="font-medium text-sm">
                          {template.name}
                          {template.isDefault && <Badge className="ml-2 bg-gray-200 text-black">Default</Badge>}
                        </TableCell>
                        <TableCell className="text-sm">{template.businessName || "-"}</TableCell>
                        <TableCell className="text-sm">{template.gstin || "-"}</TableCell>
                        <TableCell className="text-sm">{template.state || "-"}</TableCell>
                        <TableCell className="text-sm">
                          {formatInvoiceNumber(template.numberPrefix, template.nextNumber, template.numberPadding)}
                        </TableCell>
                        <TableCell>
                          <span className="flex items-center gap-2 text-sm">
                            <span
                              className="h-3 w-3 rounded-full"
                              style={{ backgroundColor: template.accentColor }}
                            />
                            <span className="capitalize">{template.templateStyle}</span>
                          </span>
                        </TableCell>
                        {/* The menu must not also open the editor. */}
                        <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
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
                                <Link href={`/invoices/templates/${template.id}`}>
                                  <Edit className="mr-2 h-4 w-4" />
                                  Edit Template
                                </Link>
                              </DropdownMenuItem>
                              {!template.isDefault && (
                                  <DropdownMenuItem
                                    onClick={() =>
                                      request(
                                        template.id,
                                        { method: "PUT", body: JSON.stringify({ action: "default" }) },
                                        "Default template changed",
                                      )
                                    }
                                  >
                                    <Star className="mr-2 h-4 w-4" />
                                    Set as Default
                                  </DropdownMenuItem>
                              )}
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                className="text-destructive"
                                onClick={() => setDeleting(template)}
                              >
                                <Trash2 className="mr-2 h-4 w-4" />
                                Delete Template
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
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mt-6 pt-4 border-t">
                <div className="text-xs sm:text-sm text-muted-foreground">
                  Page {currentPage} of {totalPages}
                </div>
                <div className="flex items-center flex-wrap gap-2">
                  <Select
                    value={String(itemsPerPage)}
                    onValueChange={(value) => {
                      setItemsPerPage(Number(value));
                      setCurrentPage(1);
                    }}
                  >
                    <SelectTrigger className="w-28 text-xs sm:text-sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {[5, 10, 20, 50].map((value) => (
                        <SelectItem key={value} value={String(value)}>
                          {value} / page
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {(
                    [
                      [ChevronsLeft, "First page", 1],
                      [ChevronLeft, "Previous page", currentPage - 1],
                      [ChevronRight, "Next page", currentPage + 1],
                      [ChevronsRight, "Last page", totalPages],
                    ] as const
                  ).map(([Icon, label, page]) => (
                    <Button
                      key={label}
                      variant="outline"
                      size="sm"
                      aria-label={label}
                      disabled={page < 1 || page > totalPages || page === currentPage}
                      onClick={() => setCurrentPage(page)}
                    >
                      <Icon className="h-4 w-4" />
                    </Button>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        )}
      </Card>

      <AlertDialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete &quot;{deleting?.name}&quot;?</AlertDialogTitle>
            <AlertDialogDescription>
              It can no longer be picked for invoices. Invoices already made with it do not change.
              {deleting?.isDefault && (templates?.length ?? 0) > 1 && " Another template becomes the default."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              onClick={() => deleting && request(deleting.id, { method: "DELETE" }, "Template deleted")}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
