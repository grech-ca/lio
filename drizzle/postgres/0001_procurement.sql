CREATE TYPE "public"."membership_role" AS ENUM('employee', 'procurement_manager');--> statement-breakpoint
CREATE TYPE "public"."request_status" AS ENUM('open', 'in_progress', 'closed', 'rejected');--> statement-breakpoint
CREATE TABLE "commodity_categories" (
	"id" integer PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "commodity_categories_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "commodity_groups" (
	"id" integer PRIMARY KEY NOT NULL,
	"category_id" integer NOT NULL,
	"name" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "departments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "departments_organization_id_name_unique" UNIQUE("organization_id","name"),
	CONSTRAINT "departments_organization_id_id_unique" UNIQUE("organization_id","id")
);
--> statement-breakpoint
CREATE TABLE "memberships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"department_id" uuid NOT NULL,
	"role" "membership_role" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "memberships_user_id_organization_id_unique" UNIQUE("user_id","organization_id"),
	CONSTRAINT "memberships_organization_id_id_unique" UNIQUE("organization_id","id")
);
--> statement-breakpoint
CREATE TABLE "organizations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "request_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"previous_status" "request_status",
	"new_status" "request_status" NOT NULL,
	"comment" text,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "rejection_reason" CHECK ("request_history"."new_status" <> 'rejected' or coalesce("request_history"."comment", '') ~ '[^[:space:]]')
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"full_name" text NOT NULL,
	"username" text NOT NULL,
	"password_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_username_unique" UNIQUE("username")
);
--> statement-breakpoint
-- Preserve title-only records without assigning invented owners or prices.
LOCK TABLE requests IN ACCESS EXCLUSIVE MODE;
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT FROM requests) THEN
    CREATE SCHEMA IF NOT EXISTS legacy;
    ALTER TABLE requests SET SCHEMA legacy;
  ELSE
    DROP TABLE requests;
  END IF;
END $$;
--> statement-breakpoint
CREATE TABLE requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title varchar(100) NOT NULL
);
--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "organization_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "requester_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "department_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "commodity_group_id" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "vendor_name" text NOT NULL;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "vendor_vat_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "order_lines" jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "discount" jsonb;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "currency" varchar(3) DEFAULT 'EUR' NOT NULL;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "tax_rate" numeric(5, 2) NOT NULL;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "prices_include_tax" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "quoted_total" numeric(15, 2);--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "total_cost" numeric(15, 2) NOT NULL;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "notes" text;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "status" "request_status" DEFAULT 'open' NOT NULL;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "created_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "commodity_groups" ADD CONSTRAINT "commodity_groups_category_id_commodity_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."commodity_categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "departments" ADD CONSTRAINT "departments_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "membership_department_fk" FOREIGN KEY ("organization_id","department_id") REFERENCES "public"."departments"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "request_history" ADD CONSTRAINT "request_history_request_id_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "request_history" ADD CONSTRAINT "request_history_actor_id_memberships_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."memberships"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "request_events" ON "request_history" USING btree ("request_id","created_at");--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "requests_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "requests_commodity_group_id_commodity_groups_id_fk" FOREIGN KEY ("commodity_group_id") REFERENCES "public"."commodity_groups"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "request_member_fk" FOREIGN KEY ("organization_id","requester_id") REFERENCES "public"."memberships"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "request_department_fk" FOREIGN KEY ("organization_id","department_id") REFERENCES "public"."departments"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "request_queue" ON "requests" USING btree ("organization_id","status","updated_at");--> statement-breakpoint
CREATE INDEX "request_owner" ON "requests" USING btree ("requester_id","created_at");--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "request_fields" CHECK (btrim("requests"."title") <> '' and btrim("requests"."vendor_name") <> '' and btrim("requests"."vendor_vat_id") <> '');--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "request_lines" CHECK (jsonb_typeof("requests"."order_lines") = 'array' and jsonb_array_length("requests"."order_lines") > 0);--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "request_prices" CHECK ("requests"."tax_rate" between 0 and 100 and "requests"."total_cost" >= 0 and "requests"."quoted_total" >= 0);
--> statement-breakpoint
-- A submission creates the initial event. Later writes append an event only.
CREATE FUNCTION open_request() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status <> 'open' THEN
    RAISE EXCEPTION 'Requests must start open';
  END IF;
  INSERT INTO request_history(request_id, actor_id, new_status)
    VALUES (NEW.id, NEW.requester_id, 'open');
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER open_request AFTER INSERT ON requests
  FOR EACH ROW EXECUTE FUNCTION open_request();
--> statement-breakpoint
CREATE FUNCTION apply_request_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.previous_status IS NULL THEN
    IF pg_trigger_depth() = 1 OR NEW.new_status <> 'open' THEN
      RAISE EXCEPTION 'Only submission creates an initial event';
    END IF;
    RETURN NEW;
  END IF;

  IF NOT (
    (NEW.previous_status = 'open' AND NEW.new_status IN ('in_progress', 'rejected')) OR
    (NEW.previous_status = 'in_progress' AND NEW.new_status IN ('open', 'closed', 'rejected'))
  ) THEN
    RAISE EXCEPTION 'Invalid status transition';
  END IF;

  UPDATE requests r SET status = NEW.new_status, updated_at = NEW.created_at
    FROM memberships m
    WHERE r.id = NEW.request_id AND r.status = NEW.previous_status
      AND m.id = NEW.actor_id AND m.organization_id = r.organization_id
      AND m.role = 'procurement_manager' AND m.id <> r.requester_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Stale or unauthorized request event';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER apply_request_event AFTER INSERT ON request_history
  FOR EACH ROW EXECUTE FUNCTION apply_request_event();
--> statement-breakpoint
CREATE FUNCTION prevent_request_edit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Submitted requests and their events are immutable';
END $$;
--> statement-breakpoint
CREATE TRIGGER immutable_history BEFORE UPDATE OR DELETE ON request_history
  FOR EACH ROW EXECUTE FUNCTION prevent_request_edit();
--> statement-breakpoint
CREATE TRIGGER immutable_submission BEFORE UPDATE OR DELETE ON requests
  FOR EACH ROW WHEN (pg_trigger_depth() = 0) EXECUTE FUNCTION prevent_request_edit();
