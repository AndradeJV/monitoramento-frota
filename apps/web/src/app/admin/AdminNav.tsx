"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  { href: "/admin/veiculos", label: "Veículos" },
  { href: "/admin/motoristas", label: "Motoristas" },
  { href: "/admin/usuarios", label: "Usuários" },
  { href: "/admin/auditoria", label: "Auditoria" },
];

export default function AdminNav() {
  const path = usePathname();
  return (
    <nav className="flex gap-1 text-sm">
      {items.map((i) => {
        const active = path.startsWith(i.href);
        return (
          <Link
            key={i.href}
            href={i.href}
            className={`rounded-md px-3 py-1.5 ${active ? "bg-blue-50 font-medium text-blue-800" : "text-gray-600 hover:bg-gray-100"}`}
          >
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}
