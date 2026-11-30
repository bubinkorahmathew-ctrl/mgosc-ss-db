"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Pencil, Trash2, UserPlus } from "lucide-react";
import { addExternalChild, removeParticipant, updateParticipant } from "@/actions/ovbs";
import { PARTICIPANT_STATUS_LABELS } from "@/lib/ovbs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, NativeSelect } from "@/components/form/field";

type Status = keyof typeof PARTICIPANT_STATUS_LABELS;
export type Child = {
  full_name: string; dob: string; gender: "male" | "female" | ""; parent_name: string; parent_phone: string;
  school_class: string; address: string; church_or_parish: string; notes: string;
};
export type ParticipantForm = { id: string; name: string; isStudent: boolean; class_id: string; status: Status; fee: string; notes: string; child?: Child };

const EMPTY_CHILD: Child = { full_name: "", dob: "", gender: "", parent_name: "", parent_phone: "", school_class: "", address: "", church_or_parish: "", notes: "" };

/** Add a child from outside, or edit any participant (class, status, fee, notes; an outside child's details). */
export function ParticipantDialog({ programId, classes, participant }: {
  programId: string; classes: { id: string; name: string }[]; participant?: ParticipantForm;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const blank = { class_id: "", status: "registered" as Status, fee: "", notes: "", child: EMPTY_CHILD };
  const [v, setV] = useState(participant ? { ...participant, child: participant.child ?? EMPTY_CHILD } : blank);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const c = v.child;
  const setChild = <K extends keyof Child>(k: K, value: Child[K]) => setV((x) => ({ ...x, child: { ...x.child, [k]: value } }));
  const external = !participant || !participant.isStudent;
  const err = (k: string) => (errors[`child.${k}`] ?? errors[k])?.[0];

  const save = () => start(async () => {
    setErrors({});
    // an outside child's notes are part of their details; a student's live on the participant row
    const res = participant
      ? await updateParticipant({ id: participant.id, class_id: v.class_id, status: v.status, fee: v.fee, notes: participant.isStudent ? v.notes : c.notes, child: participant.isStudent ? undefined : c })
      : await addExternalChild({ program_id: programId, class_id: v.class_id, fee: v.fee, child: c });
    if (!res.ok) { setErrors(res.fieldErrors ?? {}); toast.error(res.error); return; }
    toast.success(res.message ?? "Saved.");
    setOpen(false);
    if (!participant) setV(blank);
    router.refresh();
  });
  const remove = () => start(async () => {
    if (!participant || !confirm(`Remove ${participant.name} from this programme?`)) return;
    const res = await removeParticipant({ id: participant.id });
    if (!res.ok) { toast.error(res.error); return; }
    toast.success(res.message ?? "Removed.");
    setOpen(false);
    router.refresh();
  });

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) { setV(participant ? { ...participant, child: participant.child ?? EMPTY_CHILD } : blank); setErrors({}); } }}>
      <DialogTrigger render={participant ? <Button variant="ghost" size="sm" aria-label={`Edit ${participant.name}`} /> : <Button variant="outline" />}>
        {participant ? <Pencil /> : <><UserPlus /> Add child from outside</>}
      </DialogTrigger>
      <DialogContent className="max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{participant ? participant.name : "Add a child from outside"}</DialogTitle>
          <DialogDescription>
            {participant?.isStudent ? "A Sunday school student: name, age and parents come from the student record." : "A child who is not in our Sunday school."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {external && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Field id="pc-name" label="Child's name" required error={err("full_name")}>
                  <Input id="pc-name" value={c.full_name} maxLength={120} onChange={(e) => setChild("full_name", e.target.value)} />
                </Field>
              </div>
              <Field id="pc-dob" label="Date of birth" required error={err("dob")}>
                <Input id="pc-dob" type="date" value={c.dob} onChange={(e) => setChild("dob", e.target.value)} />
              </Field>
              <Field id="pc-gender" label="Gender" required error={err("gender")}>
                <NativeSelect id="pc-gender" value={c.gender} onChange={(e) => setChild("gender", e.target.value as Child["gender"])}>
                  <option value="">Select</option><option value="male">Boy</option><option value="female">Girl</option>
                </NativeSelect>
              </Field>
              <Field id="pc-parent" label="Parent's name" required error={err("parent_name")}>
                <Input id="pc-parent" value={c.parent_name} maxLength={120} onChange={(e) => setChild("parent_name", e.target.value)} />
              </Field>
              <Field id="pc-phone" label="Parent's phone" required error={err("parent_phone")}>
                <Input id="pc-phone" inputMode="tel" value={c.parent_phone} onChange={(e) => setChild("parent_phone", e.target.value)} />
              </Field>
              <Field id="pc-school" label="School class" error={err("school_class")}>
                <Input id="pc-school" value={c.school_class} maxLength={40} onChange={(e) => setChild("school_class", e.target.value)} />
              </Field>
              <Field id="pc-church" label="Church or parish" error={err("church_or_parish")}>
                <Input id="pc-church" value={c.church_or_parish} maxLength={120} onChange={(e) => setChild("church_or_parish", e.target.value)} />
              </Field>
              <div className="sm:col-span-2">
                <Field id="pc-address" label="Address" error={err("address")}>
                  <Input id="pc-address" value={c.address} maxLength={500} onChange={(e) => setChild("address", e.target.value)} />
                </Field>
              </div>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-3">
            <Field id="pc-class" label="OVBS class" hint={participant ? undefined : "Empty = suggested from age"}>
              <NativeSelect id="pc-class" value={v.class_id} onChange={(e) => setV((x) => ({ ...x, class_id: e.target.value }))}>
                <option value="">{participant ? "No class yet" : "Suggest from age"}</option>
                {classes.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
              </NativeSelect>
            </Field>
            {participant && (
              <Field id="pc-status" label="Status">
                <NativeSelect id="pc-status" value={v.status} onChange={(e) => setV((x) => ({ ...x, status: e.target.value as Status }))}>
                  {Object.entries(PARTICIPANT_STATUS_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </NativeSelect>
              </Field>
            )}
            <Field id="pc-fee" label="Fee (agreed)" error={errors.fee?.[0]} hint="Payments are receipts in Accounting">
              <Input id="pc-fee" inputMode="decimal" value={v.fee} onChange={(e) => setV((x) => ({ ...x, fee: e.target.value }))} />
            </Field>
          </div>
          <Field id="pc-notes" label="Notes (teachers see these)" error={err("notes")}>
            <Textarea id="pc-notes" rows={2} value={external ? c.notes : v.notes}
              onChange={(e) => (external ? setChild("notes", e.target.value) : setV((x) => ({ ...x, notes: e.target.value })))} />
          </Field>
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          {participant ? <Button variant="ghost" onClick={remove} disabled={pending}><Trash2 /> Remove</Button> : <span />}
          <Button onClick={save} disabled={pending}>{pending && <Loader2 className="animate-spin" />} {participant ? "Save" : "Add child"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
