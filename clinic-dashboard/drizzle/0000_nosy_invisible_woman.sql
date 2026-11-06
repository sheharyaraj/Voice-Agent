CREATE TABLE `bookings` (
	`id` text PRIMARY KEY NOT NULL,
	`request_id` text NOT NULL,
	`patient` text NOT NULL,
	`phone` text NOT NULL,
	`email` text,
	`visit_type` text NOT NULL,
	`start` text NOT NULL,
	`end` text NOT NULL,
	`status` text DEFAULT 'confirmed' NOT NULL,
	`conversation_id` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bookings_request_id_unique` ON `bookings` (`request_id`);--> statement-breakpoint
CREATE TABLE `call_records` (
	`id` text PRIMARY KEY NOT NULL,
	`payload` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `callbacks` (
	`id` text PRIMARY KEY NOT NULL,
	`request_id` text NOT NULL,
	`patient` text NOT NULL,
	`phone` text NOT NULL,
	`question` text NOT NULL,
	`preferred_time` text NOT NULL,
	`status` text DEFAULT 'New' NOT NULL,
	`owner` text DEFAULT 'Unassigned' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`conversation_id` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `callbacks_request_id_unique` ON `callbacks` (`request_id`);--> statement-breakpoint
CREATE TABLE `jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`record_id` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`next_attempt` text NOT NULL,
	`last_error` text,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `app_secrets` (
	`key` text PRIMARY KEY NOT NULL,
	`ciphertext` text NOT NULL,
	`iv` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sheet_rows` (
	`row` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`record_id` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sheet_rows_record_id_unique` ON `sheet_rows` (`record_id`);--> statement-breakpoint
CREATE TABLE `slots` (
	`id` text PRIMARY KEY NOT NULL,
	`booking_id` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `tool_events` (
	`id` text PRIMARY KEY NOT NULL,
	`action` text NOT NULL,
	`conversation_id` text,
	`success` integer NOT NULL,
	`duration_ms` integer NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `verification` (
	`id` text PRIMARY KEY NOT NULL,
	`booking_id` text NOT NULL,
	`expires_at` text NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`verified` integer DEFAULT 0 NOT NULL
);
