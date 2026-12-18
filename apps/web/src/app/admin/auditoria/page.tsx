import Link from "next/link";
import { prisma } from "@/lib/db";
import { AUDIT_LABELS } from "@/lib/audit";
import { PageHeader } from "@/components/admin/ui";

const PAGE_SIZE = 50;

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ acao?: string; pagina?: string }> }) {
  const { acao, pagina } = await searchParams;
  const page = Math.max(1, Number(pagina) || 1);
  const where = acao ? { action: acao } : {};

  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.auditLog.count({ where }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const qs = (p: number) => `?${new URLSearchParams({ ...(acao ? { acao } : {}), pagina: String(p) })}`;

  return (
    <>
      <PageHeader
        title="Auditoria"
        subtitle="Quem fez o quê no sistema, incluindo consultas a trajetos (dado pessoal dos motoristas — LGPD)."
      />

      <form className="mb-4 flex flex-wrap items-end gap-3" action="/admin/auditoria">
        <label className="text-sm text-gray-700">
          Tipo de ação
          <select
            name="acao"
            defaultValue={acao ?? ""}
            className="mt-1 block rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900"
          >
            <option value="">Todas</option>
            {Object.entries(AUDIT_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <button className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800">Filtrar</button>
        <span className="ml-auto text-sm text-gray-500">{total.toLocaleString("pt-BR")} registros</span>
      </form>

      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-gray-200 bg-gray-50 text-xs uppercase text-gray-500">
            <tr>
              <th className="px-4 py-3">Quando</th>
              <th className="px-4 py-3">Quem</th>
              <th className="px-4 py-3">Ação</th>
              <th className="px-4 py-3">Detalhes</th>
              <th className="px-4 py-3">IP</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {logs.map((l) => (
              <tr key={String(l.id)}>
                <td className="whitespace-nowrap px-4 py-2 text-gray-700">
                  {l.createdAt.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}
                </td>
                <td className="px-4 py-2 text-gray-900">{l.userName ?? <span className="text-gray-400">sistema / app</span>}</td>
                <td className="px-4 py-2 text-gray-900">{AUDIT_LABELS[l.action] ?? l.action}</td>
                <td className="max-w-md truncate px-4 py-2 font-mono text-xs text-gray-600" title={l.details ? JSON.stringify(l.details) : ""}>
                  {l.details ? JSON.stringify(l.details) : "—"}
                </td>
                <td className="px-4 py-2 text-xs text-gray-500">{l.ip ?? "—"}</td>
              </tr>
            ))}
            {!logs.length && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-gray-500">
                  Nenhum registro.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {pages > 1 && (
        <div className="mt-4 flex items-center justify-center gap-4 text-sm">
          {page > 1 ? <Link href={qs(page - 1)} className="text-blue-700 hover:underline">← Anterior</Link> : <span />}
          <span className="text-gray-600">
            Página {page} de {pages}
          </span>
          {page < pages ? <Link href={qs(page + 1)} className="text-blue-700 hover:underline">Próxima →</Link> : <span />}
        </div>
      )}
    </>
  );
}
