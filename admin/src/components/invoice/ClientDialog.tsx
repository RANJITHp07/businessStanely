"use client";

import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export interface ClientRecord {
  id: string;
  clientType: string;
  email: string;
  phoneNumber?: string | null;
  address?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  organizationName?: string | null;
  gstNumber?: string | null;
}

export const clientDisplayName = (c: ClientRecord) =>
  c.organizationName || `${c.firstName ?? ""} ${c.lastName ?? ""}`.trim() || c.email;

/** Add a new client, or edit `client` when given. Calls onSaved with the saved record. */
export function ClientDialog({
  open,
  onOpenChange,
  client,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  client?: ClientRecord | null;
  onSaved: (client: ClientRecord) => void;
}) {
  const [clientType, setClientType] = useState("organization");
  const [organizationName, setOrganizationName] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [address, setAddress] = useState("");
  const [gstNumber, setGstNumber] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setClientType(client?.clientType || "organization");
    setOrganizationName(client?.organizationName ?? "");
    setFirstName(client?.firstName ?? "");
    setLastName(client?.lastName ?? "");
    setEmail(client?.email ?? "");
    setPhoneNumber(client?.phoneNumber ?? "");
    setAddress(client?.address ?? "");
    setGstNumber(client?.gstNumber ?? "");
  }, [open, client]);

  const isOrg = clientType === "organization";

  const save = async () => {
    if (isOrg ? !organizationName.trim() : !firstName.trim()) {
      toast.error(isOrg ? "Organization name is required" : "First name is required");
      return;
    }
    if (!email.trim()) return toast.error("Email is required");
    if (!phoneNumber.trim()) return toast.error("Phone number is required");

    const payload = {
      clientType,
      email: email.trim(),
      phoneNumber: phoneNumber.trim(),
      address: address.trim() || null,
      ...(isOrg
        ? { organizationName: organizationName.trim(), gstNumber: gstNumber.trim().toUpperCase() || null }
        : { firstName: firstName.trim(), lastName: lastName.trim() || null }),
    };

    setSaving(true);
    try {
      const res = await fetch(client ? `/api/clients/${client.id}` : "/api/clients", {
        method: client ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save the client");
      toast.success(client ? "Client updated" : "Client added");
      onSaved(data as ClientRecord);
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the client");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{client ? "Edit client" : "Add client"}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2 md:col-span-2">
            <Label>Client type</Label>
            <Select value={clientType} onValueChange={setClientType} disabled={!!client}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="organization">Organization</SelectItem>
                <SelectItem value="individual">Individual</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {isOrg ? (
            <>
              <div className="space-y-2">
                <Label>Organization name *</Label>
                <Input value={organizationName} onChange={(e) => setOrganizationName(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>GSTIN</Label>
                <Input value={gstNumber} onChange={(e) => setGstNumber(e.target.value.toUpperCase())} />
              </div>
            </>
          ) : (
            <>
              <div className="space-y-2">
                <Label>First name *</Label>
                <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Last name</Label>
                <Input value={lastName} onChange={(e) => setLastName(e.target.value)} />
              </div>
            </>
          )}
          <div className="space-y-2">
            <Label>Email *</Label>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Phone *</Label>
            <Input value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} />
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label>Address</Label>
            <Textarea rows={3} value={address} onChange={(e) => setAddress(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {client ? "Save changes" : "Add client"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
