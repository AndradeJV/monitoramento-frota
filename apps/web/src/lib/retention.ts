import { prisma } from "./db";

// Política de retenção (LGPD: guardar só pelo tempo necessário).
// Prazos configuráveis por prefeitura no .env.
export function retentionConfig() {
  return {
    positionsDays: Number(process.env.RETENTION_POSITIONS_DAYS) || 180,
    auditDays: Number(process.env.RETENTION_AUDIT_DAYS) || 1825, // 5 anos
  };
}

const daysAgo = (d: number) => new Date(Date.now() - d * 24 * 60 * 60 * 1000);

export async function runRetention() {
  const cfg = retentionConfig();
  const [positions, sessions, pairings, audits] = await Promise.all([
    prisma.position.deleteMany({ where: { recordedAt: { lt: daysAgo(cfg.positionsDays) } } }),
    prisma.session.deleteMany({ where: { expiresAt: { lt: new Date() } } }),
    prisma.pairingCode.deleteMany({ where: { expiresAt: { lt: daysAgo(7) } } }),
    prisma.auditLog.deleteMany({ where: { createdAt: { lt: daysAgo(cfg.auditDays) } } }),
  ]);
  const result = {
    positions: positions.count,
    sessions: sessions.count,
    pairingCodes: pairings.count,
    auditLogs: audits.count,
    config: cfg,
  };
  if (positions.count || audits.count) {
    await prisma.auditLog.create({ data: { action: "retention.cleanup", details: result } });
  }
  return result;
}
