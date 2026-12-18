import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

// Usado pelo Docker/monitoramento para saber se o sistema está de pé.
export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json({ status: "ok", db: "ok", time: new Date().toISOString() });
  } catch {
    return Response.json({ status: "erro", db: "indisponível" }, { status: 503 });
  }
}
