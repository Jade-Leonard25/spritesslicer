CREATE TABLE `community_like` (
	`id` text PRIMARY KEY NOT NULL,
	`post_id` text NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`post_id`) REFERENCES `community_post`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `community_like_post_user_unique` ON `community_like` (`post_id`,`user_id`);--> statement-breakpoint
CREATE TABLE `community_notification` (
	`id` text PRIMARY KEY NOT NULL,
	`recipient_user_id` text NOT NULL,
	`actor_user_id` text NOT NULL,
	`actor_name` text NOT NULL,
	`post_id` text NOT NULL,
	`type` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`read_at` text,
	FOREIGN KEY (`post_id`) REFERENCES `community_post`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `community_notification_recipient_created_idx` ON `community_notification` (`recipient_user_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `community_post` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`username` text NOT NULL,
	`email` text NOT NULL,
	`problem_type` text NOT NULL,
	`complaint` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE INDEX `community_post_created_at_idx` ON `community_post` (`created_at`);--> statement-breakpoint
CREATE TABLE `community_reply` (
	`id` text PRIMARY KEY NOT NULL,
	`post_id` text NOT NULL,
	`parent_reply_id` text,
	`user_id` text NOT NULL,
	`username` text NOT NULL,
	`message` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`post_id`) REFERENCES `community_post`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `community_reply_post_created_at_idx` ON `community_reply` (`post_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `community_reply_parent_idx` ON `community_reply` (`parent_reply_id`);--> statement-breakpoint
CREATE TABLE `community_reply_like` (
	`id` text PRIMARY KEY NOT NULL,
	`reply_id` text NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`reply_id`) REFERENCES `community_reply`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `community_reply_like_reply_user_unique` ON `community_reply_like` (`reply_id`,`user_id`);