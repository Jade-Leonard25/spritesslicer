import { sql } from "drizzle-orm";
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { session as authSession } from "./auth-schema";

export * from "./auth-schema";

export const socialAuthHandoffs = sqliteTable("social_auth_handoff", {
  tokenHash: text("token_hash").primaryKey(),
  sessionId: text("session_id")
    .notNull()
    .references(() => authSession.id, { onDelete: "cascade" }),
  expiresAt: integer("expires_at").notNull(),
  createdAt: integer("created_at").notNull().default(sql`(unixepoch() * 1000)`),
});

export const communityMetricsDaily = sqliteTable(
  "community_metrics_daily",
  {
    date: text("date").notNull(),
    metric: text("metric", { enum: ["posts", "comments", "likes"] }).notNull(),
    count: integer("count").notNull().default(0),
    updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    primaryKey({ columns: [table.date, table.metric] }),
    index("community_metrics_daily_date_idx").on(table.date),
  ],
);

export const communityPosts = sqliteTable(
  "community_post",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    username: text("username").notNull(),
    email: text("email").notNull(),
    problemType: text("problem_type").notNull(),
    complaint: text("complaint").notNull(),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [index("community_post_created_at_idx").on(table.createdAt)],
);

export const communityReplies = sqliteTable(
  "community_reply",
  {
    id: text("id").primaryKey(),
    postId: text("post_id")
      .notNull()
      .references(() => communityPosts.id, { onDelete: "cascade" }),
    parentReplyId: text("parent_reply_id"),
    userId: text("user_id").notNull(),
    username: text("username").notNull(),
    message: text("message").notNull(),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    index("community_reply_post_created_at_idx").on(table.postId, table.createdAt),
    index("community_reply_parent_idx").on(table.parentReplyId),
  ],
);

export const communityLikes = sqliteTable(
  "community_like",
  {
    id: text("id").primaryKey(),
    postId: text("post_id")
      .notNull()
      .references(() => communityPosts.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    uniqueIndex("community_like_post_user_unique").on(table.postId, table.userId),
  ],
);

export const communityReplyLikes = sqliteTable(
  "community_reply_like",
  {
    id: text("id").primaryKey(),
    replyId: text("reply_id")
      .notNull()
      .references(() => communityReplies.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    uniqueIndex("community_reply_like_reply_user_unique").on(table.replyId, table.userId),
  ],
);

export const communityPostReports = sqliteTable(
  "community_post_report",
  {
    id: text("id").primaryKey(),
    postId: text("post_id")
      .notNull()
      .references(() => communityPosts.id, { onDelete: "cascade" }),
    reporterUserId: text("reporter_user_id").notNull(),
    reason: text("reason").notNull(),
    details: text("details").notNull().default(""),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    uniqueIndex("community_post_report_post_user_unique").on(table.postId, table.reporterUserId),
    index("community_post_report_post_created_idx").on(table.postId, table.createdAt),
  ],
);

export const communityPostDismissals = sqliteTable(
  "community_post_dismissal",
  {
    id: text("id").primaryKey(),
    postId: text("post_id")
      .notNull()
      .references(() => communityPosts.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    uniqueIndex("community_post_dismissal_post_user_unique").on(table.postId, table.userId),
  ],
);

export const communityNotifications = sqliteTable(
  "community_notification",
  {
    id: text("id").primaryKey(),
    recipientUserId: text("recipient_user_id").notNull(),
    actorUserId: text("actor_user_id").notNull(),
    actorName: text("actor_name").notNull(),
    postId: text("post_id")
      .notNull()
      .references(() => communityPosts.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
    readAt: text("read_at"),
  },
  (table) => [
    index("community_notification_recipient_created_idx").on(
      table.recipientUserId,
      table.createdAt,
    ),
  ],
);
