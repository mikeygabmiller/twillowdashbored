// echo-voice: the brain behind the push-to-talk Echo.
//
//   POST /ask   Echo uploads what you said (16 kHz mu-law WAV, base64). Steps:
//               speech -> text (Workers AI Whisper) -> Claude -> returns a /say link.
//   GET  /say   Turns text into a 16 kHz WAV (Workers AI Aura). The Echo plays this.
//   GET  /test  Browser test of the Claude key:  /test?k=TOKEN&q=your question
//   GET  /      Health check: returns "echo-voice OK".
//
// Settings in Cloudflare (Worker -> Settings):
//   Secret ANTHROPIC_API_KEY  your Claude key
//   Secret DEVICE_TOKEN       shared password between the Echo and this Worker
//   Text   ANTHROPIC_WORKSPACE_ID  only if your key isn't tied to a workspace (starts with wrkspc_)
//   Text   SPEAKER_LEVEL      optional, 0.05 to 1 (default 0.35). Lower = quieter, less distortion.
//   Binding AI                Workers AI (variable name must be exactly AI)

const MODEL = "claude-opus-5-5"; // cheaper option: "claude-haiku-5-5"
const VOICE = "luna"; // Aura voices: angus asteria arcas orion orpheus athena luna zeus perseus helios hera stella
const RATE = 16000; // must match the Echo firmware
const MAX_SAY_CHARS = 900;

let lastClaudeError = null; // shown by /test to help troubleshoot

const SYSTEM = `You are a voice assistant inside a small speaker. Your words are read aloud by text-to-speech.
- Answer in one to three short sentences unless the person asks for more detail.
- Speak plainly. No markdown, lists, emoji, links, or symbols. Write numbers and units the way you'd say them.
- If the question is unclear or the transcript looks garbled, say so briefly and ask them to repeat.
- If you don't know something current (news, prices, today's weather), say you can't look that up.`;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname === "/") return text("echo-voice OK");
      if (url.pathname === "/say" && request.method === "GET") return await say(url, env);
      if (url.pathname === "/ask" && request.method === "POST") return await ask(request, url, env);
      if (url.pathname === "/test" && request.method === "GET") return await test(url, env);
      return text("Not found", 404);
    } catch (err) {
      console.error("echo-voice error:", err && err.stack ? err.stack : err);
      return text("Error: " + (err && err.message ? err.message : String(err)), 500);
    }
  },
};

// ---------- routes ----------

async function ask(request, url, env) {
  if (!tokenOk(request.headers.get("X-Token"), env)) return text("Unauthorized", 401);

  // The Echo sends a mu-law WAV that it already base64-encoded, so this Worker
  // passes it straight to Whisper and stays under the free plan's CPU limit.
  const b64 = (await request.text()).trim();
  const seconds = Math.max(0, (b64.length * 3) / 4 - 44) / RATE;
  console.log(`ask: ${b64.length} chars of base64 audio (${seconds.toFixed(1)} s)`);

  let reply;
  if (seconds < 0.3) {
    reply = "I didn't hear anything. Hold the button the whole time you talk.";
  } else {
    const heard = await transcribe(b64, env);
    console.log("heard:", JSON.stringify(heard));
    reply = heard.length < 2
      ? "Sorry, I didn't catch that. Hold the button and try again."
      : await askClaude(heard, env);
  }
  console.log("reply:", JSON.stringify(reply));
  return text(sayUrl(url.origin, env, reply));
}

async function say(url, env) {
  if (!tokenOk(url.searchParams.get("k"), env)) return text("Unauthorized", 401);
  const words = (url.searchParams.get("t") || "").slice(0, MAX_SAY_CHARS).trim();
  if (!words) return text("Missing t", 400);

  const result = await env.AI.run("@cf/deepgram/aura-1", {
    text: words,
    speaker: VOICE,
    encoding: "linear16",
    container: "wav",
    sample_rate: RATE,
  });
  const audio = await toBytes(result);
  const pcm = pcmFromWav(audio);
  if (!pcm) {
    console.error(`say: unexpected TTS format, first bytes ${hex(audio.slice(0, 8))}`);
    return text("TTS returned an unexpected audio format", 502);
  }
  normalize(pcm, speakerLevel(env));
  const wav = pcm16Wav(pcm, RATE);
  return new Response(wav, {
    headers: { "Content-Type": "audio/wav", "Content-Length": String(wav.length), "Cache-Control": "no-store" },
  });
}

