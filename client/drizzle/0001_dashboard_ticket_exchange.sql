CREATE TABLE "dashboard_ticket" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"state" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"user_id" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "dashboard_ticket" ADD CONSTRAINT "dashboard_ticket_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "dashboard_ticket_expiresAt_idx" ON "dashboard_ticket" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "dashboard_ticket_userId_idx" ON "dashboard_ticket" USING btree ("user_id");