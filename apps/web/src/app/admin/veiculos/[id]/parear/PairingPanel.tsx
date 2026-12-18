"use client";

import Link from "next/link";
import { useActionState, useEffect, useState, useTransition } from "react";
import { Card } from "@/components/admin/ui";
import { generatePairing, pairingStatus, unpairVehicle, type PairingState } from "../../actions";

export default function PairingPanel({
  vehicleId,
  active,
  pairedAt: initialPairedAt,
}: {
  vehicleId: string;
  active: boolean;
  pairedAt: string | null;
}) {
  const [state, generate, generating] = useActionState<PairingState>(generatePairing.bind(null, vehicleId), {});
  const [pairedAt, setPairedAt] = useState(initialPairedAt);
  const [now, setNow] = useState(() => Date.now());
  const [unpairing, startUnpair] = useTransition();

  const expiresAt = state.expiresAt ? new Date(state.expiresAt).getTime() : 0;
  const remaining = Math.max(0, Math.round((expiresAt - now) / 1000));
  const waiting = !!state.code && remaining > 0;
  // Pareou depois de gerar este QR → sucesso.
  const justPaired = !!state.generatedAt && !!pairedAt && pairedAt > state.generatedAt;

  // Enquanto o QR está válido: relógio + checagem a cada 3s se o celular já pareou.
  useEffect(() => {
    if (!state.code || justPaired) return;
    setNow(Date.now()); // acerta o relógio assim que o código chega
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const poll = setInterval(() => pairingStatus(vehicleId).then((s) => setPairedAt(s.pairedAt)), 3000);
    return () => {
      clearInterval(tick);
      clearInterval(poll);
    };
  }, [state.code, justPaired, vehicleId]);

  if (!active) {
    return (
      <Card>
        <p className="text-gray-700">Este veículo está inativo. Ative-o na tela de edição antes de parear um celular.</p>
      </Card>
    );
  }

  if (justPaired) {
    return (
      <Card>
        <div className="text-center">
          <p className="text-4xl">✅</p>
          <h2 className="mt-2 text-xl font-semibold text-gray-900">Celular pareado!</h2>
          <p className="mt-1 text-gray-600">O motorista já pode tocar em “Iniciar turno” no app.</p>
          <Link href="/admin/veiculos" className="mt-4 inline-block text-blue-700 hover:underline">
            Voltar para veículos
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_320px]">
      <Card>
        <h2 className="font-semibold text-gray-900">Como parear</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-gray-700">
          <li>Instale o app <strong>Frota Motorista</strong> no celular do motorista.</li>
          <li>Clique em <strong>Gerar QR code</strong>.</li>
          <li>
            Aponte a <strong>câmera do celular</strong> para o QR e toque no aviso que aparecer — o app abre e se
            configura sozinho.
          </li>
          <li>Sem câmera? No app, digite o endereço do servidor e o código mostrado abaixo do QR.</li>
        </ol>
        <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          O código vale por 10 minutos e só pode ser usado uma vez.
          {pairedAt && " Parear um novo celular desliga o celular atual deste veículo."}
        </p>

        <div className="mt-6 border-t border-gray-100 pt-4 text-sm text-gray-700">
          <p>
            <span className="font-medium">Celular atual:</span>{" "}
            {pairedAt ? `pareado em ${new Date(pairedAt).toLocaleString("pt-BR")}` : "nenhum"}
          </p>
          {pairedAt && (
            <button
              type="button"
              disabled={unpairing}
              onClick={() => {
                if (!confirm("Desparear o celular atual? Ele vai parar de enviar a localização deste veículo.")) return;
                startUnpair(async () => {
                  await unpairVehicle(vehicleId);
                  setPairedAt(null);
                });
              }}
              className="mt-2 text-red-700 underline hover:text-red-800 disabled:opacity-60"
            >
              {unpairing ? "Despareando…" : "Desparear celular atual (perdido, roubado ou trocado)"}
            </button>
          )}
        </div>
      </Card>

      <Card>
        {waiting && state.qrSvg ? (
          <div className="text-center">
            {/* SVG gerado no servidor pela lib qrcode a partir de dados nossos */}
            <div className="mx-auto w-[260px]" dangerouslySetInnerHTML={{ __html: state.qrSvg }} />
            <p className="mt-3 font-mono text-2xl tracking-widest text-gray-900">{state.code}</p>
            <p className="mt-1 break-all text-xs text-gray-500">Servidor: {state.serverUrl}</p>
            <p className="mt-3 text-sm text-gray-600">
              Expira em {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}
            </p>
            <p className="mt-1 animate-pulse text-xs text-blue-700">Aguardando o celular…</p>
          </div>
        ) : (
          <form action={generate} className="flex h-full flex-col items-center justify-center gap-3 py-8 text-center">
            {state.code && <p className="text-sm text-amber-800">O código anterior expirou.</p>}
            {state.error && <p className="text-sm text-red-700">{state.error}</p>}
            <button
              type="submit"
              disabled={generating}
              className="rounded-lg bg-blue-700 px-5 py-3 font-medium text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {generating ? "Gerando…" : state.code ? "Gerar novo QR code" : "Gerar QR code"}
            </button>
          </form>
        )}
      </Card>
    </div>
  );
}
