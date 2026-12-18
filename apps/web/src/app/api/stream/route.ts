import { bus, type LivePosition, type VehicleStatus } from "@/lib/bus";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Server-Sent Events: o painel recebe cada nova posição em tempo real.
export async function GET(req: Request) {
  if (!(await getCurrentUser())) return new Response("não autenticado", { status: 401 });

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      const send = (event: string, data: unknown) =>
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));

      const onPosition = (p: LivePosition) => send("position", p);
      const onStatus = (st: VehicleStatus) => send("status", st);
      bus.on("position", onPosition);
      bus.on("status", onStatus);

      // keep-alive para proxies não derrubarem a conexão
      const ping = setInterval(() => controller.enqueue(encoder.encode(": ping\n\n")), 20000);

      req.signal.addEventListener("abort", () => {
        clearInterval(ping);
        bus.off("position", onPosition);
        bus.off("status", onStatus);
        controller.close();
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
