CREATE SCHEMA IF NOT EXISTS "make_one";
--> statement-breakpoint
CREATE TYPE "make_one"."data_origin" AS ENUM('sitio', 'abiertos', 'operador', 'dueno');--> statement-breakpoint
CREATE TYPE "make_one"."diagnosis_status" AS ENUM('borrador', 'en_revision', 'publicado', 'cerrado');--> statement-breakpoint
CREATE TYPE "make_one"."finding_status" AS ENUM('detectado', 'aprobado', 'descartado');--> statement-breakpoint
CREATE TYPE "make_one"."member_role" AS ENUM('dueno', 'operador');--> statement-breakpoint
CREATE TABLE "make_one"."api_usage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"service" text NOT NULL,
	"sku" text NOT NULL,
	"day" date NOT NULL,
	"calls" integer DEFAULT 0 NOT NULL,
	"estimated_cost_usd" numeric(12, 4) DEFAULT '0' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "make_one"."businesses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" text NOT NULL,
	"vertical" text DEFAULT 'dental' NOT NULL,
	"city" text,
	"website" text,
	"open_data_source" text,
	"open_data_id" text,
	"lat" double precision,
	"lng" double precision,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "make_one"."conversations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"diagnosis_id" uuid NOT NULL,
	"author_id" uuid,
	"notes" text,
	"owner_answers" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"next_step" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "make_one"."diagnoses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"folio" integer GENERATED ALWAYS AS IDENTITY (sequence name "make_one"."diagnoses_folio_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"organization_id" uuid NOT NULL,
	"business_id" uuid NOT NULL,
	"status" "make_one"."diagnosis_status" DEFAULT 'borrador' NOT NULL,
	"customer_query" text NOT NULL,
	"radius_m" integer DEFAULT 3000 NOT NULL,
	"method_version" text DEFAULT 'v0' NOT NULL,
	"data_sources" text[] DEFAULT '{}' NOT NULL,
	"share_token" text,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "make_one"."diagnosis_competitors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"diagnosis_id" uuid NOT NULL,
	"origin" "make_one"."data_origin" NOT NULL,
	"open_data_source" text,
	"open_data_id" text,
	"name" text NOT NULL,
	"website" text,
	"distance_m" integer,
	"rank_at_approval" smallint,
	"excluded" boolean DEFAULT false NOT NULL,
	"exclusion_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "make_one"."evidence_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"diagnosis_id" uuid NOT NULL,
	"site_audit_id" uuid,
	"kind" text NOT NULL,
	"blob_url" text NOT NULL,
	"sha256" text NOT NULL,
	"width" integer,
	"height" integer,
	"captured_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "make_one"."finding_catalog" (
	"code" text PRIMARY KEY NOT NULL,
	"vertical" text DEFAULT 'dental' NOT NULL,
	"title" text NOT NULL,
	"rule" text NOT NULL,
	"origin" "make_one"."data_origin" NOT NULL,
	"template" text NOT NULL,
	"method_version" text DEFAULT 'v0' NOT NULL,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "make_one"."findings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"diagnosis_id" uuid NOT NULL,
	"code" text NOT NULL,
	"origin" "make_one"."data_origin" NOT NULL,
	"status" "make_one"."finding_status" DEFAULT 'detectado' NOT NULL,
	"priority" smallint,
	"approved_text" text,
	"evidence" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "make_one"."memberships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"clerk_user_id" text NOT NULL,
	"email" text,
	"name" text,
	"role" "make_one"."member_role" DEFAULT 'operador' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "make_one"."open_places" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source" text NOT NULL,
	"source_id" text NOT NULL,
	"release" text NOT NULL,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"municipality" text,
	"state" text,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL,
	"website" text,
	"facebook" text,
	"has_phone" boolean DEFAULT false NOT NULL,
	"has_email" boolean DEFAULT false NOT NULL,
	"employees_band" text,
	"registered_at" date,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "make_one"."organizations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "make_one"."provider_credentials" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"secret_ciphertext" text NOT NULL,
	"hints" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"last_test_at" timestamp with time zone,
	"last_test_ok" boolean,
	"last_test_message" text,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "make_one"."report_views" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"diagnosis_id" uuid NOT NULL,
	"viewed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"device" text,
	"opened_map" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "make_one"."scenes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"diagnosis_id" uuid NOT NULL,
	"name" text NOT NULL,
	"steps" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "make_one"."site_audits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"diagnosis_id" uuid NOT NULL,
	"competitor_id" uuid,
	"url" text NOT NULL,
	"status" text DEFAULT 'pendiente' NOT NULL,
	"facts" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"pagespeed" jsonb,
	"error" text,
	"fetched_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "make_one"."api_usage" ADD CONSTRAINT "api_usage_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "make_one"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "make_one"."businesses" ADD CONSTRAINT "businesses_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "make_one"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "make_one"."businesses" ADD CONSTRAINT "businesses_created_by_memberships_id_fk" FOREIGN KEY ("created_by") REFERENCES "make_one"."memberships"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "make_one"."conversations" ADD CONSTRAINT "conversations_diagnosis_id_diagnoses_id_fk" FOREIGN KEY ("diagnosis_id") REFERENCES "make_one"."diagnoses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "make_one"."conversations" ADD CONSTRAINT "conversations_author_id_memberships_id_fk" FOREIGN KEY ("author_id") REFERENCES "make_one"."memberships"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "make_one"."diagnoses" ADD CONSTRAINT "diagnoses_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "make_one"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "make_one"."diagnoses" ADD CONSTRAINT "diagnoses_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "make_one"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "make_one"."diagnoses" ADD CONSTRAINT "diagnoses_approved_by_memberships_id_fk" FOREIGN KEY ("approved_by") REFERENCES "make_one"."memberships"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "make_one"."diagnoses" ADD CONSTRAINT "diagnoses_created_by_memberships_id_fk" FOREIGN KEY ("created_by") REFERENCES "make_one"."memberships"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "make_one"."diagnosis_competitors" ADD CONSTRAINT "diagnosis_competitors_diagnosis_id_diagnoses_id_fk" FOREIGN KEY ("diagnosis_id") REFERENCES "make_one"."diagnoses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "make_one"."evidence_assets" ADD CONSTRAINT "evidence_assets_diagnosis_id_diagnoses_id_fk" FOREIGN KEY ("diagnosis_id") REFERENCES "make_one"."diagnoses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "make_one"."evidence_assets" ADD CONSTRAINT "evidence_assets_site_audit_id_site_audits_id_fk" FOREIGN KEY ("site_audit_id") REFERENCES "make_one"."site_audits"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "make_one"."findings" ADD CONSTRAINT "findings_diagnosis_id_diagnoses_id_fk" FOREIGN KEY ("diagnosis_id") REFERENCES "make_one"."diagnoses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "make_one"."findings" ADD CONSTRAINT "findings_code_finding_catalog_code_fk" FOREIGN KEY ("code") REFERENCES "make_one"."finding_catalog"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "make_one"."memberships" ADD CONSTRAINT "memberships_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "make_one"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "make_one"."provider_credentials" ADD CONSTRAINT "provider_credentials_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "make_one"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "make_one"."provider_credentials" ADD CONSTRAINT "provider_credentials_updated_by_memberships_id_fk" FOREIGN KEY ("updated_by") REFERENCES "make_one"."memberships"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "make_one"."report_views" ADD CONSTRAINT "report_views_diagnosis_id_diagnoses_id_fk" FOREIGN KEY ("diagnosis_id") REFERENCES "make_one"."diagnoses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "make_one"."scenes" ADD CONSTRAINT "scenes_diagnosis_id_diagnoses_id_fk" FOREIGN KEY ("diagnosis_id") REFERENCES "make_one"."diagnoses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "make_one"."site_audits" ADD CONSTRAINT "site_audits_diagnosis_id_diagnoses_id_fk" FOREIGN KEY ("diagnosis_id") REFERENCES "make_one"."diagnoses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "make_one"."site_audits" ADD CONSTRAINT "site_audits_competitor_id_diagnosis_competitors_id_fk" FOREIGN KEY ("competitor_id") REFERENCES "make_one"."diagnosis_competitors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "api_usage_org_service_sku_day_uq" ON "make_one"."api_usage" USING btree ("organization_id","service","sku","day");--> statement-breakpoint
