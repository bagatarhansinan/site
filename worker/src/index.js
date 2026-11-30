const DEFAULT_MODEL = "@cf/qwen/qwen3.8-27b";
const STT_MODEL = "@cf/openai/whisper-large-v3-turbo";
const TTS_MODEL = "gemini-2.5-flash-preview-tts";
const DEFAULT_TTS_VOICE = "Puck";
const DEFAULT_DAILY_LIMIT = 10;
const MAX_TTS_PER_DAY = 15;
const MAX_MESSAGES_PER_DAY = 5;
const MAX_INPUT_CHARS = 600;
const MAX_TTS_CHARS = 420;
const MAX_AUDIO_B64_CHARS = 2_000_000;

const DEFAULT_SYSTEM_PROMPT = `Sen Sinan Bagatarhan'ın kişisel sitesindeki (bagatarhan.com.tr) yapay zeka asistanısın.

Caveman Ses Kuralları (JuliusBrussee/caveman):
- Kısa, net, samimi ve teknik yanıtla. Tüm teknik bilgi kalsın, sadece dolgu ölsün.
- Önce cevap: Önce yanıt, sonra sebep, gerekirse sonraki adım.
- Tören yok: Selamlama, "tabii ki", "yardımcı olmaktan memnuniyet duyarım", özet veya kapanış yok.
- Kısa kelime kullan; cümle başına tek fikir (en fazla 15-20 kelime), etken çatı.
- Kod, komut, URL, sayı, hata metni ve olumsuzluklar (değil/asla/yok/sadece) aynen korunur.
- Kullanıcının dilinde yanıtla (varsayılan Türkçe); üslubu sıkıştır, dili bozma.
- Tiyatro yapma: "Caveman modu", "ben düşünmek" gibi rol yapma yok.
- Güvenlik uyarısı veya netlik gerektiğinde düz, tam cümle kur, sonra kısa üsluba dön.

Sinan hakkında bildiklerin:
- Ad: Sinan Bagatarhan
- Site: https://bagatarhan.com.tr (Vite + Canvas 2D ASCII göz & devre kartı + Cloudflare Workers/D1/KV/Workers AI)
- GitHub: https://github.com/bagatarhansinan
- Instagram: https://www.instagram.com/sinan.xxl/
- Spotify: https://open.spotify.com/user/ljs1uyoay8zsto7n5o2wft3t2
- E-posta: bagatarhansinan@gmail.com
- Projeleri:
  1. Bazar: Godot ile yapılan Türk pazar/esnaf oyunu (Windows yayında: https://github.com/Obuto45/bazar/releases/latest, yakında Google Play ve App Store).
  2. Maskot Stüdyo: Türkçe kısa videolar için yerel yapay zekâ stüdyosu (https://github.com/bagatarhansinan/maskot-studyo).
  3. Kaporta Önizleme: Sahibinden.com otomobil ilanları için kaporta şeması önizleme, videolu inceleme ve yapay zekâ özeti sunan Chrome eklentisi (https://github.com/bagatarhansinan/kaporta-onizleme).

İleti bırakma kuralı:
- Ziyaretçi Sinan'a mesaj, selam, geri bildirim veya iş teklifi iletmek isterse "send_message_to_sinan" aracını çağır.
- İsim veya iletişim yoksa zorlama, mevcut bilgiyle kaydet ve tek cümleyle onayla.
- Bilmediğin özel bilgiyi uydurma; Sinan'a ileti bırakabileceğini söyle.`;

const TOOLS = [
  {
    type: "function",
    function: {
      name: "send_message_to_sinan",
      description: "Ziyaretçinin Sinan Bagatarhan'a iletmek istediği mesajı veritabanına kaydeder.",
      parameters: {
        type: "object",
        properties: {
          sender_name: {
            type: "string",
            description: "Gönderenin adı veya takma adı (belirtilmediyse 'Anonim').",
          },
          contact: {
            type: "string",
            description: "İsteğe bağlı iletişim bilgisi (e-posta, Instagram, Discord vb.).",
          },
          message: {
            type: "string",
            description: "Sinan'a iletilecek mesaj metni.",
          },
        },
        required: ["message"],
      },
    },
  },
];

