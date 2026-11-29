CREATE TABLE `peers` (
	`id` text PRIMARY KEY NOT NULL,
	`room` text NOT NULL,
	`secret_hash` text NOT NULL,
	`offer` text NOT NULL,
	`answer` text,
	`error` text,
	`created` integer NOT NULL,
	FOREIGN KEY (`room`) REFERENCES `rooms`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `peers_room` ON `peers` (`room`);--> statement-breakpoint
CREATE TABLE `rooms` (
	`id` text PRIMARY KEY NOT NULL,
	`host_hash` text NOT NULL,
	`join_hash` text NOT NULL,
	`host_seen` integer NOT NULL,
	`expires` integer NOT NULL,
	`created` integer NOT NULL,
	`creator` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `rooms_expiry` ON `rooms` (`expires`);--> statement-breakpoint
CREATE INDEX `rooms_creator` ON `rooms` (`creator`,`created`);