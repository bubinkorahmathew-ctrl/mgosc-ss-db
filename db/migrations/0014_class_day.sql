CREATE TABLE `class_holidays` (
	`id` char(36) NOT NULL DEFAULT (uuid()),
	`date` date NOT NULL,
	`reason` varchar(200) NOT NULL,
	`created_by` char(36),
	`created_at` datetime(3) NOT NULL DEFAULT (current_timestamp(3)),
	CONSTRAINT `class_holidays_id` PRIMARY KEY(`id`),
	CONSTRAINT `class_holidays_date_key` UNIQUE(`date`),
	CONSTRAINT `class_holidays_reason_check` CHECK(char_length(trim(`class_holidays`.`reason`)) > 0)
);
--> statement-breakpoint
CREATE TABLE `special_class_days` (
	`id` char(36) NOT NULL DEFAULT (uuid()),
	`date` date NOT NULL,
	`reason` varchar(200) NOT NULL,
	`created_by` char(36),
	`created_at` datetime(3) NOT NULL DEFAULT (current_timestamp(3)),
	CONSTRAINT `special_class_days_id` PRIMARY KEY(`id`),
	CONSTRAINT `special_class_days_date_key` UNIQUE(`date`),
	CONSTRAINT `special_class_days_reason_check` CHECK(char_length(trim(`special_class_days`.`reason`)) > 0)
);
--> statement-breakpoint
ALTER TABLE `school_settings` ADD `class_weekday` tinyint DEFAULT 5 NOT NULL;--> statement-breakpoint
ALTER TABLE `class_holidays` ADD CONSTRAINT `class_holidays_created_by_profiles_id_fk` FOREIGN KEY (`created_by`) REFERENCES `profiles`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `special_class_days` ADD CONSTRAINT `special_class_days_created_by_profiles_id_fk` FOREIGN KEY (`created_by`) REFERENCES `profiles`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_settings` ADD CONSTRAINT `school_settings_class_weekday_check` CHECK (`school_settings`.`class_weekday` between 1 and 7);