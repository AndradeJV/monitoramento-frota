import "server-only";
import { headers } from "next/headers";
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { clientIp, getCurrentUser, type SessionUser } from "./auth";

// Registra uma ação na trilha de auditoria. Nunca derruba a operação principal:
// se o log falhar, só avisa no console.
export async function audit(
  action: string,
  opts: {
    entity?: string;
    entityId?: string;
    details?: Prisma.InputJsonValue;
    user?: Pick<SessionUser, "id" | "name"> | null; // padrão: usuário logado
  } = {},
) {
  try {
    const user = opts.user === undefined ? await getCurrentUser() : opts.user;
    let ip: string | null = null;
    try {
      ip = clientIp(await headers());
    } catch {
      // fora de um request (ex.: tarefa agendada)
    }
    await prisma.auditLog.create({
      data: {
        action,
        userId: user?.id ?? null,
        userName: user?.name ?? null,
        entity: opts.entity,
        entityId: opts.entityId,
        details: opts.details,
        ip,
      },
    });
  } catch (e) {
    console.error("[auditoria] falha ao registrar", action, e);
  }
}

// Rótulos legíveis para a tela de auditoria.
export const AUDIT_LABELS: Record<string, string> = {
  "login.ok": "Entrou no painel",
  "login.fail": "Tentativa de login falhou",
  "login.blocked": "Login bloqueado (muitas tentativas)",
  logout: "Saiu do painel",
  "vehicle.create": "Cadastrou veículo",
  "vehicle.update": "Alterou veículo",
  "driver.create": "Cadastrou motorista",
  "driver.update": "Alterou motorista",
  "user.create": "Criou usuário",
  "user.update": "Alterou usuário",
  "user.password_reset": "Redefiniu senha de usuário",
  "pairing.create": "Gerou QR de pareamento",
  "pairing.redeem": "Celular pareado",
  "pairing.revoke": "Despareou celular",
  "history.view": "Consultou trajeto",
  "retention.cleanup": "Limpeza automática de dados antigos",
};