async function test(url, env) {
  if (!tokenOk(url.searchParams.get("k"), env)) return text("Unauthorized", 401);
  const q = (url.searchParams.get("q") || "Say hello in one short sentence.").slice(0, 500);
  lastClaudeError = null;
  const answer = await askClaude(q, env);
  const out = { question: q, answer, listen: sayUrl(url.origin, env, answer) };
  if (lastClaudeError) out.claude_error = lastClaudeError;
  return Response.json(out);
}

// ---------- AI calls ----------

async function transcribe(b64Wav, env) {
  const opts = { language: "en", vad_filter: true, condition_on_previous_text: false };
  let res;
  try {
    res = await env.AI.run("@cf/openai/whisper-large-v3-turbo", { audio: b64Wav, ...opts });
  } catch (err) {
    // Backup plan if Whisper won't read mu-law: convert to 16-bit here (uses more CPU).
    console.warn("whisper rejected mu-law, converting:", err && err.message);
    const bytes = fromBase64(b64Wav);
    const pcm = mulawDecode(bytes.subarray(44));
    normalize(pcm, 0.7);
    res = await env.AI.run("@cf/openai/whisper-large-v3-turbo", { audio: base64(pcm16Wav(pcm, RATE)), ...opts });
  }
  const t = (res && (res.text ?? (res.transcription_info && res.transcription_info.text))) || "";
  return t.trim();
}

async function askClaude(question, env) {
  if (!env.ANTHROPIC_API_KEY) return "My Claude key isn't set up yet.";
  const headers = {
    "content-type": "application/json",
    "x-api-key": env.ANTHROPIC_API_KEY.trim(),
    "anthropic-version": "2026-10-21",
    "anthropic-beta": "server-side-fallback-2026-07-01",
  };
  // Keys that aren't tied to a workspace must say which workspace to bill.
  if (env.ANTHROPIC_WORKSPACE_ID) headers["anthropic-workspace-id"] = env.ANTHROPIC_WORKSPACE_ID.trim();
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 2000,
      fallbacks: "default", // if the main model declines, the API retries on a fallback model
      output_config: { effort: "low" }, // quick answers; thinking stays minimal
      system: SYSTEM,
      messages: [{ role: "user", content: question }],
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const why = (data.error && data.error.message) || "";
    console.error("claude error:", res.status, why);
    lastClaudeError = { status: res.status, type: data.error && data.error.type, message: why };
    if (res.status === 401) return "My Claude key was rejected. Check the key in Cloudflare.";
    if (res.status === 429 || res.status === 529) return "Claude is busy right now. Try again in a minute.";
    if (/credit/i.test(why)) return "The Claude account is out of credit.";
    if (/workspace/i.test(why)) return "My Claude key needs a workspace ID. Check the Cloudflare settings.";
    return "I couldn't reach Claude just now. Try again.";
  }
  if (data.stop_reason === "refusal") return "Sorry, I can't help with that one.";
  const out = (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join(" ").trim();
  return out || "Sorry, I came up empty on that. Try asking another way.";
}

// ---------- helpers ----------

function tokenOk(given, env) {
  return Boolean(env.DEVICE_TOKEN) && given === env.DEVICE_TOKEN;
}

function sayUrl(origin, env, words) {
  const clean = speakable(words).slice(0, MAX_SAY_CHARS);
  return `${origin}/say?k=${encodeURIComponent(env.DEVICE_TOKEN)}&t=${encodeURIComponent(clean)}`;
}

// Strip things TTS reads badly if Claude slips them in anyway.
function speakable(s) {
  return s.replace(/[*_#`>]/g, "").replace(/\s+/g, " ").trim();
}

function text(body, status = 200) {
  return new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });
}

async function toBytes(result) {
  if (result instanceof Uint8Array) return result;
  if (result instanceof ArrayBuffer) return new Uint8Array(result);
  if (result instanceof ReadableStream) return new Uint8Array(await new Response(result).arrayBuffer());
  if (result instanceof Response) return new Uint8Array(await result.arrayBuffer());
  if (result && typeof result.audio === "string") return fromBase64(result.audio);
  throw new Error("Unknown TTS result type");
}

