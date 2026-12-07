import { lanzarTanda } from "@/lib/elevenlabs-llamadas";

// Cron de Vercel, lunes a viernes a las 8:00 a. m. de Colombia (13:00 UTC):
// arma la tanda del día y ElevenLabs la empieza a las 9:00. Los festivos los
// descarta lanzarTanda().
//
// A diferencia del resumen diario, aquí el secreto es obligatorio: sin él,
// cualquiera que conozca la ruta podría poner a llamar al agente (y a gastar
// minutos) cuando quisiera.

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secreto = process.env.CRON_SECRET;
  if (!secreto || request.headers.get("authorization") !== `Bearer ${secreto}`) {
    return new Response("No autorizado", { status: 401 });
  }
  const r = await lanzarTanda({ manual: false });
  console.log("[llamadas] tanda del cron:", r.mensaje);
  // Apagadas o sin configurar no es una falla: 200 para que Vercel no lo
  // marque como cron roto todos los días. El mensaje queda en los logs.
  return Response.json(r);
}
