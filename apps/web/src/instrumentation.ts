// Roda uma vez quando o servidor sobe. Agenda a limpeza diária de dados antigos
// (retenção LGPD) sem precisar de cron externo.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.DISABLE_RETENTION_JOB === "1") return;

  const { runRetention } = await import("./lib/retention");
  const run = () =>
    runRetention()
      .then((r) => console.log("[retenção] limpeza concluída", JSON.stringify(r)))
      .catch((e) => console.error("[retenção] falhou", e));

  // 1 min depois de subir (banco pronto) e depois a cada 24h.
  setTimeout(run, 60_000);
  setInterval(run, 24 * 60 * 60 * 1000);
}
