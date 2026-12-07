/**
 * Voice layer for AI Tutor.
 * Browser SpeechRecognition/SpeechSynthesis are the built-in fallback.
 * The MASTER_VOICE_PROFILE is the canonical spec for a real TTS provider
 * (Azure/ElevenLabs/Google/OpenAI TTS etc.) when credentials are configured.
 */

export type TutorLanguage = "en" | "hi" | "hinglish";

export const localeFor = (language: TutorLanguage) => (language === "hi" ? "hi-IN" : "en-IN");

export const MASTER_VOICE_PROFILE = {
  id: "ai-tutor-mentor-v1",
  identity: "Original ultra-realistic mature Indian male educator (55-65), not an imitation of any real person.",
  target: { pitchHz: "105-135", rate: 0.92, pitch: 0.9, volume: 1 },
  languages: ["hi-IN", "en-IN"],
  style: "warm, confident, conversational mentor; clear Hindi/Indian English; deliberate pauses; no robotic delivery.",
  modes: ["normal", "excited", "explaining", "thinking", "happy", "encouraging", "serious", "humorous"],
  prompt: `Create an original, highly realistic Indian male educator voice. Mature (55-65), warm, deep-mid register, rich chest resonance, subtle natural texture, clear Hindi and Indian English pronunciation, confident friendly mentor personality, medium pace, deliberate pauses, expressive but not theatrical. Studio-clean 48kHz. No imitation/cloning of any real individual.`,
};

interface SpeechResultAlternative { transcript: string }
interface SpeechResult { isFinal: boolean; 0: SpeechResultAlternative; length: number }
interface SpeechResultEvent { resultIndex: number; results: { length: number; [index: number]: SpeechResult } }
interface SpeechRecognitionLike {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number;
  start: () => void; stop: () => void; abort: () => void;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: { error?: string; message?: string }) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
}
type RecognitionConstructor = new () => SpeechRecognitionLike;

function recognitionConstructor(): RecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const scope = window as unknown as { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

export interface RecognizerOptions {
  language: TutorLanguage;
  onTranscript: (text: string, final: boolean) => void;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (message: string) => void;
}

export const SpeechRecognitionService = {
  supported() { return recognitionConstructor() !== null; },
  create(options: RecognizerOptions) {
    const Recognition = recognitionConstructor();
    if (!Recognition) return null;
    const recognition = new Recognition();
    recognition.lang = localeFor(options.language);
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognition.onstart = () => options.onStart?.();
    recognition.onend = () => options.onEnd?.();
    recognition.onerror = (event) => {
      const code = event.error ?? "unknown";
      const message =
        code === "not-allowed" || code === "service-not-allowed" ? "Microphone permission was denied. Allow it in your browser, or type your question."
        : code === "no-speech" ? "I didn't catch that. Try again, or type your question."
        : code === "network" ? "Speech recognition needs a network connection in this browser."
        : `Voice input stopped (${code}). You can still type.`;
      options.onError?.(message);
    };
    recognition.onresult = (event) => {
      let interim = "";
      let final = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        const transcript = result[0]?.transcript ?? "";
        if (result.isFinal) final += transcript; else interim += transcript;
      }
      const text = (final || interim).trim();
      if (text) options.onTranscript(text, Boolean(final));
    };
    return {
      start() { try { recognition.start(); } catch { options.onError?.("Voice input is already starting. Give it a moment."); } },
      stop() { try { recognition.stop(); } catch { /* already stopped */ } },
      abort() { try { recognition.abort(); } catch { /* already stopped */ } },
    };
  },
};

export interface SpeakOptions {
  language: TutorLanguage;
  rate?: number;
  pitch?: number;
  voiceName?: string;
  onStart?: () => void;
  onEnd?: () => void;
  onBoundary?: () => void;
  onError?: (message: string) => void;
}

function scoreVoice(voice: SpeechSynthesisVoice, language: TutorLanguage) {
  const hay = `${voice.name} ${voice.voiceURI} ${voice.lang}`.toLowerCase();
  const lang = localeFor(language).toLowerCase();
  let score = 0;
  if (voice.lang.toLowerCase() === lang) score += 8;
  if (voice.lang.toLowerCase().startsWith(language === "hi" ? "hi" : "en-in")) score += 6;
  if (hay.includes("en-in") || hay.includes("hi-in")) score += 5;
  if (["male", "ravi", "hemant", "prabhat", "madhur", "aarav", "neural"].some((h) => hay.includes(h))) score += 4;
  if (["natural", "neural", "online"].some((h) => hay.includes(h))) score += 2;
  if (["female", "zira", "samantha"].some((h) => hay.includes(h))) score -= 3;
  if (voice.default) score += 1;
  return score;
}

