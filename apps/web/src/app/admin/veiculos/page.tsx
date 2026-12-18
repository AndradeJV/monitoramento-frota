import Link from "next/link";
import { prisma } from "@/lib/db";
import { Badge, PageHeader } from "@/components/admin/ui";
import { VEHICLE_TYPE_INFO } from "@/lib/vehicle-types";

export default async function VehiclesPage() {
  const vehicles = await prisma.vehicle.findMany({
    orderBy: [{ active: "desc" }, { name: "asc" }],
    include: { driver: { select: { name: true } } },
  });

  return (
    <>
      <PageHeader
        title="Veículos"
        subtitle={`${vehicles.filter((v) => v.active).length} ativos · ${vehicles.filter((v) => v.pairedAt).length} com celular pareado`}
        action={{ href: "/admin/veiculos/novo", label: "+ Novo veículo" }}
      />
      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-gray-200 bg-gray-50 text-xs uppercase text-gray-500">
            <tr>
              <th className="px-4 py-3">Veículo</th>
              <th className="px-4 py-3">Placa</th>
              <th className="px-4 py-3">Motorista</th>
              <th className="px-4 py-3">Celular</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {vehicles.map((v) => (
              <tr key={v.id} className={v.active ? "" : "opacity-60"}>
                <td className="px-4 py-3">
                  <span className="font-medium text-gray-900">{v.name}</span>
                  <span className="block text-xs text-gray-500">{VEHICLE_TYPE_INFO[v.type].label}</span>
                </td>
                <td className="px-4 py-3 font-mono text-gray-700">{v.plate}</td>
                <td className="px-4 py-3 text-gray-700">{v.driver?.name ?? "—"}</td>
                <td className="px-4 py-3">
                  {v.pairedAt ? (
                    <Badge tone="blue">Pareado em {v.pairedAt.toLocaleDateString("pt-BR")}</Badge>
                  ) : (
                    <Badge tone="amber">Não pareado</Badge>
                  )}
                </td>
                <td className="px-4 py-3">
                  {v.active ? <Badge tone="green">Ativo</Badge> : <Badge tone="gray">Inativo</Badge>}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right">
                  <Link href={`/admin/veiculos/${v.id}/parear`} className="mr-4 text-blue-700 hover:underline">
                    Parear celular
                  </Link>
                  <Link href={`/admin/veiculos/${v.id}`} className="text-blue-700 hover:underline">
                    Editar
                  </Link>
                </td>
              </tr>
            ))}
            {!vehicles.length && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                  Nenhum veículo cadastrado.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
