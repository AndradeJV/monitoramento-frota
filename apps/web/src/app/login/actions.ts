"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { clientIp, createSession, destroySession } from "@/lib/auth";
import { DUMMY_HASH, verifyPassword } from "@/lib/password";
import { clearFails, isBlocked, registerFail } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";

export type LoginState = { error?: string; email?: string };

const Input = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(200),
  next: z.string().optional(),
});

// Só aceita redirecionar para caminhos internos (evita open redirect).
function safeNext(next?: string) {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/";
}

export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  const parsed = Input.safeParse({
    email: form.get("email"),
    password: form.get("password"),
    next: form.get("next") ?? undefined,
  });
  const email = String(form.get("email") ?? "");
  if (!parsed.success) return { error: "Informe e-mail e senha válidos.", email };

  const ip = clientIp(await headers()) ?? "desconhecido";
  const keys = [`email:${parsed.data.email}`, `ip:${ip}`];

  const blockedMin = isBlocked(keys);
  if (blockedMin) {
    await audit("login.blocked", { user: null, details: { email: parsed.data.email } });
    return { error: `Muitas tentativas. Tente novamente em ${blockedMin} min.`, email };
  }

  const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  const ok = await verifyPassword(parsed.data.password, user?.passwordHash ?? DUMMY_HASH);

  if (!user || !ok || !user.active) {
    registerFail(keys);
    await audit("login.fail", { user: null, details: { email: parsed.data.email } });
    return { error: "E-mail ou senha incorretos.", email };
  }

  clearFails(keys);
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await createSession(user.id);
  await audit("login.ok", { user: { id: user.id, name: user.name } });
  redirect(safeNext(parsed.data.next));
}

export async function logout() {
  await audit("logout");
  await destroySession();
  redirect("/login");
}
