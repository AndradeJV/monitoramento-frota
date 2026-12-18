"use client";

import { useActionState } from "react";
import { Field, FormMessage, Input, SubmitButton, type FormState } from "@/components/admin/ui";
import { setupFirstAdmin } from "./actions";

export default function SetupForm() {
  const [state, action] = useActionState<FormState, FormData>(setupFirstAdmin, {});
  const fe = state.fieldErrors ?? {};
  const val = (k: string) => state.values?.[k] ?? "";

  return (
    <form key={state.submittedAt ?? 0} action={action} className="grid gap-4">
      <Field label="Token de instalação" name="token" error={fe.token} hint="Valor de SETUP_TOKEN no arquivo .env do servidor.">
        <Input name="token" type="password" autoComplete="off" required />
      </Field>
      <Field label="Seu nome" name="name" error={fe.name}>
        <Input name="name" defaultValue={val("name")} required />
      </Field>
      <Field label="E-mail" name="email" error={fe.email}>
        <Input name="email" type="email" autoComplete="username" defaultValue={val("email")} required />
      </Field>
      <Field label="Senha" name="password" error={fe.password} hint="Mínimo de 10 caracteres.">
        <Input name="password" type="password" autoComplete="new-password" required />
      </Field>
      <Field label="Confirme a senha" name="confirm" error={fe.confirm}>
        <Input name="confirm" type="password" autoComplete="new-password" required />
      </Field>
      <FormMessage state={state} />
      <SubmitButton>Criar administrador</SubmitButton>
    </form>
  );
}
