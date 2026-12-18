import Link from "next/link";
import { prisma } from "@/lib/db";
import { Badge, PageHeader } from "@/components/admin/ui";

export default async function DriversPage() {
  const drivers = await prisma.driver.findMany({
    orderBy: [{ active: "desc" }, { name: "asc" }],
    include: { vehicles: { select: { name: true, plate: true } } },
  });

  return (
    <>
      <PageHeader
        title="Motoristas"
        subtitle={`${drivers.filter((d) => d.active).length} ativos`}
        action={{ href: "/admin/motoristas/novo", label: "+ Novo motorista" }}
      />
      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-gray-200 bg-gray-50 text-xs uppercase text-gray-500">
            <tr>
              <th className="px-4 py-3">Nome</th>
              <th className="px-4 py-3">Matrícula</th>
              <th className="px-4 py-3">Telefone</th>
              <th className="px-4 py-3">Veículo atual</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {drivers.map((d) => (
              <tr key={d.id} className={d.active ? "" : "opacity-60"}>
                <td className="px-4 py-3 font-medium text-gray-900">{d.name}</td>
                <td className="px-4 py-3 text-gray-700">
                  {d.registration.startsWith("MIGRADO-") ? <Badge tone="amber">corrigir matrícula</Badge> : d.registration}
                </td>
                <td className="px-4 py-3 text-gray-700">{d.phone ?? "—"}</td>
                <td className="px-4 py-3 text-gray-700">
                  {d.vehicles.length ? d.vehicles.map((v) => `${v.name} (${v.plate})`).join(", ") : "—"}
                </td>
                <td className="px-4 py-3">
                  {d.active ? <Badge tone="green">Ativo</Badge> : <Badge tone="gray">Inativo</Badge>}
                </td>
                <td className="px-4 py-3 text-right">
                  <Link href={`/admin/motoristas/${d.id}`} className="text-blue-700 hover:underline">
                    Editar
                  </Link>
                </td>
              </tr>
            ))}
            {!drivers.length && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                  Nenhum motorista cadastrado.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
