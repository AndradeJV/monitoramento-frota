import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { redeemPairingCode } from "@/lib/pairing";
import { clientIp } from "@/lib/auth";
import { clearFails, isBlocked, registerFail } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";

// Troca um código de pareamento (QR) pelo token do veículo. Chamado pelo app do motorista.
const Body = z.object({ code: z.string().min(8).max(20) });

export async function POST(req: NextRequest) {
  const key = [`pair-ip:${clientIp(req.headers) ?? "desconhecido"}`];
  const blocked = isBlocked(key);
  if (blocked) {
    return NextResponse.json({ error: `Muitas tentativas. Tente em ${blocked} min.` }, { status: 429 });
  }

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Código inválido." }, { status: 400 });

  const result = await redeemPairingCode(parsed.data.code);
  if (!result.ok) {
    registerFail(key);
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  clearFails(key);
  await audit("pairing.redeem", { user: null, entity: "Vehicle", details: { plate: result.vehicle.plate } });
  return NextResponse.json({ token: result.token, vehicle: result.vehicle });
}
