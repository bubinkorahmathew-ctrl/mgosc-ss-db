import { z } from "zod";
import { isRealDate, MAX_OVBS_DAYS, STAFF_ROLES } from "@/lib/ovbs";
import { mobile, optionalEmail, optionalText, requiredText, uuid } from "./common";

const date = z.string().refine(isRealDate, "Enter a valid date.");
const optionalInt = (min: number, max: number) => z.union([z.number(), z.string(), z.null()]).optional()
  .transform((v) => (v === "" || v == null ? null : Number(v)))
  .pipe(z.number().int(`Enter a whole number.`).min(min).max(max).nullable());
const amount = z.union([z.string(), z.number(), z.null()]).optional()
  .transform((v) => (v === "" || v == null ? null : String(v).trim()))
  .pipe(z.string().regex(/^\d{1,10}(\.\d{1,2})?$/, "Enter an amount like 25 or 25.50.").nullable());

export const programSchema = z.object({
  id: uuid.optional(),
  name: requiredText("Name", 120),
  year: z.coerce.number().int().min(2020).max(2100),
  start_date: date,
  end_date: date,
  venue: optionalText("Venue", 200),
  status: z.enum(["planned", "ongoing", "completed"]).default("planned"),
}).refine((p) => p.end_date >= p.start_date, { path: ["end_date"], message: "The end date can't be before the start date." })
  .refine((p) => (Date.parse(p.end_date) - Date.parse(p.start_date)) / 864e5 < MAX_OVBS_DAYS, { path: ["end_date"], message: `At most ${MAX_OVBS_DAYS} days.` });

export const programDaysSchema = z.object({ program_id: uuid, dates: z.array(date).min(1, "Keep at least one session day.").max(MAX_OVBS_DAYS) });

export const ovbsClassSchema = z.object({
  id: uuid.optional(),
  program_id: uuid,
  name: requiredText("Class name", 80),
  min_age: optionalInt(0, 30),
  max_age: optionalInt(0, 30),
  capacity: optionalInt(1, 500),
  staff_ids: z.array(uuid).max(20).default([]),
}).refine((c) => c.min_age === null || c.max_age === null || c.min_age <= c.max_age, { path: ["max_age"], message: "The maximum age can't be below the minimum." });

export const staffSchema = z.object({
  id: uuid.optional(),
  profile_id: z.union([uuid, z.literal(""), z.null()]).optional().transform((v) => v || null),
  full_name: z.string().optional().default(""),
  phone: z.string().optional().nullable().transform((v) => (v ? v.replace(/[\s-]/g, "") || null : null))
    .pipe(z.string().regex(/^\+?\d{8,15}$/, "Enter a valid phone number.").nullable()),
  email: optionalEmail,
  home_church_or_parish: optionalText("Home church or parish", 120),
  role: z.enum(STAFF_ROLES).default("class_teacher"),
  qualification: optionalText("Qualification", 200),
  availability_notes: optionalText("Availability", 1000),
  special_notes: optionalText("Special notes", 1000),
  active: z.boolean().default(true),
  fields: z.record(uuid, z.string().max(500)).default({}),
}).superRefine((s, ctx) => {
  if (!s.profile_id && !s.full_name.trim()) ctx.addIssue({ code: "custom", path: ["full_name"], message: "Name is required." });
  if (s.full_name.length > 120) ctx.addIssue({ code: "custom", path: ["full_name"], message: "Name is too long." });
}).transform((s) => ({ ...s, full_name: s.full_name.trim().replace(/\s+/g, " ") }));

export const staffLoginSchema = z.object({
  staff_id: uuid,
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.").max(254)),
});

export const staffFieldSchema = z.object({
  id: uuid.optional(),
  label: requiredText("Label", 80),
  field_type: z.enum(["text", "number", "date", "yes_no"]),
  required: z.boolean().default(false),
  sort_order: z.coerce.number().int().min(0).max(999).default(0),
  active: z.boolean().default(true),
});

export const externalChildSchema = z.object({
  full_name: requiredText("Child's name", 120),
  dob: date,
  gender: z.enum(["male", "female"], { error: "Select gender." }),
  parent_name: requiredText("Parent's name", 120),
  parent_phone: mobile("Parent's phone"),
  school_class: optionalText("School class", 40),
  address: optionalText("Address", 500),
  church_or_parish: optionalText("Church or parish", 120),
  notes: optionalText("Notes", 1000),
});

export const addChildSchema = z.object({
  program_id: uuid,
  class_id: z.union([uuid, z.literal(""), z.null()]).optional().transform((v) => v || null),
  fee: amount,
  child: externalChildSchema,
});

export const enrolSchema = z.object({
  program_id: uuid,
  student_ids: z.array(uuid).min(1, "Choose at least one student.").max(500),
  class_id: z.union([uuid, z.literal("suggest"), z.literal(""), z.null()]).transform((v) => v || null),
});

export const updateParticipantSchema = z.object({
  id: uuid,
  class_id: z.union([uuid, z.literal(""), z.null()]).optional().transform((v) => v || null),
  status: z.enum(["pending", "registered", "attended", "withdrawn"]),
  fee: amount,
  notes: optionalText("Notes", 1000),
  child: externalChildSchema.optional(),
});

export const moveSchema = z.object({
  program_id: uuid,
  ids: z.array(uuid).min(1).max(500),
  class_id: z.union([uuid, z.literal(""), z.null()]).transform((v) => v || null),
});

export const ovbsAttendanceSchema = z.object({
  class_id: uuid,
  date,
  entries: z.array(z.object({
    participant_id: uuid,
    status: z.enum(["present", "absent", "late"]),
    remark: optionalText("Remark", 200),
  })).min(1).max(500),
});
