// Push-to-talk recorder and uploader for the M5Stack ATOM Echo.
//
// While the button is held, mic audio is boosted, squeezed to 8-bit mu-law and kept in
// small RAM blocks. On release, a background task wraps it in a WAV header,
// base64-encodes it on the fly (so the Worker does no heavy work), POSTs it to the
// Worker's /ask, and reads back a /say link for the media player to play.
#pragma once

#include <atomic>
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>

#include "esp_crt_bundle.h"
#include "esp_heap_caps.h"
#include "esp_http_client.h"
#include "esp_log.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

#include "esphome/components/microphone/microphone.h"

namespace echo_voice {

static const char *const TAG = "echo_voice";

// States the YAML loop watches.
enum State : int { IDLE = 0, RECORDING, UPLOADING, READY, FAILED };

static constexpr size_t BLOCK = 4096;           // bytes per RAM block (0.25 s of audio)
static constexpr size_t MAX_BYTES = 16000 * 12; // 12 seconds max
static constexpr size_t KEEP_FREE = 60 * 1024;  // leave this much RAM for Wi-Fi/TLS

static std::vector<uint8_t *> blocks;
static size_t total_bytes = 0;
static std::atomic<bool> recording{false};
static std::atomic<int> state{IDLE};
static std::atomic<bool> hit_limit{false};
static std::string play_url;   // written by upload task before state=READY
static std::string error_text; // written by upload task before state=FAILED
static std::string cfg_url, cfg_token;
static float cfg_gain = 4.0f;

// ---------- mu-law (G.711) ----------
static inline uint8_t mulaw_encode(int16_t pcm) {
  const int BIAS = 0x84, CLIP = 32635;
  int s = pcm;
  int sign = (s >> 8) & 0x80;
  if (sign) s = -s;
  if (s > CLIP) s = CLIP;
  s += BIAS;
  int exponent = 7;
  for (int mask = 0x4000; (s & mask) == 0 && exponent > 0; exponent--, mask >>= 1) {
  }
  int mantissa = (s >> (exponent + 3)) & 0x0F;
  return ~(sign | (exponent << 4) | mantissa) & 0xFF;
}

static void free_blocks() {
  for (auto *b : blocks) free(b);
  blocks.clear();
  total_bytes = 0;
}

// ---------- microphone callback (runs on the mic task) ----------
static void on_audio(const esphome::microphone::AudioCapture &cap) {
  if (!recording.load()) return;
  const auto &info = cap.stream_info;
  const int bytes_per = info.get_bits_per_sample() / 8;
  const int channels = info.get_channels() ? info.get_channels() : 1;
  if (bytes_per != 2 && bytes_per != 4) return;
  const size_t frame = (size_t) bytes_per * channels;
  const uint8_t *p = cap.data.data();
  const size_t frames = cap.data.size() / frame;

  for (size_t i = 0; i < frames; i++, p += frame) {
    if (total_bytes >= MAX_BYTES) {
      hit_limit = true;
      return;
    }
    if (total_bytes % BLOCK == 0) {
      if (heap_caps_get_free_size(MALLOC_CAP_8BIT) < KEEP_FREE + BLOCK) {
        hit_limit = true;
        return;
      }
      auto *b = (uint8_t *) malloc(BLOCK);
      if (b == nullptr) {
        hit_limit = true;
        return;
      }
      blocks.push_back(b);
    }
    int32_t s;
    if (bytes_per == 2) {
      s = (int16_t) (p[0] | (p[1] << 8));
    } else {
      s = (int16_t) (p[2] | (p[3] << 8));  // top 16 bits of a 32-bit sample
    }
    float v = s * cfg_gain;
    if (v > 32767.f) v = 32767.f;
    if (v < -32768.f) v = -32768.f;
    blocks.back()[total_bytes % BLOCK] = mulaw_encode((int16_t) v);
    total_bytes++;
  }
}

// ---------- base64 streaming writer ----------
struct B64Writer {
  esp_http_client_handle_t client;
  uint8_t carry[3];
  int carry_n = 0;
  char out[1024];
  int out_n = 0;
  bool ok = true;

