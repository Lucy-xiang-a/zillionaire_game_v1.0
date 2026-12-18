CREATE TABLE `online_participants` (
	`id` text PRIMARY KEY NOT NULL,
	`match_id` text NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`won` integer NOT NULL,
	`exited` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `online_receipts` (
	`id` text PRIMARY KEY NOT NULL,
	`room_id` text NOT NULL,
	`user_id` text NOT NULL,
	`revision` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `online_results` (
	`id` text PRIMARY KEY NOT NULL,
	`data` text NOT NULL,
	`ended` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `online_rooms` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`revision` integer NOT NULL,
	`stamp` text NOT NULL,
	`data` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `online_rooms_code_unique` ON `online_rooms` (`code`);--> statement-breakpoint
CREATE TABLE `online_seats` (
	`user_id` text PRIMARY KEY NOT NULL,
	`room_id` text NOT NULL
);
