"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Card, Checkbox, Field, FormMessage, Input, SubmitButton, type FormState } from "@/components/admin/ui";
import { saveDriver } from "./actions";

type Driver = { id: string; name: string; registration: string; phone: string | null; active: boolean };

export default function DriverForm({ driver }: { driver?: Driver }) {
  const [state, action] = useActionState<FormState, FormData>(saveDriver.bind(null, driver?.id ?? null), {});
  const fe = state.fieldErrors ?? {};
  // Após erro, repreenche com o que foi digitado.
  const val = (k: string, fallback?: string | null) => state.values?.[k] ?? fallback ?? "";
  const checked = (fallback: boolean) => (state.values ? state.values.active === "on" : fallback);

  return (
    <Card>
      <form key={state.submittedAt ?? 0} action={action} className="grid max-w-xl gap-4">
        <Field label="Nome completo" name="name" error={fe.name}>
          <Input name="name" defaultValue={val("name", driver?.name)} required />
        </Field>
        <Field label="Matrícula" name="registration" error={fe.registration} hint="Número funcional na prefeitura.">
          <Input name="registration" defaultValue={val("registration", driver?.registration)} required />
        </Field>
        <Field label="Telefone" name="phone" error={fe.phone} hint="Opcional. Para a central entrar em contato.">
          <Input name="phone" type="tel" defaultValue={val("phone", driver?.phone)} placeholder="(11) 91234-5678" />
        </Field>
        {driver && <Checkbox name="active" label="Ativo" defaultChecked={checked(driver.active)} />}
        <FormMessage state={state} />
        <div className="flex gap-3">
          <SubmitButton>{driver ? "Salvar alterações" : "Cadastrar motorista"}</SubmitButton>
          <Link href="/admin/motoristas" className="rounded-lg px-4 py-2 text-sm text-gray-600 hover:bg-gray-100">
            Cancelar
          </Link>
        </div>
      </form>
    </Card>
  );
}
