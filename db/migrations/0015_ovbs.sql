CREATE TABLE `ovbs_attendance` (
	`id` char(36) NOT NULL DEFAULT (uuid()),
	`program_id` char(36) NOT NULL,
	`ovbs_class_id` char(36) NOT NULL,
	`participant_id` char(36) NOT NULL,
	`session_date` date NOT NULL,
	`status` enum('present','absent','late') NOT NULL,
	`remark` varchar(200),
	`marked_by` char(36),
	`updated_at` datetime(3) NOT NULL DEFAULT (current_timestamp(3)),
	CONSTRAINT `ovbs_attendance_id` PRIMARY KEY(`id`),
	CONSTRAINT `ovbs_attendance_once` UNIQUE(`participant_id`,`session_date`)
);
--> statement-breakpoint
CREATE TABLE `ovbs_class_staff` (
	`ovbs_class_id` char(36) NOT NULL,
	`staff_id` char(36) NOT NULL,
	CONSTRAINT `ovbs_class_staff_ovbs_class_id_staff_id_pk` PRIMARY KEY(`ovbs_class_id`,`staff_id`)
);
--> statement-breakpoint
CREATE TABLE `ovbs_classes` (
	`id` char(36) NOT NULL DEFAULT (uuid()),
	`program_id` char(36) NOT NULL,
	`name` varchar(80) NOT NULL,
	`min_age` smallint,
	`max_age` smallint,
	`capacity` smallint,
	`created_at` datetime(3) NOT NULL DEFAULT (current_timestamp(3)),
	CONSTRAINT `ovbs_classes_id` PRIMARY KEY(`id`),
	CONSTRAINT `ovbs_classes_name_key` UNIQUE(`program_id`,`name`),
	CONSTRAINT `ovbs_classes_name_check` CHECK(char_length(trim(`ovbs_classes`.`name`)) > 0),
	CONSTRAINT `ovbs_classes_age_check` CHECK((`ovbs_classes`.`min_age` is null or `ovbs_classes`.`min_age` between 0 and 30) and (`ovbs_classes`.`max_age` is null or `ovbs_classes`.`max_age` between 0 and 30) and (`ovbs_classes`.`min_age` is null or `ovbs_classes`.`max_age` is null or `ovbs_classes`.`min_age` <= `ovbs_classes`.`max_age`)),
	CONSTRAINT `ovbs_classes_capacity_check` CHECK(`ovbs_classes`.`capacity` is null or `ovbs_classes`.`capacity` > 0)
);
--> statement-breakpoint
CREATE TABLE `ovbs_participants` (
	`id` char(36) NOT NULL DEFAULT (uuid()),
	`program_id` char(36) NOT NULL,
	`ovbs_class_id` char(36),
	`student_id` char(36),
	`full_name` varchar(120),
	`dob` date,
	`gender` enum('male','female'),
	`parent_name` varchar(120),
	`parent_phone` varchar(20),
	`school_class` varchar(40),
	`address` text,
	`church_or_parish` varchar(120),
	`notes` text,
	`fee_amount` decimal(12,2),
	`status` enum('pending','registered','attended','withdrawn') NOT NULL DEFAULT 'registered',
	`created_by` char(36),
	`created_at` datetime(3) NOT NULL DEFAULT (current_timestamp(3)),
	CONSTRAINT `ovbs_participants_id` PRIMARY KEY(`id`),
	CONSTRAINT `ovbs_participants_student_once` UNIQUE(`program_id`,`student_id`),
	CONSTRAINT `ovbs_participants_who_check` CHECK(`ovbs_participants`.`student_id` is not null or (char_length(trim(`ovbs_participants`.`full_name`)) > 0 and `ovbs_participants`.`dob` is not null and `ovbs_participants`.`gender` is not null and char_length(trim(`ovbs_participants`.`parent_name`)) > 0 and char_length(trim(`ovbs_participants`.`parent_phone`)) > 0)),
	CONSTRAINT `ovbs_participants_fee_check` CHECK(`ovbs_participants`.`fee_amount` is null or `ovbs_participants`.`fee_amount` >= 0)
);
--> statement-breakpoint
CREATE TABLE `ovbs_program_days` (
	`program_id` char(36) NOT NULL,
	`date` date NOT NULL,
	CONSTRAINT `ovbs_program_days_program_id_date_pk` PRIMARY KEY(`program_id`,`date`)
);
--> statement-breakpoint
CREATE TABLE `ovbs_programs` (
	`id` char(36) NOT NULL DEFAULT (uuid()),
	`name` varchar(120) NOT NULL,
	`year` smallint NOT NULL,
	`start_date` date NOT NULL,
	`end_date` date NOT NULL,
	`venue` varchar(200),
	`status` enum('planned','ongoing','completed') NOT NULL DEFAULT 'planned',
	`event_id` char(36),
	`created_by` char(36),
	`created_at` datetime(3) NOT NULL DEFAULT (current_timestamp(3)),
	CONSTRAINT `ovbs_programs_id` PRIMARY KEY(`id`),
	CONSTRAINT `ovbs_programs_name_check` CHECK(char_length(trim(`ovbs_programs`.`name`)) > 0),
	CONSTRAINT `ovbs_programs_dates_check` CHECK(`ovbs_programs`.`end_date` >= `ovbs_programs`.`start_date`)
);
--> statement-breakpoint
CREATE TABLE `ovbs_staff` (
	`id` char(36) NOT NULL DEFAULT (uuid()),
	`profile_id` char(36),
	`full_name` varchar(120) NOT NULL,
	`phone` varchar(20),
	`email` varchar(254),
	`is_external` boolean NOT NULL DEFAULT false,
	`home_church_or_parish` varchar(120),
	`role` enum('class_teacher','helper','coordinator') NOT NULL DEFAULT 'class_teacher',
	`qualification` varchar(200),
	`availability_notes` text,
	`special_notes` text,
	`active` boolean NOT NULL DEFAULT true,
	`created_at` datetime(3) NOT NULL DEFAULT (current_timestamp(3)),
	CONSTRAINT `ovbs_staff_id` PRIMARY KEY(`id`),
	CONSTRAINT `ovbs_staff_profile_key` UNIQUE(`profile_id`),
	CONSTRAINT `ovbs_staff_name_check` CHECK(char_length(trim(`ovbs_staff`.`full_name`)) > 0)
);
--> statement-breakpoint
CREATE TABLE `ovbs_staff_field_values` (
	`staff_id` char(36) NOT NULL,
	`field_id` char(36) NOT NULL,
	`value` varchar(500) NOT NULL,
	CONSTRAINT `ovbs_staff_field_values_staff_id_field_id_pk` PRIMARY KEY(`staff_id`,`field_id`)
);
--> statement-breakpoint
CREATE TABLE `ovbs_staff_fields` (
	`id` char(36) NOT NULL DEFAULT (uuid()),
	`label` varchar(80) NOT NULL,
	`field_type` enum('text','number','date','yes_no') NOT NULL,
	`required` boolean NOT NULL DEFAULT false,
	`sort_order` smallint NOT NULL DEFAULT 0,
	`active` boolean NOT NULL DEFAULT true,
	CONSTRAINT `ovbs_staff_fields_id` PRIMARY KEY(`id`),
	CONSTRAINT `ovbs_staff_fields_label_check` CHECK(char_length(trim(`ovbs_staff_fields`.`label`)) > 0)
);
--> statement-breakpoint
ALTER TABLE `ovbs_attendance` ADD CONSTRAINT `ovbs_attendance_program_id_ovbs_programs_id_fk` FOREIGN KEY (`program_id`) REFERENCES `ovbs_programs`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ovbs_attendance` ADD CONSTRAINT `ovbs_attendance_ovbs_class_id_ovbs_classes_id_fk` FOREIGN KEY (`ovbs_class_id`) REFERENCES `ovbs_classes`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ovbs_attendance` ADD CONSTRAINT `ovbs_attendance_participant_id_ovbs_participants_id_fk` FOREIGN KEY (`participant_id`) REFERENCES `ovbs_participants`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ovbs_attendance` ADD CONSTRAINT `ovbs_attendance_marked_by_profiles_id_fk` FOREIGN KEY (`marked_by`) REFERENCES `profiles`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ovbs_class_staff` ADD CONSTRAINT `ovbs_class_staff_ovbs_class_id_ovbs_classes_id_fk` FOREIGN KEY (`ovbs_class_id`) REFERENCES `ovbs_classes`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ovbs_class_staff` ADD CONSTRAINT `ovbs_class_staff_staff_id_ovbs_staff_id_fk` FOREIGN KEY (`staff_id`) REFERENCES `ovbs_staff`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ovbs_classes` ADD CONSTRAINT `ovbs_classes_program_id_ovbs_programs_id_fk` FOREIGN KEY (`program_id`) REFERENCES `ovbs_programs`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ovbs_participants` ADD CONSTRAINT `ovbs_participants_program_id_ovbs_programs_id_fk` FOREIGN KEY (`program_id`) REFERENCES `ovbs_programs`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ovbs_participants` ADD CONSTRAINT `ovbs_participants_ovbs_class_id_ovbs_classes_id_fk` FOREIGN KEY (`ovbs_class_id`) REFERENCES `ovbs_classes`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ovbs_participants` ADD CONSTRAINT `ovbs_participants_student_id_students_id_fk` FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ovbs_participants` ADD CONSTRAINT `ovbs_participants_created_by_profiles_id_fk` FOREIGN KEY (`created_by`) REFERENCES `profiles`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ovbs_program_days` ADD CONSTRAINT `ovbs_program_days_program_id_ovbs_programs_id_fk` FOREIGN KEY (`program_id`) REFERENCES `ovbs_programs`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ovbs_programs` ADD CONSTRAINT `ovbs_programs_event_id_events_id_fk` FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ovbs_programs` ADD CONSTRAINT `ovbs_programs_created_by_profiles_id_fk` FOREIGN KEY (`created_by`) REFERENCES `profiles`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ovbs_staff` ADD CONSTRAINT `ovbs_staff_profile_id_profiles_id_fk` FOREIGN KEY (`profile_id`) REFERENCES `profiles`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ovbs_staff_field_values` ADD CONSTRAINT `ovbs_staff_field_values_staff_id_ovbs_staff_id_fk` FOREIGN KEY (`staff_id`) REFERENCES `ovbs_staff`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ovbs_staff_field_values` ADD CONSTRAINT `ovbs_staff_field_values_field_id_ovbs_staff_fields_id_fk` FOREIGN KEY (`field_id`) REFERENCES `ovbs_staff_fields`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `ovbs_attendance_class_date_idx` ON `ovbs_attendance` (`ovbs_class_id`,`session_date`);--> statement-breakpoint
CREATE INDEX `ovbs_class_staff_staff_idx` ON `ovbs_class_staff` (`staff_id`);--> statement-breakpoint
CREATE INDEX `ovbs_participants_class_idx` ON `ovbs_participants` (`ovbs_class_id`);--> statement-breakpoint
CREATE INDEX `ovbs_participants_student_idx` ON `ovbs_participants` (`student_id`);--> statement-breakpoint
CREATE INDEX `ovbs_programs_year_idx` ON `ovbs_programs` (`year`);--> statement-breakpoint
-- The limited participant card OVBS teachers see: name, age, gender, class, parent name and phone,
-- notes. For our students the details are read live from students; nothing else of theirs is exposed.
CREATE VIEW `v_ovbs_participant_card` AS
SELECT p.`id`, p.`program_id`, p.`ovbs_class_id`, c.`name` AS `class_name`,
  coalesce(s.`full_name`, p.`full_name`) AS `full_name`,
  timestampdiff(year, coalesce(s.`dob`, p.`dob`), date(convert_tz(utc_timestamp(), '+00:00', coalesce((SELECT `timezone` FROM `school_settings` WHERE `id` = 1), 'Asia/Riyadh')))) AS `age_years`,
  coalesce(s.`gender`, p.`gender`) AS `gender`,
  coalesce(p.`parent_name`, s.`father_name`) AS `parent_name`,
  coalesce(p.`parent_phone`, s.`guardian_phone`) AS `parent_phone`,
  p.`notes`, p.`status`, (p.`student_id` IS NOT NULL) AS `is_student`
FROM `ovbs_participants` p
LEFT JOIN `students` s ON s.`id` = p.`student_id`
LEFT JOIN `ovbs_classes` c ON c.`id` = p.`ovbs_class_id`;