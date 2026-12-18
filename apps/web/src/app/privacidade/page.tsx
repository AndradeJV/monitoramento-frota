import Link from "next/link";
import { getOrg } from "@/lib/org";
import { retentionConfig } from "@/lib/retention";

export const metadata = { title: "Política de privacidade · Monitoramento da Frota" };

// Página pública (sem login): motoristas e cidadãos podem consultar.
// MODELO: deve ser revisado pelo jurídico/encarregado de dados da prefeitura antes do uso oficial.
export default function PrivacyPage() {
  const org = getOrg();
  const { positionsDays } = retentionConfig();

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 text-gray-800">
      <Link href="/" className="text-sm text-blue-700 hover:underline">
        ← Voltar
      </Link>
      <p className="mt-6 text-sm font-medium text-gray-500">{org.name}</p>
      <h1 className="text-3xl font-semibold text-gray-900">Política de privacidade — Monitoramento da Frota</h1>

      <div className="mt-8 space-y-6 leading-relaxed [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-gray-900 [&_li]:ml-5 [&_li]:list-disc">
        <section>
          <h2>1. Quem é o controlador</h2>
          <p>
            O controlador dos dados é a <strong>{org.name}</strong> ({org.city}). O sistema de Monitoramento da Frota é
            usado para gerir os veículos oficiais do município.
          </p>
        </section>

        <section>
          <h2>2. Quais dados coletamos</h2>
          <ul>
            <li>
              <strong>Localização do veículo oficial</strong> (latitude, longitude, velocidade, direção e horário), enviada
              pelo celular do motorista <strong>somente durante o turno</strong>, entre os toques em “Iniciar turno” e
              “Encerrar turno”.
            </li>
            <li>
              <strong>Cadastro do motorista</strong>: nome, matrícula e, opcionalmente, telefone funcional.
            </li>
            <li>
              <strong>Usuários da central</strong>: nome, e-mail funcional e registros de acesso (data, hora e endereço
              IP).
            </li>
          </ul>
          <p>
            O aplicativo <strong>não</strong> acessa contatos, fotos, mensagens ou outros dados do celular, e não coleta
            localização fora do turno.
          </p>
        </section>

        <section>
          <h2>3. Para que usamos</h2>
          <ul>
            <li>Acompanhar em tempo real a frota que presta serviços à população (saúde, coleta, transporte escolar etc.);</li>
            <li>Despachar o veículo mais próximo em ocorrências e emergências;</li>
            <li>Planejar rotas, controlar quilometragem e combustível e prestar contas do uso dos veículos públicos;</li>
            <li>Apurar ocorrências envolvendo veículos oficiais (acidentes, reclamações, uso indevido).</li>
          </ul>
          <p>
            Base legal: execução de políticas públicas e cumprimento de atribuições legais do Poder Público (Lei nº
            13.709/2018 — LGPD, art. 7º, incisos II e III, e art. 23).
          </p>
        </section>

        <section>
          <h2>4. Quem tem acesso</h2>
          <p>
            Apenas servidores autorizados da central de operações, com login individual. Toda consulta ao histórico de
            trajeto fica registrada em trilha de auditoria (quem consultou, quando e qual veículo). Os dados não são
            vendidos nem compartilhados com terceiros para fins comerciais.
          </p>
        </section>

        <section>
          <h2>5. Por quanto tempo guardamos</h2>
          <p>
            As posições dos veículos são apagadas automaticamente após <strong>{positionsDays} dias</strong>. Os
            registros de auditoria são mantidos pelo prazo necessário para fins de controle e prestação de contas.
          </p>
        </section>

        <section>
          <h2>6. Segurança</h2>
          <p>
            Comunicação criptografada (HTTPS), senhas armazenadas de forma irreversível, sessões com expiração, bloqueio
            após tentativas de acesso indevido e servidor dedicado ao município (os dados não se misturam com os de
            outras prefeituras).
          </p>
        </section>

        <section>
          <h2>7. Seus direitos</h2>
          <p>
            Como titular, você pode solicitar confirmação e acesso aos seus dados, correção de dados incorretos e
            informações sobre o uso, nos termos do art. 18 da LGPD.
            {org.privacyContact ? (
              <>
                {" "}
                Contato do encarregado de dados: <a href={`mailto:${org.privacyContact}`} className="text-blue-700 underline">{org.privacyContact}</a>.
              </>
            ) : (
              <> Procure o encarregado de dados (DPO) da prefeitura.</>
            )}
          </p>
        </section>
      </div>
    </main>
  );
}
