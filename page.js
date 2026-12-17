"use client";
import { useRef, useState } from "react";

const W = 720, H = 1280;

function splitChunks(text, max = 18) {
  const seg = new Intl.Segmenter("th", { granularity: "word" });
  const out = [];
  let cur = "";
  for (const { segment } of seg.segment(text)) {
    if ((cur + segment).length > max && cur.trim()) { out.push(cur.trim()); cur = ""; }
    cur += segment;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

const loadImage = (url) =>
  new Promise((res) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => res(null); // ถ้าภาพไม่มา ใช้พื้นหลังไล่สีแทน
    img.src = url;
  });

function draw(ctx, s, now) {
  const p = Math.min(1, Math.max(0, (now - s.start) / (s.end - s.start)));
  if (s.img) {
    const r = Math.max(W / s.img.width, H / s.img.height) * (1 + 0.12 * p);
    const w = s.img.width * r, h = s.img.height * r;
    ctx.drawImage(s.img, (W - w) / 2, (H - h) / 2, w, h);
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#1e1b4b"); g.addColorStop(1, "#000");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  const frac = Math.min(0.999, Math.max(0, (now - s.start) / s.dur));
  const total = s.chunks.join("").length;
  let acc = 0, text = s.chunks[s.chunks.length - 1];
  for (const c of s.chunks) { acc += c.length; if (frac * total < acc) { text = c; break; } }
  ctx.font = '700 54px "Noto Sans Thai", sans-serif';
  ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.lineWidth = 10; ctx.strokeStyle = "#000";
  ctx.strokeText(text, W / 2, H - 260);
  ctx.fillStyle = "#fff"; ctx.fillText(text, W / 2, H - 260);
}

function render(canvas, actx, buf, scenes) {
  return new Promise((resolve) => {
    const ctx = canvas.getContext("2d");
    const dest = actx.createMediaStreamDestination();
    const stream = new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...dest.stream.getAudioTracks()]);
    const mime = ["video/mp4;codecs=avc1", "video/webm;codecs=vp9,opus", "video/webm"].find((m) => MediaRecorder.isTypeSupported(m));
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_000_000 });
    const parts = [];
    rec.ondataavailable = (e) => parts.push(e.data);
    rec.onstop = () => resolve(new Blob(parts, { type: mime.split(";")[0] }));

    const begin = actx.currentTime + 0.3;
    const tl = scenes.map((s) => ({ ...s, start: begin + s.t0, end: begin + s.t0 + s.dur }));
    const src = actx.createBufferSource(); src.buffer = buf; src.connect(dest); src.start(begin);
    const endAt = begin + buf.duration + 0.3;
    rec.start();
    (function frame() {
      const now = actx.currentTime;
      draw(ctx, tl.find((x) => now < x.end) || tl[tl.length - 1], now);
      if (now < endAt) requestAnimationFrame(frame); else rec.stop();
    })();
  });
}

export default function Home() {
  const [topic, setTopic] = useState("");
  const [pass, setPass] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [video, setVideo] = useState(null);
  const canvasRef = useRef(null);

  async function post(url, body) {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "x-pass": pass }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error((await r.json()).error || "เกิดข้อผิดพลาด");
    return r;
  }

  async function run() {
    setBusy(true); setVideo(null);
    try {
      setStatus("1/3 กำลังเขียนสคริปต์...");
      const data = await (await post("/api/script", { topic })).json();
      setStatus("2/3 กำลังสร้างเสียงและภาพ (อาจใช้ 1-2 นาที)...");
      const actx = new AudioContext();
      const full = data.scenes.map((s) => s.narration).join(" ");
      const [buf, imgs] = await Promise.all([
        post("/api/tts", { text: full }).then((r) => r.arrayBuffer()).then((b) => actx.decodeAudioData(b)),
        Promise.all(data.scenes.map((s) => loadImage("/api/image?prompt=" + encodeURIComponent(s.image_prompt)))),
      ]);
      const lens = data.scenes.map((s) => s.narration.length);
      const sum = lens.reduce((a, b) => a + b, 0);
      let acc = 0;
      const scenes = data.scenes.map((s, i) => {
        const t0 = (acc / sum) * buf.duration;
        acc += lens[i];
        return { ...s, img: imgs[i], chunks: splitChunks(s.narration), t0, dur: (lens[i] / sum) * buf.duration };
      });
      await document.fonts.load('700 48px "Noto Sans Thai"', "ก");
      setStatus("3/3 กำลังเรนเดอร์วิดีโอ (อย่าสลับแท็บ)...");
      const blob = await render(canvasRef.current, actx, buf, scenes);
      setVideo({ url: URL.createObjectURL(blob), ext: blob.type.includes("mp4") ? "mp4" : "webm", title: data.title });
      setStatus("เสร็จแล้ว!");
    } catch (e) {
      setStatus("ผิดพลาด: " + e.message);
    }
    setBusy(false);
  }

  const input = { width: "100%", padding: 12, borderRadius: 8, border: "1px solid #333", background: "#16161d", color: "#fff", marginBottom: 10, boxSizing: "border-box", fontSize: 16 };
  return (
    <main style={{ maxWidth: 420, margin: "0 auto", padding: 20 }}>
      <h2>AI Story Maker</h2>
      <input style={input} placeholder="หัวข้อ เช่น เรื่องแปลกของหมู่บ้านร้าง" value={topic} onChange={(e) => setTopic(e.target.value)} />
      <input style={input} type="password" placeholder="รหัสผ่านแอป" value={pass} onChange={(e) => setPass(e.target.value)} />
      <button onClick={run} disabled={busy || !topic} style={{ ...input, background: "#fe2c55", border: 0, fontWeight: 700, opacity: busy || !topic ? 0.5 : 1 }}>
        {busy ? "กำลังทำงาน..." : "สร้างคลิป"}
      </button>
      <p>{status}</p>
      <canvas ref={canvasRef} width={W} height={H} style={{ width: "100%", borderRadius: 12, background: "#000", display: busy ? "block" : "none" }} />
      {video && (
        <>
          <video src={video.url} controls playsInline style={{ width: "100%", borderRadius: 12 }} />
          <a href={video.url} download={`story.${video.ext}`} style={{ display: "block", textAlign: "center", marginTop: 10, color: "#25f4ee" }}>ดาวน์โหลดวิดีโอ</a>
        </>
      )}
    </main>
  );
}
