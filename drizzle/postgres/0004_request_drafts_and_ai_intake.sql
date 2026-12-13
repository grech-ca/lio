CREATE TYPE "public"."ai_request_status" AS ENUM('queued', 'processing', 'ready', 'failed', 'unavailable');--> statement-breakpoint
-- Replace the enum so draft can be used in the same migration transaction.
LOCK TABLE requests, request_history IN ACCESS EXCLUSIVE MODE;
--> statement-breakpoint
ALTER TYPE request_status RENAME TO old_request_status;
--> statement-breakpoint
CREATE TYPE request_status AS ENUM ('draft', 'open', 'in_progress', 'closed', 'rejected');
--> statement-breakpoint
ALTER TABLE requests ALTER COLUMN status DROP DEFAULT;
--> statement-breakpoint
ALTER TABLE requests ALTER COLUMN status TYPE request_status USING status::text::request_status;
--> statement-breakpoint
ALTER TABLE request_history
  ALTER COLUMN previous_status TYPE request_status USING previous_status::text::request_status,
  ALTER COLUMN new_status TYPE request_status USING new_status::text::request_status;
--> statement-breakpoint
DROP TYPE old_request_status;
--> statement-breakpoint
CREATE TABLE "ai_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_id" uuid NOT NULL,
	"filename" text NOT NULL,
	"status" "ai_request_status" NOT NULL,
	"masked_text" text,
	"result" jsonb,
	"attempts" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "requests" DROP CONSTRAINT "request_fields";--> statement-breakpoint
ALTER TABLE "requests" DROP CONSTRAINT "request_lines";--> statement-breakpoint
ALTER TABLE "requests" ALTER COLUMN "commodity_group_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "requests" ALTER COLUMN "total_cost" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "requests" ALTER COLUMN "status" SET DEFAULT 'draft';--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "draft_data" jsonb;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "revision" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "ai_requests" ADD CONSTRAINT "ai_requests_request_id_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_request_parent" ON "ai_requests" USING btree ("request_id","created_at");--> statement-breakpoint
CREATE INDEX "ai_request_queue" ON "ai_requests" USING btree ("status","updated_at");--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "request_fields" CHECK ("requests"."status" = 'draft' or ("requests"."draft_data" is null and "requests"."commodity_group_id" is not null and "requests"."total_cost" is not null and btrim("requests"."title") <> '' and btrim("requests"."vendor_name") <> '' and btrim("requests"."vendor_vat_id") <> ''));--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "request_lines" CHECK (jsonb_typeof("requests"."order_lines") = 'array' and ("requests"."status" = 'draft' or jsonb_array_length("requests"."order_lines") > 0));
DROP TRIGGER immutable_submission ON requests;
--> statement-breakpoint
CREATE TRIGGER immutable_submission BEFORE UPDATE OR DELETE ON requests
  FOR EACH ROW WHEN (pg_trigger_depth() = 0 AND OLD.status <> 'draft') EXECUTE FUNCTION prevent_request_edit();
--> statement-breakpoint
CREATE FUNCTION protect_draft() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.id <> OLD.id OR NEW.organization_id <> OLD.organization_id OR NEW.requester_id <> OLD.requester_id
     OR NEW.created_at <> OLD.created_at OR NEW.status <> 'draft' THEN
    RAISE EXCEPTION 'Draft owner and status cannot be edited directly';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER protect_draft BEFORE UPDATE ON requests
  FOR EACH ROW WHEN (pg_trigger_depth() = 0 AND OLD.status = 'draft') EXECUTE FUNCTION protect_draft();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION open_request() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status <> 'draft' THEN
    RAISE EXCEPTION 'Requests must start as drafts';
  END IF;
  INSERT INTO request_history(request_id, actor_id, new_status, created_at)
    VALUES (NEW.id, NEW.requester_id, 'draft', NEW.created_at);
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION apply_request_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.previous_status IS NULL THEN
    IF pg_trigger_depth() = 1 OR NEW.new_status <> 'draft' THEN
      RAISE EXCEPTION 'Only creation can start a draft';
    END IF;
    RETURN NEW;
  END IF;

  UPDATE requests r SET status = NEW.new_status, updated_at = NEW.created_at
    FROM memberships m
    WHERE r.id = NEW.request_id AND r.status = NEW.previous_status
      AND m.id = NEW.actor_id AND m.organization_id = r.organization_id
      AND (
        (r.status = 'draft' AND NEW.new_status = 'open' AND m.id = r.requester_id) OR
        (m.role = 'procurement_manager' AND m.id <> r.requester_id AND (
          (r.status = 'open' AND NEW.new_status IN ('in_progress','rejected')) OR
          (r.status = 'in_progress' AND NEW.new_status IN ('open','closed','rejected'))
        ))
      );
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Stale or unauthorized request event';
  END IF;
  RETURN NEW;
END $$;
