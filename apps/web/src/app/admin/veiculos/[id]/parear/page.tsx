import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/admin/ui";
import PairingPanel from "./PairingPanel";

export default async function PairPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const vehicle = await prisma.vehicle.findUnique({
    where: { id },
    select: { id: true, name: true, plate: true, active: true, pairedAt: true },
  });
  if (!vehicle) notFound();

  return (
    <>
      <PageHeader title={`Parear celular · ${vehicle.name}`} subtitle={`Placa ${vehicle.plate}`} />
      <PairingPanel
        vehicleId={vehicle.id}
        active={vehicle.active}
        pairedAt={vehicle.pairedAt?.toISOString() ?? null}
      />
    </>
  );
}
