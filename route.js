import { EdgeTTS } from "edge-tts-universal";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req) {
  if (process.env.APP_PASSWORD && req.headers.get("x-pass") !== process.env.APP_PASSWORD)
    return Response.json({ error: "รหัสผ่านไม่ถูกต้อง" }, { status: 401 });
  const { text } = await req.json();
  try {
    const tts = new EdgeTTS(text, "th-TH-PremwadeeNeural", { rate: "+5%" });
    const result = await tts.synthesize();
    const audio = Buffer.from(await result.audio.arrayBuffer());
    return new Response(new Uint8Array(audio), { headers: { "Content-Type": "audio/mpeg" } });
  } catch (e) {
    return Response.json({ error: "สร้างเสียงไม่สำเร็จ: " + (e.message || "ลองใหม่อีกครั้ง") }, { status: 500 });
  }
}
