CREATE TABLE `work_records` (
	`owner` text NOT NULL,
	`id` text NOT NULL,
	`body` text NOT NULL,
	`project` text NOT NULL,
	`person` text NOT NULL,
	`action` text NOT NULL,
	`waiting` integer NOT NULL,
	`due` text NOT NULL,
	`done` integer NOT NULL,
	`created` integer NOT NULL,
	`revision` integer NOT NULL,
	PRIMARY KEY(`owner`, `id`)
);
--> statement-breakpoint
CREATE INDEX `work_records_owner_created` ON `work_records` (`owner`,`created`);