CREATE TABLE `booking_operations` (
	`booking_id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`target_start` text,
	`target_end` text,
	`lease_until` text,
	`lease_token` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `integration_checks` (
	`id` text PRIMARY KEY NOT NULL,
	`status` text NOT NULL,
	`detail` text NOT NULL,
	`checked_at` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `bookings` ADD `calendar_event_id` text;--> statement-breakpoint
ALTER TABLE `bookings` ADD `sync_status` text DEFAULT 'local' NOT NULL;--> statement-breakpoint
ALTER TABLE `bookings` ADD `sync_error` text;