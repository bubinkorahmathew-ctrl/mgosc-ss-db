"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import type { z } from "zod";
import { createStudent, updateStudent } from "@/actions/students";
import { studentSchema } from "@/lib/validation/student";
import { DIOCESE_GROUPS } from "@/lib/dioceses";
import { PersonalFieldsFieldset, type PrayerUnitOption } from "@/components/form/personal-fields";
import { Field, NativeSelect } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";

type In = z.input<typeof studentSchema>;
type Out = z.output<typeof studentSchema>;

export function StudentForm({ student, classes, teacherClassId, prayerUnits }: {
  student?: In & { id: string };
  /** set on the teacher's form: own classes only, always active */
  teacherClassId?: string;
  classes: { id: string; label: string }[];
  prayerUnits: PrayerUnitOption[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [serverErrors, setServerErrors] = useState<Record<string, string[]>>();
  const form = useForm<In, unknown, Out>({
    resolver: zodResolver(studentSchema),
    defaultValues: student ?? { status: "active", class_id: teacherClassId ?? "" },
  });
  const { errors } = form.formState;
  const err = (k: "india_address" | "india_phone" | "india_parish" | "diocese") => errors[k]?.message ?? serverErrors?.[k]?.[0];

  const onSubmit = form.handleSubmit((values) =>
    start(async () => {
      setServerErrors(undefined);
      if (student) {
        const res = await updateStudent({ ...values, id: student.id });
        if (!res.ok) { setServerErrors(res.fieldErrors); toast.error(res.error); return; }
        toast.success("Student updated.");
        router.push(`/admin/students/${student.id}`);
      } else {
        const res = await createStudent(values);
        if (!res.ok) { setServerErrors(res.fieldErrors); toast.error(res.error); return; }
        toast.success(res.message ?? "Student added.");
        router.push(`/${teacherClassId ? "teacher" : "admin"}/students/${res.data!.id}`);
      }
    }),
  );

  return (
    <Card>
      <CardContent>
        <form onSubmit={onSubmit} noValidate className="space-y-6">
          <PersonalFieldsFieldset register={form.register} errors={errors} serverErrors={serverErrors}
            prayerUnits={prayerUnits} />
          <fieldset className="grid gap-4 border-t pt-4 sm:grid-cols-2">
            <legend className="mb-2 text-sm font-semibold">In India <span className="font-normal text-muted-foreground">(optional)</span></legend>
            <div className="sm:col-span-2">
              <Field id="india_address" label="Address in India" error={err("india_address")}>
                <Textarea id="india_address" rows={2} maxLength={500} autoComplete="off" {...form.register("india_address")} />
              </Field>
            </div>
            <Field id="india_phone" label="Contact number in India" hint="e.g. +91 98470 12345" error={err("india_phone")}>
              <Input id="india_phone" type="tel" inputMode="tel" autoComplete="off" {...form.register("india_phone")} />
            </Field>
            <Field id="india_parish" label="Parish in India" error={err("india_parish")}>
              <Input id="india_parish" maxLength={120} autoComplete="off" {...form.register("india_parish")} />
            </Field>
            <Field id="diocese" label="Diocese" error={err("diocese")}>
              <NativeSelect id="diocese" {...form.register("diocese")}>
                <option value="">Not given</option>
                {DIOCESE_GROUPS.map((g) => (
                  <optgroup key={g.label} label={g.label}>
                    {g.dioceses.map((d) => <option key={d} value={d}>{d}</option>)}
                  </optgroup>
                ))}
              </NativeSelect>
            </Field>
          </fieldset>
          <div className="grid gap-4 border-t pt-4 sm:grid-cols-2">
            <Field id="class_id" label="Sunday School class" error={errors.class_id?.message}>
              <NativeSelect id="class_id" {...form.register("class_id")}>
                {!teacherClassId && <option value="">No class</option>}
                {classes.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </NativeSelect>
            </Field>
            {!teacherClassId && (
              <Field id="status" label="Status" error={errors.status?.message}>
                <NativeSelect id="status" {...form.register("status")}>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="passed_out">Passed out</option>
                </NativeSelect>
              </Field>
            )}
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={() => router.back()} disabled={pending}>Cancel</Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />} {student ? "Save changes" : "Add student"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
