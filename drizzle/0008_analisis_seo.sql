CREATE TABLE "make_one"."seo_audits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"diagnosis_id" uuid,
	"url" text NOT NULL,
	"keyword" text,
	"status" text DEFAULT 'en_curso' NOT NULL,
	"result" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"error" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "make_one"."seo_audits" ADD CONSTRAINT "seo_audits_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "make_one"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "make_one"."seo_audits" ADD CONSTRAINT "seo_audits_diagnosis_id_diagnoses_id_fk" FOREIGN KEY ("diagnosis_id") REFERENCES "make_one"."diagnoses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "make_one"."seo_audits" ADD CONSTRAINT "seo_audits_created_by_memberships_id_fk" FOREIGN KEY ("created_by") REFERENCES "make_one"."memberships"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "seo_audits_org_idx" ON "make_one"."seo_audits" USING btree ("organization_id");