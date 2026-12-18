"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Card, Checkbox, Field, FormMessage, Input, Select, SubmitButton } from "@/components/admin/ui";
import { createUser, resetPassword, updateUser, type UserFormState } from "./actions";

const ROLE_HELP = "Operador só acompanha o mapa. Administrador também gerencia cadastros e usuários.";

function PasswordReveal({ email, password }: { email: string; password: string }) {
  return (
    <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-900">
      <p className="font-medium">Repasse estes dados ao usuário por um canal seguro:</p>
      <p className="mt-2">
        E-mail: <span className="font-mono">{email}</span>
      </p>
      <p>
        Senha: <span className="select-all font-mono">{password}</span>
      </p>
      <p className="mt-2 text-xs">A senha não será mostrada de novo — anote agora.</p>
    </div>
  );
}

function RoleSelect({ defaultValue, error }: { defaultValue?: string; error?: string }) {
  return (
    <Field label="Perfil" name="role" error={error} hint={ROLE_HELP}>
      <Select name="role" defaultValue={defaultValue ?? "OPERATOR"}>
        <option value="OPERATOR">Operador</option>
        <option value="ADMIN">Administrador</option>
      </Select>
    </Field>
  );
}

export function CreateUserForm() {
  const [state, action] = useActionState<UserFormState, FormData>(createUser, {});
  const fe = state.fieldErrors ?? {};
  const val = (k: string) => state.values?.[k] ?? "";

  if (state.password && state.email) {
    return (
      <Card>
        <div className="grid max-w-xl gap-4">
          <PasswordReveal email={state.email} password={state.password} />
          <Link href="/admin/usuarios" className="text-sm text-blue-700 hover:underline">
            Voltar para usuários
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <Card>
      <form key={state.submittedAt ?? 0} action={action} className="grid max-w-xl gap-4">
        <Field label="Nome" name="name" error={fe.name}>
          <Input name="name" defaultValue={val("name")} required />
        </Field>
        <Field label="E-mail" name="email" error={fe.email}>
          <Input name="email" type="email" defaultValue={val("email")} required />
        </Field>
        <RoleSelect defaultValue={val("role") || undefined} error={fe.role} />
        <p className="text-xs text-gray-500">Uma senha forte será gerada e mostrada uma única vez.</p>
        <FormMessage state={state} />
        <div className="flex gap-3">
          <SubmitButton>Criar usuário</SubmitButton>
          <Link href="/admin/usuarios" className="rounded-lg px-4 py-2 text-sm text-gray-600 hover:bg-gray-100">
            Cancelar
          </Link>
        </div>
      </form>
    </Card>
  );
}

type User = { id: string; name: string; email: string; role: string; active: boolean };

export function EditUserForm({ user, isSelf }: { user: User; isSelf: boolean }) {
  const [state, action] = useActionState<UserFormState, FormData>(updateUser.bind(null, user.id), {});
  const [resetState, resetAction] = useActionState<UserFormState>(resetPassword.bind(null, user.id), {});
  const fe = state.fieldErrors ?? {};
  const val = (k: string, fallback: string) => state.values?.[k] ?? fallback;

  return (
    <div className="grid gap-6">
      <Card>
        <form key={state.submittedAt ?? 0} action={action} className="grid max-w-xl gap-4">
          <Field label="E-mail" name="email">
            <Input name="email" value={user.email} disabled />
          </Field>
          <Field label="Nome" name="name" error={fe.name}>
            <Input name="name" defaultValue={val("name", user.name)} required />
          </Field>
          <RoleSelect defaultValue={val("role", user.role)} error={fe.role} />
          <Checkbox name="active" label="Ativo (pode entrar no painel)" defaultChecked={state.values ? state.values.active === "on" : user.active} />
          <FormMessage state={state} />
          <div className="flex gap-3">
            <SubmitButton>Salvar alterações</SubmitButton>
            <Link href="/admin/usuarios" className="rounded-lg px-4 py-2 text-sm text-gray-600 hover:bg-gray-100">
              Cancelar
            </Link>
          </div>
        </form>
      </Card>

      {!isSelf && (
        <Card>
          <h2 className="font-semibold text-gray-900">Redefinir senha</h2>
          <p className="mt-1 text-sm text-gray-600">
            Gera uma senha nova e desconecta o usuário de todos os dispositivos.
          </p>
          <div className="mt-4 max-w-xl">
            {resetState.password && resetState.email ? (
              <PasswordReveal email={resetState.email} password={resetState.password} />
            ) : (
              <form action={resetAction} className="grid gap-3">
                <FormMessage state={resetState} />
                <div>
                  <SubmitButton variant="secondary">Gerar nova senha</SubmitButton>
                </div>
              </form>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
