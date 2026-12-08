CREATE TABLE "make_one"."zones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"source" text NOT NULL,
	"release" text NOT NULL,
	"min_lat" double precision NOT NULL,
	"min_lng" double precision NOT NULL,
	"max_lat" double precision NOT NULL,
	"max_lng" double precision NOT NULL,
	"places" integer DEFAULT 0 NOT NULL,
	"loaded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "make_one"."businesses" ADD COLUMN "giro_label" text;--> statement-breakpoint
ALTER TABLE "make_one"."open_places" ADD COLUMN "name_norm" text;--> statement-breakpoint
ALTER TABLE "make_one"."open_places" ADD COLUMN "activity" text;--> statement-breakpoint
ALTER TABLE "make_one"."open_places" ADD COLUMN "familia" text;--> statement-breakpoint
ALTER TABLE "make_one"."open_places" ADD COLUMN "country" text;--> statement-breakpoint
CREATE INDEX "open_places_familia_idx" ON "make_one"."open_places" USING btree ("familia");