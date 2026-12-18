import { Prisma } from "@prisma/client";
import type { z } from "zod";

export type FormState = {
  error?: string;
  fieldErrors?: Record<string, string>;
  ok?: string;
  // Valores enviados: o React 19 limpa o formulário após a action, então
  // devolvemos o que foi digitado para repreencher os campos em caso de erro.
  values?: Record<string, string>;
  // Muda a cada envio com erro; usado como `key` do <form> para recriá-lo
  // (o select não reaplica defaultValue após o reset automático do React).
  submittedAt?: number;
};

export function withValues(state: FormState, form: FormData): FormState {
  const values: Record<string, string> = {};
  form.forEach((v, k) => {
    if (typeof v === "string" && !k.startsWith("$")) values[k] = v;
  });
  return { ...state, values, submittedAt: Date.now() };
}

// Converte erros do zod em { campo: mensagem } para mostrar embaixo de cada input.
export function fieldErrors(err: z.ZodError): FormState {
  const fe: Record<string, string> = {};
  for (const issue of err.issues) {
    const k = String(issue.path[0] ?? "");
    if (k && !fe[k]) fe[k] = issue.message;
  }
  return { error: "Corrija os campos destacados.", fieldErrors: fe };
}

// Violação de unique do Prisma (P2002) → mensagem amigável no campo certo.
export function uniqueError(e: unknown, messages: Record<string, string>): FormState | null {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
    const target = ([] as string[]).concat((e.meta?.target as string[] | string) ?? []);
    for (const field of target) {
      if (messages[field]) return { error: messages[field], fieldErrors: { [field]: messages[field] } };
    }
    return { error: "Já existe um registro com esses dados." };
  }
  return null;
}

export const checkbox = (v: FormDataEntryValue | null) => v === "on";
export const optional = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim();
  return s === "" ? null : s;
};
