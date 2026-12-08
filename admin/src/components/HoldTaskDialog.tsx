"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { istDateKey } from "@/lib/dailyTrack";

const REASONS = [
  "Client requested to hold for some time",
  "LegalStanley requested to hold for some time",
];
const OTHER = "Other";

export type HoldDetails = { holdReason: string; holdUntil: string };

export function HoldTaskDialog({
  open,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  onCancel: () => void;
  onConfirm: (details: HoldDetails) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onCancel()}>
      <DialogContent>
        {/* Mounted only while open, so each opening starts blank. */}
        <HoldForm onCancel={onCancel} onConfirm={onConfirm} />
      </DialogContent>
    </Dialog>
  );
}

function HoldForm({
  onCancel,
  onConfirm,
}: {
  onCancel: () => void;
  onConfirm: (details: HoldDetails) => void;
}) {
  const [choice, setChoice] = useState("");
  const [other, setOther] = useState("");
  const [holdUntil, setHoldUntil] = useState("");

  const tomorrow = istDateKey(new Date(Date.now() + 24 * 60 * 60 * 1000));
  const holdReason = choice === OTHER ? other.trim() : choice;
  const valid = holdReason !== "" && holdUntil >= tomorrow;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onConfirm({ holdReason, holdUntil });
      }}
    >
      <DialogHeader>
        <DialogTitle>Why are you moving the task to Hold?</DialogTitle>
      </DialogHeader>
      <div className="space-y-2">
        {[...REASONS, OTHER].map((reason) => (
          <label key={reason} className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="radio"
              name="hold-reason"
              checked={choice === reason}
              onChange={() => setChoice(reason)}
            />
            {reason === OTHER ? "Other reason" : reason}
          </label>
        ))}
        {choice === OTHER && (
          <Input
            autoFocus
            aria-label="Other reason"
            placeholder="Enter the reason"
            value={other}
            onChange={(e) => setOther(e.target.value)}
          />
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor="hold-until">When should the task come back to New Tasks?</Label>
        <Input
          id="hold-until"
          type="date"
          min={tomorrow}
          value={holdUntil}
          onChange={(e) => setHoldUntil(e.target.value)}
        />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={!valid}>
          Move to Hold
        </Button>
      </DialogFooter>
    </form>
  );
}
