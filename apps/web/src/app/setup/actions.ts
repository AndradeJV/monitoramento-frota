"use server";

import { timingSafeEqual } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { createSession } from "@/lib/auth";
import { hashPassword, MIN_PASSWORD_LENGTH } from "@/lib/password";
import { audit } from "@/lib/audit";
import { fieldErrors, withValues, type FormState } from "@/lib/forms";

const Input = z
  .object({
    token: z.string().min(1, "Informe o token de instalação."),
    name: z.string().trim().min(3, "Informe o nome.").max(120),
    email: z.string().trim().toLowerCase().email("E-mail inválido."),
    password: z.string().min(MIN_PASSWORD_LENGTH, `A senha precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`).max(200),
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, { path: ["confirm"], message: "As senhas não conferem." });

function tokenOk(given: string) {
  const expected = process.env.SETUP_TOKEN ?? "";
  if (expected.length < 16) return false; // sem token configurado = setup desligado
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function setupFirstAdmin(_prev: FormState, form: FormData): Promise<FormState> {
  if ((await prisma.user.count()) > 0) return { error: "A instalação já foi concluída. Use a tela de login." };

  // Devolve o que foi digitado, menos segredos (senhas e token).
  const keep = (st: FormState) => {
    const out = withValues(st, form);
    delete out.values?.password;
    delete out.values?.confirm;
    delete out.values?.token;
    return out;
  };

  const parsed = Input.safeParse(Object.fromEntries(form));
  if (!parsed.success) return keep(fieldErrors(parsed.error));
  if (!tokenOk(parsed.data.token)) {
    return keep({ error: "Token de instalação inválido.", fieldErrors: { token: "Confira o SETUP_TOKEN no .env do servidor." } });
  }

  const user = await prisma.user.create({
    data: {
      name: parsed.data.name,
      email: parsed.data.email,
      role: "ADMIN",
      passwordHash: await hashPassword(parsed.data.password),
    },
  });
  await audit("user.create", { user: { id: user.id, name: user.name }, entity: "User", entityId: user.id, details: { via: "setup" } });
  await createSession(user.id);
  redirect("/admin/veiculos");
}
