# Echo Voice: setup

Hold the Echo's button, ask a question, let go. It answers out loud.

```
Echo --(your voice)--> echo-voice Worker --> Whisper (speech to text)
                                          --> Claude (answer)
Echo <--(link to audio)-- Worker --> Aura (text to speech)
```

Files:
- `worker/worker.js`: paste into Cloudflare. One file, no install.
- `firmware/echo-voice.yaml` + `firmware/echo_voice.h`: Echo firmware source.
- `firmware/build/echo-voice.factory.bin`: the built firmware (not in git; contains the device token).

## Part A: Cloudflare Worker

This is a **new** Worker. Don't touch the `texting` Worker.

1. dash.cloudflare.com → **Workers & Pages** → **Create** → **Create Worker** (Hello World / Start from scratch).
2. Name it exactly **`echo-voice`** → **Deploy**.
   The firmware calls `https://echo-voice.mikeysdetailingsnohomish.workers.dev`. If Cloudflare shows a different URL, stop and say so: the firmware has to be rebuilt.
3. **Edit code**. Delete everything in the editor, paste all of `worker/worker.js`, then click **Deploy**.
4. Worker → **Settings** → **Bindings** → **Add binding** → **Workers AI** → variable name **`AI`** → **Add binding**.
5. Worker → **Settings** → **Variables and Secrets** → **Add**:
   - Type **Secret**, name **`ANTHROPIC_API_KEY`**, value = your Claude key → **Deploy**
   - Type **Secret**, name **`DEVICE_TOKEN`**, value = the device token Claude gave you in chat → **Deploy**
   - Only if `/test` says the key "is not scoped to a workspace": type **Text**, name **`ANTHROPIC_WORKSPACE_ID`**,
     value = the workspace ID from console.anthropic.com → Settings → Workspaces (starts with `wrkspc_`) → **Deploy**

### Test in a browser (before touching the Echo)
1. Open `https://echo-voice.mikeysdetailingsnohomish.workers.dev`. It should say **`echo-voice OK`**.
2. Open `https://echo-voice.mikeysdetailingsnohomish.workers.dev/test?k=DEVICE_TOKEN&q=What is the capital of France`
   (put your token in place of `DEVICE_TOKEN`). You should see JSON with an `answer`.
3. Copy the `listen` link from that JSON into a new tab. You should **hear** the answer.

| You see | Meaning |
|---|---|
| `Unauthorized` | `DEVICE_TOKEN` missing or doesn't match the `k=` value |
| answer says "key isn't set up" / "key was rejected" | `ANTHROPIC_API_KEY` missing or wrong |
| "out of credit" | Add credit in console.anthropic.com → Billing |
| `Error: ... AI ...` on the listen link | The `AI` binding is missing or named differently |

## Part B: Install the firmware on the Echo

1. Download `echo-voice.factory.bin` (Claude sent it in chat).
2. Plug in the Echo → Chrome/Edge → **web.esphome.io** → **Connect** → pick the device.
3. **Install** → choose `echo-voice.factory.bin` → **Install**. Wait for it to finish (about 1–2 minutes).
4. When it offers **Configure Wi-Fi**, pick your home Wi-Fi and type the password **in that browser box**.
   - The Echo only works on **2.4 GHz** Wi-Fi. iPhone hotspot: turn on **Maximize Compatibility**.
   - If the box doesn't appear: the LED pulses purple. On your phone, join the Wi-Fi network **Echo Voice Setup**; a page opens where you pick your Wi-Fi.

### Using it
| LED | Meaning |
|---|---|
| purple pulse | no Wi-Fi |
| off | ready |
| blue | listening (keep holding) |
| orange | memory full: let go now |
| yellow pulse | thinking (about 3–8 seconds) |
| green | talking |
| red flash | something failed: see "Logs" |

Press the button while it's talking to cut it off and ask something new.

### Moving between home / shop / hotspot
It remembers **one** Wi-Fi. Somewhere new, wait for the purple pulse (about 90 seconds) and use **Echo Voice Setup** from your phone to pick the local Wi-Fi.

### Logs (for troubleshooting)
- Echo side: web.esphome.io → Connect → **Logs**. Look for `Uploading X s of audio` and any red lines.
- Worker side: Cloudflare → `echo-voice` → **Logs** (live). Shows what it heard (`heard:`) and what it answered (`reply:`).

### Tuning
- Distorted / too loud / too quiet voice → in Cloudflare add a **Text** variable `SPEAKER_LEVEL` (0.05–1, default 0.35). Lower = cleaner. No reflash needed.
- Mishears you / too quiet → raise `mic_gain` in `echo-voice.yaml` (then rebuild).
- Different voice → change `VOICE` in `worker.js` (angus, asteria, arcas, orion, orpheus, athena, luna, zeus, perseus, helios, hera, stella).
- Cheaper answers → change `MODEL` in `worker.js` to `claude-haiku-5-5`.

## Rebuilding the firmware (for Claude / developers)
```bash
pip install esphome   # Python 3.12
cd echo-voice/firmware
cp secrets.example.yaml secrets.yaml   # fill in worker_url and device_token
esphome compile echo-voice.yaml
# output: .esphome/build/echo-voice/build/firmware.factory.bin
```
