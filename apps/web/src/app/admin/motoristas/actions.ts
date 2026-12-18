"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { checkbox, fieldErrors, withValues, optional, uniqueError, type FormState } from "@/lib/forms";

const DriverInput = z.object({
  name: z.string().trim().min(3, "Informe o nome completo.").max(120),
  registration: z.string().trim().min(1, "Informe a matrícula.").max(30),
  phone: z
    .string()
    .trim()
    .regex(/^[\d\s()+-]{8,20}$/, "Telefone inválido.")
    .nullable(),
  active: z.boolean(),
});

// id = null cria; id preenchido edita. Toda action revalida o admin (actions são endpoints públicos).
export async function saveDriver(id: string | null, _prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();

  const parsed = DriverInput.safeParse({
    name: form.get("name"),
    registration: form.get("registration"),
    phone: optional(form.get("phone")),
    active: id ? checkbox(form.get("active")) : true,
  });
  if (!parsed.success) return withValues(fieldErrors(parsed.error), form);

  try {
    const d = id
      ? await prisma.driver.update({ where: { id }, data: parsed.data })
      : await prisma.driver.create({ data: parsed.data });
    await audit(id ? "driver.update" : "driver.create", {
      entity: "Driver",
      entityId: d.id,
      details: { name: d.name, registration: d.registration, active: d.active },
    });
  } catch (e) {
    const u = uniqueError(e, { registration: "Já existe um motorista com essa matrícula." });
    if (u) return withValues(u, form);
    throw e;
  }

  revalidatePath("/admin/motoristas");
  redirect("/admin/motoristas");
}