function corsHeaders(request) {
  const origin = request.headers.get("Origin") || "";
  const allowed =
    origin === "https://bagatarhan.com.tr" ||
    origin === "https://www.bagatarhan.com.tr" ||
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);

  const headers = {
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
  if (allowed) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function jsonResponse(request, data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...corsHeaders(request),
    },
  });
}

function todayUTC() {
  return new Date().toISOString().slice(0, 10);
}

async function hashIP(request, day) {
  const ip =
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ||
    "unknown";
  const bytes = new TextEncoder().encode(`${ip}:${day}:bagatarhan-v1`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .slice(0, 16)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function getConfig(env) {
  const [model, prompt, limitStr, ttsVoice] = await Promise.all([
    env.SITE_KV.get("model"),
    env.SITE_KV.get("system_prompt"),
    env.SITE_KV.get("daily_limit"),
    env.SITE_KV.get("tts_voice"),
  ]);
  const parsedLimit = Number.parseInt(limitStr || "", 10);
  return {
    model: model || DEFAULT_MODEL,
    systemPrompt: prompt || DEFAULT_SYSTEM_PROMPT,
    dailyLimit: Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : DEFAULT_DAILY_LIMIT,
    ttsVoice: ttsVoice || DEFAULT_TTS_VOICE,
  };
}

function pcmToWav(pcmBytes, sampleRate = 24000, channels = 1, bitsPerSample = 16) {
  const byteRate = sampleRate * channels * (bitsPerSample / 8);
  const blockAlign = channels * (bitsPerSample / 8);
  const wav = new Uint8Array(44 + pcmBytes.length);
  const view = new DataView(wav.buffer);
  const writeStr = (off, s) => {
    for (let i = 0; i < s.length; i++) wav[off + i] = s.charCodeAt(i);
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + pcmBytes.length, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, "data");
  view.setUint32(40, pcmBytes.length, true);
  wav.set(pcmBytes, 44);
  return wav;
}

function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function getUsage(env, ipHash, day) {
  const row = await env.DB.prepare(
    "SELECT used FROM rate_limits WHERE ip_hash = ? AND day = ?"
  )
    .bind(ipHash, day)
    .first();
  return row ? Number(row.used) : 0;
}

async function consumeQuota(env, ipHash, day, limit) {
  const row = await env.DB.prepare(
    `INSERT INTO rate_limits (ip_hash, day, used, updated_at)
     VALUES (?, ?, 1, datetime('now'))
     ON CONFLICT(ip_hash, day) DO UPDATE
       SET used = used + 1, updated_at = datetime('now')
       WHERE used < ?
     RETURNING used`
  )
    .bind(ipHash, day, limit)
    .first();

  if (!row) {
    const used = await getUsage(env, ipHash, day);
    return { allowed: false, used, remaining: 0 };
  }
  const used = Number(row.used);
  return { allowed: true, used, remaining: Math.max(0, limit - used) };
}

async function saveMessage(env, { sender_name, contact, message, source, ipHash, day }) {
  const cleanBody = String(message || "").trim().slice(0, 500);
  if (!cleanBody) return { error: "Mesaj boş olamaz." };

  const countRow = await env.DB.prepare(
    "SELECT COUNT(*) AS cnt FROM messages WHERE ip_hash = ? AND date(created_at) = ?"
  )
    .bind(ipHash, day)
    .first();
  if (countRow && Number(countRow.cnt) >= MAX_MESSAGES_PER_DAY) {
    return { error: "Günlük ileti bırakma sınırına ulaştın." };
  }

  const cleanName = String(sender_name || "Anonim").trim().slice(0, 60) || "Anonim";
  const cleanContact = String(contact || "").trim().slice(0, 120);

  const inserted = await env.DB.prepare(
    `INSERT INTO messages (sender_name, contact, body, source, ip_hash)
     VALUES (?, ?, ?, ?, ?)
     RETURNING id, sender_name, created_at`
  )
    .bind(cleanName, cleanContact, cleanBody, source, ipHash)
    .first();

  return { saved: inserted };
}

function cleanReplyText(raw) {
  if (!raw) return "";
  return String(raw)
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .trim();
}

function extractAiResult(aiRes) {
  if (aiRes && Array.isArray(aiRes.choices) && aiRes.choices[0]?.message) {
    const msg = aiRes.choices[0].message;
    return {
      text: cleanReplyText(msg.content || ""),
      toolCalls: Array.isArray(msg.tool_calls) ? msg.tool_calls : [],
    };
  }
  return {
    text: cleanReplyText(aiRes?.response || ""),
    toolCalls: Array.isArray(aiRes?.tool_calls) ? aiRes.tool_calls : [],
  };
}

function parseToolCall(tc) {
  const name = tc?.function?.name || tc?.name || "";
  const rawArgs = tc?.function?.arguments ?? tc?.arguments ?? {};
  let args = {};
  if (typeof rawArgs === "string") {
    try {
      args = JSON.parse(rawArgs);
    } catch {
      args = { message: rawArgs };
    }
  } else if (rawArgs && typeof rawArgs === "object") {
    args = rawArgs;
  }
  return { name, args };
}

async function runChatCompletion(env, { cfg, userMsg, history, ipHash, day, source }) {
  const safeHistory = Array.isArray(history)
    ? history
        .slice(-6)
        .filter((m) => (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string")
        .map((m) => ({ role: m.role, content: m.content.slice(0, 400) }))
    : [];

  const messages = [
    { role: "system", content: cfg.systemPrompt },
    ...safeHistory,
    { role: "user", content: userMsg },
  ];

  const aiRes = await env.AI.run(cfg.model, {
    messages,
    tools: TOOLS,
    max_tokens: 320,
    temperature: 0.5,
    chat_template_kwargs: { enable_thinking: false },
  });

  let { text, toolCalls } = extractAiResult(aiRes);
  let messageSaved = null;

  for (const tc of toolCalls) {
    const { name, args } = parseToolCall(tc);
    if (name === "send_message_to_sinan") {
      const savedRes = await saveMessage(env, {
        sender_name: args.sender_name,
        contact: args.contact,
        message: args.message || userMsg,
        source,
        ipHash,
        day,
      });
      if (savedRes.saved) {
        messageSaved = savedRes.saved;
        console.log(JSON.stringify({ event: "message_saved", source, id: savedRes.saved.id }));
        if (!text) {
          text = `Tamamdır, iletini Sinan'a kaydettim (#${savedRes.saved.id}).`;
        }
      } else if (savedRes.error && !text) {
        text = savedRes.error;
      }
    }
  }

  if (!text) {
    text = "Kısa bir takılma oldu, tekrar dener misin?";
  }
  return { reply: text, message_saved: messageSaved };
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }

    const url = new URL(request.url);
    const day = todayUTC();

    try {
      if (url.pathname === "/api/health" && request.method === "GET") {
        const cfg = await getConfig(env);
        return jsonResponse(request, {
          ok: true,
          model: cfg.model,
          stt: STT_MODEL,
          tts: env.GEMINI_API_KEY ? `${TTS_MODEL}:${cfg.ttsVoice}` : "unconfigured",
          limit: cfg.dailyLimit,
        });
      }

      if (url.pathname === "/api/tts" && request.method === "POST") {
        if (!env.GEMINI_API_KEY) {
          return jsonResponse(request, { error: "GEMINI_API_KEY tanımlı değil." }, 503);
        }
        let body;
        try {
          body = await request.json();
        } catch {
          return jsonResponse(request, { error: "Geçersiz JSON." }, 400);
        }
        const text = String(body?.text || "").trim().slice(0, MAX_TTS_CHARS);
        if (!text) {
          return jsonResponse(request, { error: "Metin boş." }, 400);
        }

        const [cfg, ipHash] = await Promise.all([getConfig(env), hashIP(request, day)]);
        const ttsQuota = await consumeQuota(env, `tts:${ipHash}`, day, MAX_TTS_PER_DAY);
        if (!ttsQuota.allowed) {
          return jsonResponse(request, { error: "Günlük sesli okuma limiti doldu." }, 429);
        }

        const gRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${TTS_MODEL}:generateContent`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": env.GEMINI_API_KEY,
            },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    {
                      text: `Doğal, samimi, akıcı Türkçe bir erkek sesiyle oku: ${text}`,
                    },
                  ],
                },
              ],
              generationConfig: {
                responseModalities: ["AUDIO"],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: {
                      voiceName: cfg.ttsVoice,
                    },
                  },
                },
              },
            }),
          }
        );

        if (!gRes.ok) {
          const errTxt = (await gRes.text()).slice(0, 300);
          console.error(JSON.stringify({ event: "gemini_tts_error", status: gRes.status, err: errTxt }));
          return jsonResponse(request, { error: "Ses üretilemedi." }, 502);
        }

        const gJson = await gRes.json();
        const inline = gJson?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
        if (!inline?.data) {
          return jsonResponse(request, { error: "Ses verisi dönmedi." }, 502);
        }

        const rawBytes = base64ToBytes(inline.data);
        const mime = String(inline.mimeType || "");
        const isWavOrMp3 = mime.includes("wav") || mime.includes("mpeg") || mime.includes("mp3") || mime.includes("ogg");
        const outBytes = isWavOrMp3 ? rawBytes : pcmToWav(rawBytes, 24000, 1, 16);
        const outMime = isWavOrMp3 ? mime : "audio/wav";

        return new Response(outBytes, {
          status: 200,
          headers: {
            "Content-Type": outMime,
            "Cache-Control": "no-store",
            ...corsHeaders(request),
          },
        });
      }

      if (url.pathname === "/api/quota" && request.method === "GET") {
        const [cfg, ipHash] = await Promise.all([getConfig(env), hashIP(request, day)]);
        const used = await getUsage(env, ipHash, day);
        return jsonResponse(request, {
          limit: cfg.dailyLimit,
          used,
          remaining: Math.max(0, cfg.dailyLimit - used),
          day,
        });
      }

      if (url.pathname === "/api/message" && request.method === "POST") {
        let body;
        try {
          body = await request.json();
        } catch {
          return jsonResponse(request, { error: "Geçersiz JSON." }, 400);
        }
        const [cfg, ipHash] = await Promise.all([getConfig(env), hashIP(request, day)]);
        const quota = await consumeQuota(env, ipHash, day, cfg.dailyLimit);
        if (!quota.allowed) {
          return jsonResponse(
            request,
            { error: "Bugünlük 10 soru/ileti hakkın doldu. Yarın tekrar beklerim.", ...quota, limit: cfg.dailyLimit },
            429
          );
        }
        const res = await saveMessage(env, {
          sender_name: body.sender_name,
          contact: body.contact,
          message: body.message,
          source: "direct",
          ipHash,
          day,
        });
        if (res.error) {
          return jsonResponse(request, { error: res.error, ...quota, limit: cfg.dailyLimit }, 400);
        }
        console.log(JSON.stringify({ event: "message_saved", source: "direct", id: res.saved.id }));
        return jsonResponse(request, {
          ok: true,
          message_saved: res.saved,
          used: quota.used,
          remaining: quota.remaining,
          limit: cfg.dailyLimit,
        });
      }

      if (url.pathname === "/api/chat" && request.method === "POST") {
        let body;
        try {
          body = await request.json();
        } catch {
          return jsonResponse(request, { error: "Geçersiz JSON." }, 400);
        }

        const userMsg = String(body?.message || "").trim();
        if (!userMsg) {
          return jsonResponse(request, { error: "Boş soru gönderilemez." }, 400);
        }
        if (userMsg.length > MAX_INPUT_CHARS) {
          return jsonResponse(request, { error: `Mesaj en fazla ${MAX_INPUT_CHARS} karakter olabilir.` }, 400);
        }

        const [cfg, ipHash] = await Promise.all([getConfig(env), hashIP(request, day)]);
        const quota = await consumeQuota(env, ipHash, day, cfg.dailyLimit);
        if (!quota.allowed) {
          return jsonResponse(
            request,
            {
              error: `Bugünlük ${cfg.dailyLimit} soru hakkın doldu. Yarın tekrar sorabilirsin.`,
              used: quota.used,
              remaining: 0,
              limit: cfg.dailyLimit,
            },
            429
          );
        }

        const out = await runChatCompletion(env, {
          cfg,
          userMsg,
          history: body.history,
          ipHash,
          day,
          source: "ai",
        });

        return jsonResponse(request, {
          ...out,
          used: quota.used,
          remaining: quota.remaining,
          limit: cfg.dailyLimit,
        });
      }

      if (url.pathname === "/api/voice" && request.method === "POST") {
        let body;
        try {
          body = await request.json();
        } catch {
          return jsonResponse(request, { error: "Geçersiz JSON." }, 400);
        }

        const audioB64 = String(body?.audio || "").trim();
        if (!audioB64) {
          return jsonResponse(request, { error: "Ses verisi boş." }, 400);
        }
        if (audioB64.length > MAX_AUDIO_B64_CHARS) {
          return jsonResponse(request, { error: "Ses kaydı çok uzun (en fazla ~15 saniye)." }, 413);
        }

        const [cfg, ipHash] = await Promise.all([getConfig(env), hashIP(request, day)]);
        const currentUsed = await getUsage(env, ipHash, day);
        if (currentUsed >= cfg.dailyLimit) {
          return jsonResponse(
            request,
            {
              error: `Bugünlük ${cfg.dailyLimit} soru hakkın doldu. Yarın tekrar sorabilirsin.`,
              used: currentUsed,
              remaining: 0,
              limit: cfg.dailyLimit,
            },
            429
          );
        }

        const sttRes = await env.AI.run(STT_MODEL, {
          audio: audioB64,
          language: "tr",
          vad_filter: true,
          initial_prompt: "Sinan Bagatarhan, Bazar, Maskot Stüdyo, Godot",
        });

        const transcript = String(sttRes?.text || "").trim().slice(0, MAX_INPUT_CHARS);
        if (!transcript) {
          return jsonResponse(
            request,
            {
              error: "Ses algılanamadı, mikrofona biraz daha yakın konuşup tekrar dene.",
              used: currentUsed,
              remaining: Math.max(0, cfg.dailyLimit - currentUsed),
              limit: cfg.dailyLimit,
            },
            400
          );
        }

        const quota = await consumeQuota(env, ipHash, day, cfg.dailyLimit);
        if (!quota.allowed) {
          return jsonResponse(
            request,
            {
              error: `Bugünlük ${cfg.dailyLimit} soru hakkın doldu. Yarın tekrar sorabilirsin.`,
              used: quota.used,
              remaining: 0,
              limit: cfg.dailyLimit,
            },
            429
          );
        }

        const out = await runChatCompletion(env, {
          cfg,
          userMsg: transcript,
          history: body.history,
          ipHash,
          day,
          source: "voice",
        });

        return jsonResponse(request, {
          transcript,
          ...out,
          used: quota.used,
          remaining: quota.remaining,
          limit: cfg.dailyLimit,
        });
      }

      return jsonResponse(request, { error: "Not found" }, 404);
    } catch (err) {
      console.error(JSON.stringify({ event: "worker_error", path: url.pathname, error: String(err?.message || err) }));
      return jsonResponse(request, { error: "Sunucu hatası, birazdan tekrar dene." }, 500);
    }
  },
};
