import Link from "next/link";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { Badge, PageHeader } from "@/components/admin/ui";

export default async function UsersPage() {
  const [me, users] = await Promise.all([
    getCurrentUser(),
    prisma.user.findMany({
      orderBy: [{ active: "desc" }, { name: "asc" }],
      select: { id: true, name: true, email: true, role: true, active: true, lastLoginAt: true },
    }),
  ]);

  return (
    <>
      <PageHeader
        title="Usuários da central"
        subtitle="Quem pode entrar no painel."
        action={{ href: "/admin/usuarios/novo", label: "+ Novo usuário" }}
      />
      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-gray-200 bg-gray-50 text-xs uppercase text-gray-500">
            <tr>
              <th className="px-4 py-3">Nome</th>
              <th className="px-4 py-3">E-mail</th>
              <th className="px-4 py-3">Perfil</th>
              <th className="px-4 py-3">Último acesso</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {users.map((u) => (
              <tr key={u.id} className={u.active ? "" : "opacity-60"}>
                <td className="px-4 py-3 font-medium text-gray-900">
                  {u.name} {u.id === me?.id && <span className="text-xs font-normal text-gray-500">(você)</span>}
                </td>
                <td className="px-4 py-3 text-gray-700">{u.email}</td>
                <td className="px-4 py-3">
                  {u.role === "ADMIN" ? <Badge tone="blue">Administrador</Badge> : <Badge tone="gray">Operador</Badge>}
                </td>
                <td className="px-4 py-3 text-gray-700">
                  {u.lastLoginAt ? u.lastLoginAt.toLocaleString("pt-BR") : "nunca"}
                </td>
                <td className="px-4 py-3">
                  {u.active ? <Badge tone="green">Ativo</Badge> : <Badge tone="gray">Inativo</Badge>}
                </td>
                <td className="px-4 py-3 text-right">
                  <Link href={`/admin/usuarios/${u.id}`} className="text-blue-700 hover:underline">
                    Editar
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
