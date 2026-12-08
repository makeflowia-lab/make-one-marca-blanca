ALTER TABLE "make_one"."evidence_assets" ALTER COLUMN "blob_url" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "make_one"."diagnoses" ADD COLUMN "analysis" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "make_one"."diagnoses" ADD COLUMN "demo_url" text;--> statement-breakpoint
ALTER TABLE "make_one"."diagnosis_competitors" ADD COLUMN "facebook" text;--> statement-breakpoint
ALTER TABLE "make_one"."diagnosis_competitors" ADD COLUMN "lat" double precision;--> statement-breakpoint
ALTER TABLE "make_one"."diagnosis_competitors" ADD COLUMN "lng" double precision;--> statement-breakpoint
ALTER TABLE "make_one"."evidence_assets" ADD COLUMN "content_type" text;--> statement-breakpoint
ALTER TABLE "make_one"."evidence_assets" ADD COLUMN "data" "bytea";--> statement-breakpoint
ALTER TABLE "make_one"."findings" ADD COLUMN "tipo" text DEFAULT 'oportunidad' NOT NULL;--> statement-breakpoint
ALTER TABLE "make_one"."findings" ADD COLUMN "partes" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "make_one"."organizations" ADD COLUMN "settings" jsonb DEFAULT '{}'::jsonb NOT NULL;