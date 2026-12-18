"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Card, Checkbox, Field, FormMessage, Input, Select, SubmitButton, type FormState } from "@/components/admin/ui";
import { saveVehicle } from "./actions";
import { VEHICLE_TYPES, VEHICLE_TYPE_INFO } from "@/lib/vehicle-types";

type Vehicle = { id: string; name: string; plate: string; type: string; driverId: string | null; active: boolean };
type DriverOption = { id: string; name: string; registration: string };

export default function VehicleForm({ vehicle, drivers }: { vehicle?: Vehicle; drivers: DriverOption[] }) {
  const [state, action] = useActionState<FormState, FormData>(saveVehicle.bind(null, vehicle?.id ?? null), {});
  const fe = state.fieldErrors ?? {};
  // Após erro, repreenche com o que foi digitado.
  const val = (k: string, fallback?: string | null) => state.values?.[k] ?? fallback ?? "";
  const checked = (fallback: boolean) => (state.values ? state.values.active === "on" : fallback);

  return (
    <Card>
      <form key={state.submittedAt ?? 0} action={action} className="grid max-w-xl gap-4">
        <Field label="Identificação" name="name" error={fe.name} hint='Como a central chama o veículo. Ex.: "Ambulância 03".'>
          <Input name="name" defaultValue={val("name", vehicle?.name)} required />
        </Field>
        <Field label="Placa" name="plate" error={fe.plate}>
          <Input name="plate" defaultValue={val("plate", vehicle?.plate)} placeholder="ABC1D23" required className="uppercase" />
        </Field>
        <Field label="Tipo" name="type" error={fe.type} hint="Define o ícone e a cor no mapa.">
          <Select name="type" defaultValue={val("type", vehicle?.type ?? "CARRO")}>
            {VEHICLE_TYPES.map((t) => (
              <option key={t} value={t}>
                {VEHICLE_TYPE_INFO[t].label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Motorista responsável" name="driverId" error={fe.driverId}>
          <Select name="driverId" defaultValue={val("driverId", vehicle?.driverId)}>
            <option value="">— Nenhum —</option>
            {drivers.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} (mat. {d.registration})
              </option>
            ))}
          </Select>
        </Field>
        {vehicle && <Checkbox name="active" label="Ativo (aparece no mapa e pode enviar posições)" defaultChecked={checked(vehicle.active)} />}
        <FormMessage state={state} />
        <div className="flex gap-3">
          <SubmitButton>{vehicle ? "Salvar alterações" : "Cadastrar veículo"}</SubmitButton>
          <Link href="/admin/veiculos" className="rounded-lg px-4 py-2 text-sm text-gray-600 hover:bg-gray-100">
            Cancelar
          </Link>
        </div>
      </form>
    </Card>
  );
}