async function speakViaServer(text: string, language: TutorLanguage): Promise<HTMLAudioElement | null> {
  try {
    const token = localStorage.getItem("ai-mentor.token");
    const apiBase = (import.meta.env.VITE_API_URL as string | undefined) ?? "/api/v1";
    const res = await fetch(`${apiBase}/ai/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ text, language }),
    });
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob.type.includes("audio")) return null;
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audio.onended = () => URL.revokeObjectURL(url);
    audio.onerror = () => URL.revokeObjectURL(url);
    return audio;
  } catch {
    return null;
  }
}

export const TextToSpeechService = {
  supported() { return typeof window !== "undefined" && ("speechSynthesis" in window || true); },
  voices(language?: TutorLanguage) {
    if (!this.supported()) return [];
    const all = window.speechSynthesis.getVoices();
    if (!language) return all;
    const ranked = all
      .filter((voice) => {
        const lang = voice.lang.toLowerCase();
        if (language === "hi") return lang.startsWith("hi") || lang.includes("en-in");
        if (language === "hinglish") return lang.startsWith("hi") || lang.startsWith("en");
        return lang.startsWith("en");
      })
      .sort((a, b) => scoreVoice(b, language) - scoreVoice(a, language));
    return ranked.length ? ranked : all;
  },
  speak(text: string, options: SpeakOptions) {
    const clean = text
      .replace(/```[\s\S]*?```/g, " Code example omitted from audio. ")
      .replace(/[#*_`>|]/g, " ")
      .replace(/\[(.*?)\]\((.*?)\)/g, "$1")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 4000);
    if (!clean) return () => undefined;

    let cancelled = false;
    let audio: HTMLAudioElement | null = null;

    void (async () => {
      // Prefer server TTS (OpenAI/provider) for the configured AI Tutor mentor voice.
      const serverAudio = await speakViaServer(clean, options.language);
      if (cancelled) return;
      if (serverAudio) {
        audio = serverAudio;
        audio.onplay = () => options.onStart?.();
        audio.onended = () => { if (!cancelled) options.onEnd?.(); };
        audio.onerror = () => { if (!cancelled) options.onError?.("Voice playback failed. The written answer is still available."); };
        // Approximate boundary pulses while playing.
        const boundary = window.setInterval(() => { if (!cancelled) options.onBoundary?.(); }, 180);
        audio.addEventListener("ended", () => window.clearInterval(boundary), { once: true });
        audio.addEventListener("error", () => window.clearInterval(boundary), { once: true });
        options.onStart?.();
        try { await audio.play(); } catch { if (!cancelled) options.onEnd?.(); }
        return;
      }

      // Fallback: browser speechSynthesis.
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        options.onError?.("Speech playback is not available. The written answer is still available.");
        return;
      }
      const synth = window.speechSynthesis;
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(clean);
      utterance.lang = localeFor(options.language);
      utterance.rate = Math.min(1.15, Math.max(0.7, options.rate ?? MASTER_VOICE_PROFILE.target.rate));
      utterance.pitch = Math.min(1.2, Math.max(0.6, options.pitch ?? MASTER_VOICE_PROFILE.target.pitch));
      utterance.volume = MASTER_VOICE_PROFILE.target.volume;
      const voices = this.voices(options.language);
      const all = window.speechSynthesis.getVoices();
      const preferred = options.voiceName ? all.find((voice) => voice.name === options.voiceName) : undefined;
      utterance.voice = preferred ?? voices[0] ?? all[0] ?? null;
      utterance.onstart = () => options.onStart?.();
      utterance.onboundary = () => options.onBoundary?.();
      utterance.onend = () => options.onEnd?.();
      utterance.onerror = (event) => {
        if (event.error === "interrupted" || event.error === "canceled") return;
        options.onError?.("Speech playback failed. The written answer is still available.");
      };
      synth.speak(utterance);
    })();

    return () => {
      cancelled = true;
      if (audio) { audio.pause(); audio.src = ""; }
      if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  },
  stop() { if (this.supported()) window.speechSynthesis.cancel(); },
  pause() { if (this.supported()) window.speechSynthesis.pause(); },
};

export function createLipSync(onMouth: (value: number) => void) {
  let timer: number | null = null;
  let tick = 0;
  let running = false;
  const stop = () => { running = false; if (timer !== null) window.clearInterval(timer); timer = null; onMouth(0.05); };
  const start = () => {
    if (running) return;
    running = true; tick = 0;
    timer = window.setInterval(() => {
      tick += 1;
      const wave = Math.abs(Math.sin(tick * 1.35) * 0.58 + Math.sin(tick * 0.47) * 0.28);
      onMouth(0.12 + Math.min(0.8, wave));
    }, 95);
  };
  const pulse = () => { if (running) onMouth(0.82); };
  return { start, stop, pulse };
}
