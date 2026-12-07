CREATE TABLE `community_post_report` (
	`id` text PRIMARY KEY NOT NULL,
	`post_id` text NOT NULL,
	`reporter_user_id` text NOT NULL,
	`reason` text NOT NULL,
	`details` text DEFAULT '' NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`post_id`) REFERENCES `community_post`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `community_post_report_post_user_unique` ON `community_post_report` (`post_id`,`reporter_user_id`);--> statement-breakpoint
CREATE INDEX `community_post_report_post_created_idx` ON `community_post_report` (`post_id`,`created_at`);