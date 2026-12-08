"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { exigirSesion } from "@/features/cuenta/sesion";

export async function eliminarSeo(formData: FormData): Promise<void> {
  const sesion = await exigirSesion();
  const id = String(formData.get("seoId") ?? "");
  if (!z.uuid().safeParse(id).success) return;
  await db.delete(schema.seoAudits).where(and(eq(schema.seoAudits.id, id), eq(schema.seoAudits.organizationId, sesion.organizacionId)));
  revalidatePath("/seo");
  redirect("/seo");
}
