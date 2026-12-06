CREATE TABLE `community_metrics_daily` (
	`date` text NOT NULL,
	`metric` text NOT NULL,
	`count` integer DEFAULT 0 NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	PRIMARY KEY(`date`, `metric`)
);
--> statement-breakpoint
CREATE INDEX `community_metrics_daily_date_idx` ON `community_metrics_daily` (`date`);
--> statement-breakpoint
CREATE TRIGGER `community_metrics_post_insert`
AFTER INSERT ON `community_post`
BEGIN
	INSERT INTO `community_metrics_daily` (`date`, `metric`, `count`, `updated_at`)
	VALUES (date(NEW.`created_at`), 'posts', 1, CURRENT_TIMESTAMP)
	ON CONFLICT (`date`, `metric`) DO UPDATE SET
		`count` = `count` + 1,
		`updated_at` = CURRENT_TIMESTAMP;
END;
--> statement-breakpoint
CREATE TRIGGER `community_metrics_comment_insert`
AFTER INSERT ON `community_reply`
BEGIN
	INSERT INTO `community_metrics_daily` (`date`, `metric`, `count`, `updated_at`)
	VALUES (date(NEW.`created_at`), 'comments', 1, CURRENT_TIMESTAMP)
	ON CONFLICT (`date`, `metric`) DO UPDATE SET
		`count` = `count` + 1,
		`updated_at` = CURRENT_TIMESTAMP;
END;
--> statement-breakpoint
CREATE TRIGGER `community_metrics_post_like_insert`
AFTER INSERT ON `community_like`
BEGIN
	INSERT INTO `community_metrics_daily` (`date`, `metric`, `count`, `updated_at`)
	VALUES (date(NEW.`created_at`), 'likes', 1, CURRENT_TIMESTAMP)
	ON CONFLICT (`date`, `metric`) DO UPDATE SET
		`count` = `count` + 1,
		`updated_at` = CURRENT_TIMESTAMP;
END;
--> statement-breakpoint
CREATE TRIGGER `community_metrics_reply_like_insert`
AFTER INSERT ON `community_reply_like`
BEGIN
	INSERT INTO `community_metrics_daily` (`date`, `metric`, `count`, `updated_at`)
	VALUES (date(NEW.`created_at`), 'likes', 1, CURRENT_TIMESTAMP)
	ON CONFLICT (`date`, `metric`) DO UPDATE SET
		`count` = `count` + 1,
		`updated_at` = CURRENT_TIMESTAMP;
END;