CREATE INDEX "businesses_org_idx" ON "make_one"."businesses" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "diagnoses_org_idx" ON "make_one"."diagnoses" USING btree ("organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "diagnoses_share_token_uq" ON "make_one"."diagnoses" USING btree ("share_token");--> statement-breakpoint
CREATE INDEX "diagnosis_competitors_diagnosis_idx" ON "make_one"."diagnosis_competitors" USING btree ("diagnosis_id");--> statement-breakpoint
CREATE INDEX "findings_diagnosis_idx" ON "make_one"."findings" USING btree ("diagnosis_id");--> statement-breakpoint
CREATE UNIQUE INDEX "memberships_clerk_user_uq" ON "make_one"."memberships" USING btree ("clerk_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "open_places_source_uq" ON "make_one"."open_places" USING btree ("source","source_id");--> statement-breakpoint
CREATE INDEX "open_places_category_idx" ON "make_one"."open_places" USING btree ("category");--> statement-breakpoint
CREATE INDEX "open_places_lat_lng_idx" ON "make_one"."open_places" USING btree ("lat","lng");--> statement-breakpoint
CREATE UNIQUE INDEX "provider_credentials_org_provider_uq" ON "make_one"."provider_credentials" USING btree ("organization_id","provider");--> statement-breakpoint
CREATE INDEX "report_views_diagnosis_idx" ON "make_one"."report_views" USING btree ("diagnosis_id");--> statement-breakpoint
CREATE INDEX "site_audits_diagnosis_idx" ON "make_one"."site_audits" USING btree ("diagnosis_id");