  void flush() {
    if (out_n > 0 && ok) {
      int w = esp_http_client_write(client, out, out_n);
      if (w != out_n) ok = false;
    }
    out_n = 0;
  }
  void emit3(const uint8_t *in, int n) {
    static const char *T = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    uint32_t v = (in[0] << 16) | ((n > 1 ? in[1] : 0) << 8) | (n > 2 ? in[2] : 0);
    out[out_n++] = T[(v >> 18) & 63];
    out[out_n++] = T[(v >> 12) & 63];
    out[out_n++] = n > 1 ? T[(v >> 6) & 63] : '=';
    out[out_n++] = n > 2 ? T[v & 63] : '=';
    if (out_n >= (int) sizeof(out) - 4) flush();
  }
  void write(const uint8_t *data, size_t len) {
    for (size_t i = 0; i < len; i++) {
      carry[carry_n++] = data[i];
      if (carry_n == 3) {
        emit3(carry, 3);
        carry_n = 0;
      }
    }
  }
  void finish() {
    if (carry_n > 0) emit3(carry, carry_n);
    carry_n = 0;
    flush();
  }
};

static size_t b64_len(size_t n) { return ((n + 2) / 3) * 4; }

static void wav_header(uint8_t *h, uint32_t data_len) {
  auto put32 = [&](int pos, uint32_t v) {
    h[pos] = v & 0xFF;
    h[pos + 1] = (v >> 8) & 0xFF;
    h[pos + 2] = (v >> 16) & 0xFF;
    h[pos + 3] = (v >> 24) & 0xFF;
  };
  auto put16 = [&](int pos, uint16_t v) {
    h[pos] = v & 0xFF;
    h[pos + 1] = (v >> 8) & 0xFF;
  };
  memcpy(h, "RIFF", 4);
  put32(4, 36 + data_len);
  memcpy(h + 8, "WAVEfmt ", 8);
  put32(16, 16);
  put16(20, 7);  // mu-law
  put16(22, 1);  // mono
  put32(24, 16000);
  put32(28, 16000);
  put16(32, 1);
  put16(34, 8);
  memcpy(h + 36, "data", 4);
  put32(40, data_len);
}

static void fail(const char *why) {
  error_text = why;
  ESP_LOGE(TAG, "%s", why);
  state = FAILED;
}

// ---------- upload task ----------
static void upload_task(void *) {
  const uint32_t n = total_bytes;
  ESP_LOGI(TAG, "Uploading %.1f s of audio (free RAM %u)", n / 16000.0f,
           (unsigned) heap_caps_get_free_size(MALLOC_CAP_8BIT));

  esp_http_client_config_t cfg = {};
  std::string url = cfg_url + "/ask";
  cfg.url = url.c_str();
  cfg.method = HTTP_METHOD_POST;
  cfg.timeout_ms = 30000;
  cfg.crt_bundle_attach = esp_crt_bundle_attach;
  cfg.buffer_size = 1024;
  cfg.buffer_size_tx = 1024;

  esp_http_client_handle_t client = esp_http_client_init(&cfg);
  if (client == nullptr) {
    free_blocks();
    fail("HTTP client init failed");
    vTaskDelete(nullptr);
    return;
  }
  esp_http_client_set_header(client, "Content-Type", "text/plain");
  esp_http_client_set_header(client, "X-Token", cfg_token.c_str());

  const int body_len = b64_len(44 + n);
  esp_err_t err = esp_http_client_open(client, body_len);
  if (err != ESP_OK) {
    esp_http_client_cleanup(client);
    free_blocks();
    fail("Could not connect to the Worker (check Wi-Fi / URL)");
    vTaskDelete(nullptr);
    return;
  }

  B64Writer w;
  w.client = client;
  uint8_t header[44];
  wav_header(header, n);
  w.write(header, sizeof(header));
  for (size_t i = 0; i < blocks.size() && w.ok; i++) {
    size_t len = (i == blocks.size() - 1) ? (n - i * BLOCK) : BLOCK;
    w.write(blocks[i], len);
  }
  w.finish();
  free_blocks();  // give RAM back before the reply comes in

  if (!w.ok) {
    esp_http_client_cleanup(client);
    fail("Upload interrupted");
    vTaskDelete(nullptr);
    return;
  }

  esp_http_client_fetch_headers(client);
  const int status = esp_http_client_get_status_code(client);
  std::string body;
  char buf[256];
  int r;
  while ((r = esp_http_client_read(client, buf, sizeof(buf))) > 0 && body.size() < 4096) body.append(buf, r);
  esp_http_client_close(client);
  esp_http_client_cleanup(client);

  while (!body.empty() && (body.back() == '\n' || body.back() == '\r' || body.back() == ' ')) body.pop_back();

  if (status != 200 || body.rfind("http", 0) != 0) {
    ESP_LOGE(TAG, "Worker answered %d: %s", status, body.c_str());
    fail(status == 401 ? "Worker rejected the device token" : "Worker returned an error");
    vTaskDelete(nullptr);
    return;
  }
  ESP_LOGI(TAG, "Reply link: %s", body.c_str());
  play_url = body;
  state = READY;
  vTaskDelete(nullptr);
}

// ---------- functions called from YAML ----------
inline void setup(esphome::microphone::Microphone *mic, const std::string &url, const std::string &token,
                  float gain) {
  cfg_url = url;
  while (!cfg_url.empty() && cfg_url.back() == '/') cfg_url.pop_back();
  cfg_token = token;
  cfg_gain = gain;
  mic->add_data_callback(on_audio);
}

inline bool start_recording() {
  int s = state.load();
  if (s == UPLOADING) return false;
  free_blocks();
  hit_limit = false;
  recording = true;
  state = RECORDING;
  return true;
}

inline void stop_recording() { recording = false; }

// Call after the mic has stopped. Returns false if there was too little audio.
inline bool send() {
  if (state.load() != RECORDING) return false;
  if (total_bytes < 16000 * 0.3) {
    ESP_LOGW(TAG, "Too short (%u bytes), ignoring", (unsigned) total_bytes);
    free_blocks();
    state = IDLE;
    return false;
  }
  state = UPLOADING;
  if (xTaskCreate(upload_task, "echo_upload", 8192, nullptr, 5, nullptr) != pdPASS) {
    free_blocks();
    fail("Could not start upload task (low RAM)");
    return false;
  }
  return true;
}

inline int get_state() { return state.load(); }
inline bool limit_reached() { return hit_limit.load(); }
inline std::string take_url() {
  state = IDLE;
  return play_url;
}
inline void clear_error() { state = IDLE; }

}  // namespace echo_voice
