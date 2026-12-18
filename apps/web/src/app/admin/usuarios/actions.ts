"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { hashPassword } from "@/lib/password";
import { checkbox, fieldErrors, withValues, uniqueError, type FormState } from "@/lib/forms";

export type UserFormState = FormState & { password?: string; email?: string };

const Role = z.enum(["ADMIN", "OPERATOR"], { message: "Escolha um perfil." });

const CreateInput = z.object({
  name: z.string().trim().min(3, "Informe o nome.").max(120),
  email: z.string().trim().toLowerCase().email("E-mail inválido."),
  role: Role,
});

const UpdateInput = z.object({
  name: z.string().trim().min(3, "Informe o nome.").max(120),
  role: Role,
  active: z.boolean(),
});

// Senha gerada pelo sistema, mostrada uma única vez para o admin repassar.
const generatePassword = () => randomBytes(12).toString("base64url");

export async function createUser(_prev: UserFormState, form: FormData): Promise<UserFormState> {
  await requireAdmin();

  const parsed = CreateInput.safeParse({ name: form.get("name"), email: form.get("email"), role: form.get("role") });
  if (!parsed.success) return withValues(fieldErrors(parsed.error), form);

  const password = generatePassword();
  try {
    const u = await prisma.user.create({ data: { ...parsed.data, passwordHash: await hashPassword(password) } });
    await audit("user.create", { entity: "User", entityId: u.id, details: { email: u.email, role: u.role } });
  } catch (e) {
    const u = uniqueError(e, { email: "Já existe um usuário com esse e-mail." });
    if (u) return withValues(u, form);
    throw e;
  }

  revalidatePath("/admin/usuarios");
  return { ok: "Usuário criado.", password, email: parsed.data.email };
}

export async function updateUser(id: string, _prev: UserFormState, form: FormData): Promise<UserFormState> {
  const me = await requireAdmin();

  const parsed = UpdateInput.safeParse({
    name: form.get("name"),
    role: form.get("role"),
    active: checkbox(form.get("active")),
  });
  if (!parsed.success) return withValues(fieldErrors(parsed.error), form);

  if (id === me.id && (parsed.data.role !== "ADMIN" || !parsed.data.active)) {
    return withValues({ error: "Você não pode remover o seu próprio acesso de administrador." }, form);
  }

  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) return { error: "Usuário não encontrado." };

  // Nunca deixar o sistema sem nenhum administrador ativo.
  const losingAdmin = target.role === "ADMIN" && target.active && (parsed.data.role !== "ADMIN" || !parsed.data.active);
  if (losingAdmin) {
    const admins = await prisma.user.count({ where: { role: "ADMIN", active: true } });
    if (admins <= 1) return withValues({ error: "É preciso manter pelo menos um administrador ativo." }, form);
  }

  await prisma.$transaction([
    prisma.user.update({ where: { id }, data: parsed.data }),
    // Desativado → derruba as sessões abertas na hora.
    ...(parsed.data.active ? [] : [prisma.session.deleteMany({ where: { userId: id } })]),
  ]);

  await audit("user.update", { entity: "User", entityId: id, details: parsed.data });
  revalidatePath("/admin/usuarios");
  redirect("/admin/usuarios");
}

export async function resetPassword(id: string, _prev: UserFormState): Promise<UserFormState> {
  const me = await requireAdmin();
  if (id === me.id) return { error: "Para trocar a sua própria senha, peça a outro administrador." };

  const password = generatePassword();
  const user = await prisma.user.update({
    where: { id },
    data: { passwordHash: await hashPassword(password) },
    select: { email: true },
  });
  await prisma.session.deleteMany({ where: { userId: id } });
  await audit("user.password_reset", { entity: "User", entityId: id, details: { email: user.email } });

  return { ok: "Senha redefinida. As sessões abertas desse usuário foram encerradas.", password, email: user.email };
}
