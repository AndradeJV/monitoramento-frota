"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { checkbox, fieldErrors, withValues, optional, uniqueError, type FormState } from "@/lib/forms";
import { createPairingCode, pairingUrl, publicServerUrl } from "@/lib/pairing";
import { VEHICLE_TYPES } from "@/lib/vehicle-types";
import { isValidPlate, normalizePlate } from "@/lib/plate";


const VehicleInput = z.object({
  name: z.string().trim().min(2, "Informe a identificação do veículo.").max(80),
  plate: z
    .string()
    .transform(normalizePlate)
    .refine(isValidPlate, "Placa inválida. Ex.: ABC1D23 ou ABC1234."),
  type: z.enum(VEHICLE_TYPES, { message: "Escolha o tipo do veículo." }),
  driverId: z.string().nullable(),
  active: z.boolean(),
});

export async function saveVehicle(id: string | null, _prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();

  const parsed = VehicleInput.safeParse({
    name: form.get("name"),
    plate: form.get("plate") ?? "",
    type: form.get("type"),
    driverId: optional(form.get("driverId")),
    active: id ? checkbox(form.get("active")) : true,
  });
  if (!parsed.success) return withValues(fieldErrors(parsed.error), form);

  if (parsed.data.driverId) {
    const ok = await prisma.driver.count({ where: { id: parsed.data.driverId, active: true } });
    if (!ok) return withValues({ error: "Motorista inválido ou inativo.", fieldErrors: { driverId: "Escolha um motorista ativo." } }, form);
  }

  try {
    const v = id
      ? await prisma.vehicle.update({ where: { id }, data: parsed.data })
      : await prisma.vehicle.create({ data: parsed.data });
    await audit(id ? "vehicle.update" : "vehicle.create", {
      entity: "Vehicle",
      entityId: v.id,
      details: { name: v.name, plate: v.plate, type: v.type, driverId: v.driverId, active: v.active },
    });
  } catch (e) {
    const u = uniqueError(e, { plate: "Já existe um veículo com essa placa." });
    if (u) return withValues(u, form);
    throw e;
  }

  revalidatePath("/admin/veiculos");
  redirect("/admin/veiculos");
}

export type PairingState = {
  error?: string;
  code?: string;
  qrSvg?: string;
  url?: string;
  serverUrl?: string;
  expiresAt?: string;
  generatedAt?: string;
};

export async function generatePairing(vehicleId: string, _prev: PairingState): Promise<PairingState> {
  const admin = await requireAdmin();

  const vehicle = await prisma.vehicle.findUnique({ where: { id: vehicleId } });
  if (!vehicle) return { error: "Veículo não encontrado." };
  if (!vehicle.active) return { error: "Ative o veículo antes de parear um celular." };

  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const serverUrl = publicServerUrl(origin);

  const { code, expiresAt } = await createPairingCode(vehicleId, admin.id);
  await audit("pairing.create", { entity: "Vehicle", entityId: vehicleId, details: { plate: vehicle.plate } });
  const url = pairingUrl(serverUrl, code);
  const qrSvg = await QRCode.toString(url, { type: "svg", margin: 1, width: 260, errorCorrectionLevel: "M" });

  return { code, qrSvg, url, serverUrl, expiresAt: expiresAt.toISOString(), generatedAt: new Date().toISOString() };
}

// Consultado pela tela de pareamento para saber quando o celular concluiu.
export async function pairingStatus(vehicleId: string): Promise<{ pairedAt: string | null }> {
  await requireAdmin();
  const v = await prisma.vehicle.findUnique({ where: { id: vehicleId }, select: { pairedAt: true } });
  return { pairedAt: v?.pairedAt?.toISOString() ?? null };
}

// Desliga o celular atual (perdido, roubado, trocado). Ele para de conseguir enviar posições.
export async function unpairVehicle(vehicleId: string) {
  await requireAdmin();
  await prisma.$transaction([
    prisma.vehicle.update({ where: { id: vehicleId }, data: { deviceToken: null, pairedAt: null } }),
    prisma.pairingCode.updateMany({
      where: { vehicleId, usedAt: null, expiresAt: { gt: new Date() } },
      data: { expiresAt: new Date() },
    }),
  ]);
  await audit("pairing.revoke", { entity: "Vehicle", entityId: vehicleId });
  revalidatePath("/admin/veiculos");
  revalidatePath(`/admin/veiculos/${vehicleId}/parear`);
}
