/**
 * OVBS (vacation Bible school, usually 6 days a year): programmes, their session days, classes,
 * staff (internal or from outside, with custom fields), participants (our students or children
 * from outside) and attendance. Reached only through lib/repo/ovbs (Drizzle, with explicit
 * permission checks); rules in lib/ovbs.ts.
 */
import { sql } from "drizzle-orm";
import {
  boolean, check, date, decimal, index, mysqlEnum, mysqlTable, primaryKey, smallint, text, uniqueIndex, varchar,
} from "drizzle-orm/mysql-core";
import { createdAt, id, ref, utc } from "./columns";
import { events } from "./accounts";
import { profiles, students } from "./people";

export const ovbsPrograms = mysqlTable("ovbs_programs", {
  id: id(),
  name: varchar("name", { length: 120 }).notNull(),
  year: smallint("year").notNull(),
  startDate: date("start_date", { mode: "string" }).notNull(),
  endDate: date("end_date", { mode: "string" }).notNull(),
  venue: varchar("venue", { length: 200 }),
  status: mysqlEnum("status", ["planned", "ongoing", "completed"]).notNull().default("planned"),
  /** the accounting event OVBS fees and expenses are recorded under (made with the programme) */
  eventId: ref("event_id").references(() => events.id, { onDelete: "set null" }),
  createdBy: ref("created_by").references(() => profiles.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [
  index("ovbs_programs_year_idx").on(t.year),
  check("ovbs_programs_name_check", sql`char_length(trim(${t.name})) > 0`),
  check("ovbs_programs_dates_check", sql`${t.endDate} >= ${t.startDate}`),
]);

/** The programme's session days (start to end by default; skipped days removed). */
export const ovbsProgramDays = mysqlTable("ovbs_program_days", {
  programId: ref("program_id").notNull().references(() => ovbsPrograms.id, { onDelete: "cascade" }),
  date: date("date", { mode: "string" }).notNull(),
}, (t) => [
  primaryKey({ columns: [t.programId, t.date] }),
]);

export const ovbsClasses = mysqlTable("ovbs_classes", {
  id: id(),
  programId: ref("program_id").notNull().references(() => ovbsPrograms.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 80 }).notNull(),
  minAge: smallint("min_age"),
  maxAge: smallint("max_age"),
  capacity: smallint("capacity"),
  createdAt: createdAt(),
}, (t) => [
  uniqueIndex("ovbs_classes_name_key").on(t.programId, t.name),
  check("ovbs_classes_name_check", sql`char_length(trim(${t.name})) > 0`),
  check("ovbs_classes_age_check", sql`(${t.minAge} is null or ${t.minAge} between 0 and 30) and (${t.maxAge} is null or ${t.maxAge} between 0 and 30) and (${t.minAge} is null or ${t.maxAge} is null or ${t.minAge} <= ${t.maxAge})`),
  check("ovbs_classes_capacity_check", sql`${t.capacity} is null or ${t.capacity} > 0`),
]);

/**
 * A child in a programme: one of our students (student_id; the card shows their live details)
 * or a child from outside (the external fields). Public registrations start as pending.
 */
export const ovbsParticipants = mysqlTable("ovbs_participants", {
  id: id(),
  programId: ref("program_id").notNull().references(() => ovbsPrograms.id, { onDelete: "cascade" }),
  ovbsClassId: ref("ovbs_class_id").references(() => ovbsClasses.id, { onDelete: "set null" }),
  studentId: ref("student_id").references(() => students.id, { onDelete: "restrict" }),
  fullName: varchar("full_name", { length: 120 }),
  dob: date("dob", { mode: "string" }),
  gender: mysqlEnum("gender", ["male", "female"]),
  parentName: varchar("parent_name", { length: 120 }),
  parentPhone: varchar("parent_phone", { length: 20 }),
  schoolClass: varchar("school_class", { length: 40 }),
  address: text("address"),
  churchOrParish: varchar("church_or_parish", { length: 120 }),
  notes: text("notes"),
  feeAmount: decimal("fee_amount", { precision: 12, scale: 2 }),
  status: mysqlEnum("status", ["pending", "registered", "attended", "withdrawn"]).notNull().default("registered"),
  createdBy: ref("created_by").references(() => profiles.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [
  // a student joins a programme once; outside children have NULL student_id, which never clashes
  uniqueIndex("ovbs_participants_student_once").on(t.programId, t.studentId),
  index("ovbs_participants_class_idx").on(t.ovbsClassId),
  index("ovbs_participants_student_idx").on(t.studentId),
  check("ovbs_participants_who_check", sql`${t.studentId} is not null or (char_length(trim(${t.fullName})) > 0 and ${t.dob} is not null and ${t.gender} is not null and char_length(trim(${t.parentName})) > 0 and char_length(trim(${t.parentPhone})) > 0)`),
  check("ovbs_participants_fee_check", sql`${t.feeAmount} is null or ${t.feeAmount} >= 0`),
]);

/** OVBS staff: a Sunday school teacher (profile_id) or someone from outside, optionally with a login. */
export const ovbsStaff = mysqlTable("ovbs_staff", {
  id: id(),
  profileId: ref("profile_id").references(() => profiles.id, { onDelete: "set null" }),
  fullName: varchar("full_name", { length: 120 }).notNull(),
  phone: varchar("phone", { length: 20 }),
  email: varchar("email", { length: 254 }),
  isExternal: boolean("is_external").notNull().default(false),
  homeChurchOrParish: varchar("home_church_or_parish", { length: 120 }),
  role: mysqlEnum("role", ["class_teacher", "helper", "coordinator"]).notNull().default("class_teacher"),
  qualification: varchar("qualification", { length: 200 }),
  availabilityNotes: text("availability_notes"),
  specialNotes: text("special_notes"),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
}, (t) => [
  uniqueIndex("ovbs_staff_profile_key").on(t.profileId),
  check("ovbs_staff_name_check", sql`char_length(trim(${t.fullName})) > 0`),
]);

/** Extra questions for OVBS staff, set by the super admin (Settings). */
export const ovbsStaffFields = mysqlTable("ovbs_staff_fields", {
  id: id(),
  label: varchar("label", { length: 80 }).notNull(),
  fieldType: mysqlEnum("field_type", ["text", "number", "date", "yes_no"]).notNull(),
  required: boolean("required").notNull().default(false),
  sortOrder: smallint("sort_order").notNull().default(0),
  active: boolean("active").notNull().default(true),
}, (t) => [
  check("ovbs_staff_fields_label_check", sql`char_length(trim(${t.label})) > 0`),
]);

export const ovbsStaffFieldValues = mysqlTable("ovbs_staff_field_values", {
  staffId: ref("staff_id").notNull().references(() => ovbsStaff.id, { onDelete: "cascade" }),
  fieldId: ref("field_id").notNull().references(() => ovbsStaffFields.id, { onDelete: "cascade" }),
  value: varchar("value", { length: 500 }).notNull(),
}, (t) => [
  primaryKey({ columns: [t.staffId, t.fieldId] }),
]);

export const ovbsClassStaff = mysqlTable("ovbs_class_staff", {
  ovbsClassId: ref("ovbs_class_id").notNull().references(() => ovbsClasses.id, { onDelete: "cascade" }),
  staffId: ref("staff_id").notNull().references(() => ovbsStaff.id, { onDelete: "cascade" }),
}, (t) => [
  primaryKey({ columns: [t.ovbsClassId, t.staffId] }),
  index("ovbs_class_staff_staff_idx").on(t.staffId),
]);

export const ovbsAttendance = mysqlTable("ovbs_attendance", {
  id: id(),
  programId: ref("program_id").notNull().references(() => ovbsPrograms.id, { onDelete: "cascade" }),
  ovbsClassId: ref("ovbs_class_id").notNull().references(() => ovbsClasses.id, { onDelete: "cascade" }),
  participantId: ref("participant_id").notNull().references(() => ovbsParticipants.id, { onDelete: "cascade" }),
  sessionDate: date("session_date", { mode: "string" }).notNull(),
  status: mysqlEnum("status", ["present", "absent", "late"]).notNull(),
  remark: varchar("remark", { length: 200 }),
  markedBy: ref("marked_by").references(() => profiles.id, { onDelete: "set null" }),
  updatedAt: utc("updated_at").notNull().default(sql`(current_timestamp(3))`),
}, (t) => [
  uniqueIndex("ovbs_attendance_once").on(t.participantId, t.sessionDate),
  index("ovbs_attendance_class_date_idx").on(t.ovbsClassId, t.sessionDate),
]);
