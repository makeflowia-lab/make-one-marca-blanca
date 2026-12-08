-- Búsqueda por nombre en cientos de miles de negocios: trigramas sobre el nombre normalizado.
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "open_places_name_trgm_idx" ON "make_one"."open_places" USING gin ("name_norm" gin_trgm_ops);