// Returns Int16Array of the samples inside a WAV (or raw PCM if no header). null if it's not 16-bit PCM.
function pcmFromWav(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (ascii(bytes, 0, 4) !== "RIFF") {
    if (ascii(bytes, 0, 3) === "ID3" || bytes[0] === 0xff || ascii(bytes, 0, 4) === "OggS") return null;
    return new Int16Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + (bytes.byteLength & ~1)));
  }
  let pos = 12;
  let bits = 16;
  while (pos + 8 <= bytes.length) {
    const id = ascii(bytes, pos, 4);
    let size = dv.getUint32(pos + 4, true);
    if (id === "fmt ") bits = dv.getUint16(pos + 22, true);
    if (id === "data") {
      if (bits !== 16) return null;
      const start = pos + 8;
      // Streamed WAVs can carry a placeholder size; use what's actually there.
      if (size === 0 || size === 0xffffffff || start + size > bytes.length) size = bytes.length - start;
      size &= ~1;
      return new Int16Array(bytes.buffer.slice(bytes.byteOffset + start, bytes.byteOffset + start + size));
    }
    pos += 8 + size + (size & 1);
  }
  return null;
}

// The Echo's tiny speaker distorts when driven hard, so the voice is set to a fixed, modest level.
function speakerLevel(env) {
  const v = parseFloat(env.SPEAKER_LEVEL);
  return Number.isFinite(v) ? Math.min(1, Math.max(0.05, v)) : 0.35;
}

// Scales audio so its loudest point hits `target` (0..1 of full scale). Turns loud audio down too.
function normalize(pcm, target) {
  let peak = 1;
  for (let i = 0; i < pcm.length; i++) {
    const a = Math.abs(pcm[i]);
    if (a > peak) peak = a;
  }
  const gain = Math.min((32767 * target) / peak, 8);
  if (Math.abs(gain - 1) < 0.01) return;
  for (let i = 0; i < pcm.length; i++) pcm[i] = Math.round(pcm[i] * gain);
}

function pcm16Wav(pcm, rate) {
  const dataLen = pcm.length * 2;
  const out = new Uint8Array(44 + dataLen);
  const dv = new DataView(out.buffer);
  wavHeader(dv, { format: 1, rate, bits: 16, dataLen });
  out.set(new Uint8Array(pcm.buffer, pcm.byteOffset, dataLen), 44);
  return out;
}

// Backup path only: expand 8-bit mu-law to 16-bit samples.
const MULAW_TABLE = (() => {
  const t = new Int16Array(256);
  for (let i = 0; i < 256; i++) {
    const u = ~i & 0xff;
    const exp = (u >> 4) & 7;
    const mag = (((u & 0x0f) << 3) + 0x84) << exp;
    t[i] = u & 0x80 ? 0x84 - mag : mag - 0x84;
  }
  return t;
})();

function mulawDecode(bytes) {
  const out = new Int16Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) out[i] = MULAW_TABLE[bytes[i]];
  return out;
}

function wavHeader(dv, { format, rate, bits, dataLen }) {
  const blockAlign = bits / 8;
  writeAscii(dv, 0, "RIFF");
  dv.setUint32(4, 36 + dataLen, true);
  writeAscii(dv, 8, "WAVE");
  writeAscii(dv, 12, "fmt ");
  dv.setUint32(16, 16, true);
  dv.setUint16(20, format, true);
  dv.setUint16(22, 1, true); // mono
  dv.setUint32(24, rate, true);
  dv.setUint32(28, rate * blockAlign, true);
  dv.setUint16(32, blockAlign, true);
  dv.setUint16(34, bits, true);
  writeAscii(dv, 36, "data");
  dv.setUint32(40, dataLen, true);
}

function ascii(bytes, start, len) {
  return String.fromCharCode(...bytes.subarray(start, start + len));
}

function writeAscii(dv, pos, s) {
  for (let i = 0; i < s.length; i++) dv.setUint8(pos + i, s.charCodeAt(i));
}

function hex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(" ");
}

function base64(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function fromBase64(s) {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
