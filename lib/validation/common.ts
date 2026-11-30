import { z } from "zod";
import { SCHOOL_CLASSES } from "@/lib/config";
import { todayISO } from "@/lib/dates";
import { matchDiocese } from "@/lib/dioceses";

/** Normalise to NFC (important for Malayalam) and collapse whitespace. */
const clean = (s: string) => s.normalize("NFC").replace(/\s+/g, " ").trim();
// Disallow control characters and angle brackets; everything else (incl. Malayalam) is fine.
const SAFE_TEXT = /^[^\u0000-\u001f\u007f<>]*$/;

// z.guid(): any 8-4-4-4-12 hex id, as Postgres accepts (z.uuid() rejects the seed's fixed ids).
export const uuid = z.guid("Invalid id.");

export const requiredText = (label: string, max = 120) =>
  z.string({ error: `${label} is required.` })
    .transform(clean)
    .pipe(z.string().min(1, `${label} is required.`).max(max, `${label} is too long.`)
      .regex(SAFE_TEXT, `${label} contains characters that are not allowed.`));

export const optionalText = (label: string, max = 200) =>
  z.string().optional().nullable()
    .transform((v) => (v == null ? null : clean(v) || null))
    .pipe(z.string().max(max, `${label} is too long.`)
      .regex(SAFE_TEXT, `${label} contains characters that are not allowed.`).nullable());

/** Indian mobile/landline: 10-15 digits, optional +, spaces or dashes allowed. Stored as digits (+ kept). */
export const phone = z.string({ error: "Phone number is required." })
  .transform((v) => v.replace(/[\s-]/g, ""))
  .pipe(z.string().regex(/^\+?\d{10,15}$/, "Enter a valid phone number (10 digits)."));

/** Optional phone, any country (e.g. +91 98470 12345): optional +, 8 to 15 digits. Empty = null. `label` as used mid-sentence. */
export const optionalIntlPhone = (label: string) => z.string().optional().nullable()
  .transform((v) => (v ? v.replace(/[\s()-]/g, "") || null : null))
  .pipe(z.string().regex(/^\+?\d{8,15}$/, `Enter a valid ${label}: 8 to 15 digits, with an optional + country code.`).nullable());

/** Optional diocese: one from lib/dioceses.ts (any spelling of the dash or case), stored in the list's spelling. */
export const optionalDiocese = z.string().optional().nullable()
  .transform((v) => (v?.trim() ? matchDiocese(v) ?? `?${v.trim()}` : null))
  .pipe(z.string().refine((v) => !v.startsWith("?"), "Choose a diocese from the list.").nullable());

/** Required mobile, any country: optional +, 8 to 15 digits. Spaces and dashes are removed. */
export const mobile = (label: string) => z.string({ error: `${label} is required.` })
  .transform((v) => v.replace(/[\s-]/g, ""))
  .pipe(z.string().min(1, `${label} is required.`)
    .regex(/^\+?\d{8,15}$/, `Enter a valid ${label.toLowerCase()}: 8 to 15 digits, with an optional + country code.`));

export const optionalPhone = z.string().optional().nullable()
  .transform((v) => (v ? v.replace(/[\s-]/g, "") : null))
  .pipe(z.string().regex(/^\+?\d{10,15}$/, "Enter a valid phone number (10 digits).").nullable());

export const optionalEmail = z.string().optional().nullable()
  .transform((v) => (v ? v.trim().toLowerCase() || null : null))
  .pipe(z.email("Enter a valid email address.").max(254, "Email is too long.").nullable());

/** Year of passing 12th standard: optional, 1950 to this year. Accepts "2010" from a form. */
export const optionalPassYear = z.union([z.number(), z.string(), z.null()]).optional()
  .transform((v) => (v === "" || v === null || v === undefined ? null : Number(v)))
  .pipe(z.number({ error: "Enter a year like 2010." }).int("Enter a year like 2010.")
    .min(1950, "Enter a year from 1950.")
    .refine((y) => y <= Number(todayISO().slice(0, 4)), "The year cannot be in the future.")
    .nullable());

/** A real calendar date: Date.parse alone would accept 2026-02-30. */
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date.")
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }, "Enter a valid date.");

export const dob = isoDate
  .refine((s) => s <= todayISO(), "Date of birth cannot be in the future.")
  .refine((s) => s >= "1990-01-01", "Please check the date of birth.");

export const genderEnum = z.enum(["male", "female"], { error: "Select gender." });
export const studentStatusEnum = z.enum(["active", "inactive", "passed_out"]);

export const schoolClass = z.enum(SCHOOL_CLASSES, { error: "Select the school class." });

/** Checkbox / "on" / "true" -> boolean */
export const boolish = z.union([z.boolean(), z.string()])
  .optional()
  .transform((v) => v === true || v === "true" || v === "on" || v === "yes");

/** The personal fields shared by registrations and students. */
export const personalFields = z.object({
  full_name: requiredText("Child's name"),
  dob,
  gender: genderEnum,
  father_name: requiredText("Father's name", 120),
  mother_name: optionalText("Mother's name", 120),
  father_phone: mobile("Father's mobile number"),
  guardian_phone: phone,
  email: optionalEmail,
  address: optionalText("Address", 500),
  school_class: schoolClass,
  school_name: optionalText("School name", 160),
  prayer_unit_id: z.string({ error: "Select the prayer unit." }).min(1, "Select the prayer unit.")
    .pipe(z.guid("Select the prayer unit.")),
  baptism_name: optionalText("Baptism name", 120),
});
export type PersonalFields = z.output<typeof personalFields>;
export type PersonalFieldsInput = z.input<typeof personalFields>;
