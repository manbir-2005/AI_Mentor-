import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { apiFetch, ApiClientError } from "../api/client";
import { ArrowRight, Mic, MicOff, Send, Spark, Volume, VolumeOff } from "./Icons";
import { createLipSync, SpeechRecognitionService, TextToSpeechService, type TutorLanguage } from "../lib/voice";
import { type AvatarState } from "./avatars/EducatorAvatar";
import { SmartAvatar } from "./avatars/SmartAvatar";

interface Message { role: "user" | "tutor"; text: string; provider?: string }

interface TutorProps {
  skillKey?: string;
  level?: number;
  topic?: string;
  language?: TutorLanguage;
  onLanguageChange?: (language: TutorLanguage) => void;
  onCaption?: (text: string) => void;
  compact?: boolean;
}

const suggestions = [
  "Explain my next topic simply",
  "Give me a small practice example",
  "Why is my path ordered this way?",
];

export function TutorCard({ skillKey, level, topic, language = "en", onLanguageChange, onCaption, compact = true }: TutorProps) {
  const [messages, setMessages] = useState<Message[]>([
    { role: "tutor", text: "Hi! I’m your AI Tutor tutor. Ask me about your current lesson and I’ll explain it step by step." },
  ]);
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [avatarState, setAvatarState] = useState<AvatarState>("idle");
  const [mouth, setMouth] = useState(0.05);
  const [voiceOn, setVoiceOn] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const lipSync = useRef(createLipSync(setMouth));
  const recognizerRef = useRef<ReturnType<typeof SpeechRecognitionService.create>>(null);
  const logRef = useRef<HTMLDivElement>(null);

  const status = useQuery({
    queryKey: ["ai-status"],
    queryFn: () => apiFetch<{ available: boolean; provider: string; configured: boolean }>("/ai/status"),
    staleTime: 20_000,
  });

  useEffect(() => { logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" }); }, [messages]);
  useEffect(() => () => { TextToSpeechService.stop(); lipSync.current.stop(); recognizerRef.current?.abort(); }, []);

  const speak = (text: string) => {
    if (!autoSpeak || !TextToSpeechService.supported()) return;
    TextToSpeechService.stop();
    setSpeaking(true);
    setAvatarState("speaking");
    lipSync.current.start();
    TextToSpeechService.speak(text, {
      language,
      onStart: () => { setSpeaking(true); setAvatarState("speaking"); lipSync.current.start(); },
      onBoundary: () => lipSync.current.pulse(),
      onEnd: () => { setSpeaking(false); lipSync.current.stop(); setAvatarState("idle"); },
      onError: (message) => { setError(message); setSpeaking(false); lipSync.current.stop(); setAvatarState("idle"); },
    });
  };

  const ask = useMutation({
    mutationFn: (question: string) => apiFetch<{ answer: string; provider: string }>("/ai/tutor", {
      method: "POST",
      body: JSON.stringify({ question, skillKey, level, language }),
    }),
    onSuccess: (reply) => {
      const text = reply.answer;
      setMessages((current) => [...current, { role: "tutor", text, provider: reply.provider }]);
      onCaption?.(text);
      speak(text);
    },
    onError: (cause) => {
      const message = cause instanceof ApiClientError ? cause.message : "The tutor is unavailable. Try again.";
      setError(message);
      setAvatarState("confused");
      window.setTimeout(() => setAvatarState("idle"), 1400);
    },
    onSettled: () => setInput(""),
  });

  const send = (questionText?: string) => {
    const question = (questionText ?? input).trim();
    if (!question || ask.isPending) return;
    if (speaking) { TextToSpeechService.stop(); lipSync.current.stop(); setSpeaking(false); }
    setError("");
    setAvatarState("thinking");
    setMessages((current) => [...current, { role: "user", text: question }]);
    ask.mutate(question);
  };

  const toggleMic = () => {
    if (listening) {
      recognizerRef.current?.stop();
      setListening(false);
      setAvatarState("idle");
      return;
    }
    if (!SpeechRecognitionService.supported()) {
      setError("Voice input is not available in this browser. Use Chrome/Edge, or type your question.");
      return;
    }
    setError("");
    const recognizer = SpeechRecognitionService.create({
      language,
      onStart: () => { setListening(true); setAvatarState("listening"); setVoiceOn(true); },
      onEnd: () => { setListening(false); setAvatarState((current) => (current === "listening" ? "idle" : current)); },
      onError: (message) => { setError(message); setListening(false); setAvatarState("idle"); },
      onTranscript: (text, final) => {
        setInput(text);
        if (final) { setListening(false); send(text); }
      },
    });
    recognizerRef.current = recognizer;
    recognizer?.start();
  };

  return (
    <section className={`tutor${compact ? " tutor--compact" : ""}`} aria-label="Live AI tutor">
      <header className="tutor__head">
        <span className="tutor__dot" /> LIVE AI TUTOR
        <span className={`tutor__status${status.data?.available ? " is-live" : ""}`}>
          {status.data?.available ? "● Live" : status.isPending ? "… Connecting" : "○ Offline"}
        </span>
        <button type="button" className="tutor__voiceToggle" onClick={() => setAutoSpeak((value) => !value)} aria-label={autoSpeak ? "Mute tutor voice" : "Enable tutor voice"} title={autoSpeak ? "Voice on" : "Voice off"}>
          {autoSpeak ? <Volume size={15} /> : <VolumeOff size={15} />}
        </button>
        {onLanguageChange && (
          <select className="tutor__language" value={language} aria-label="Tutor language" onChange={(event) => onLanguageChange(event.target.value as TutorLanguage)}>
            <option value="en">English</option>
            <option value="hi">हिन्दी</option>
            <option value="hinglish">Hinglish</option>
          </select>
        )}
      </header>

      <div className="tutor__stage">
        <div className="tutor__avatar">
          <SmartAvatar persona="aarav" state={ask.isPending ? "thinking" : avatarState} mouth={speaking ? mouth : 0.04} />
        </div>
        <div className="tutor__stageMeta">
          <strong>{topic || skillKey?.replaceAll("_", " ") || "Your learning coach"}</strong>
          <small>{ask.isPending ? "Thinking…" : speaking ? "Speaking" : listening ? "Listening…" : "Ready to help"}</small>
        </div>
      </div>

      <div className="tutor__messages" ref={logRef} role="log" aria-live="polite">
        {messages.map((message, index) => (
          <div key={index} className={`tutor__message tutor__message--${message.role}`}>
            <span>{message.role === "tutor" ? "Modi" : "You"}</span>
            <p>{message.text}</p>
            {message.provider && <small>via {message.provider}</small>}
          </div>
        ))}
        {ask.isPending && <p className="tutor__thinking"><Spark size={14} /> Thinking…</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>

      <div className="tutor__suggestions">
        {suggestions.map((suggestion) => (
          <button key={suggestion} type="button" disabled={ask.isPending} onClick={() => send(suggestion)}>{suggestion}</button>
        ))}
      </div>

      <form className="tutor__composer" onSubmit={(event: FormEvent) => { event.preventDefault(); send(); }}>
        <button type="button" className={`tutor__mic${listening ? " is-on" : ""}`} onClick={toggleMic} aria-label={listening ? "Stop listening" : "Ask by voice"} title={SpeechRecognitionService.supported() ? "Voice input" : "Voice input unavailable in this browser"}>
          {listening ? <MicOff size={16} /> : <Mic size={16} />}
        </button>
        <input id="tutor-input" value={input} onChange={(event) => setInput(event.target.value)} placeholder={listening ? "Listening…" : "Ask your tutor anything…"} aria-label="Ask the AI tutor" />
        <button type="submit" className="tutor__send" disabled={!input.trim() || ask.isPending} aria-label="Send question"><Send size={16} /></button>
      </form>
      <small className="tutor__note">
        {voiceOn || listening ? "Voice uses your browser speech engine. " : ""}Only your question, skill and level are sent. No personal data.
      </small>
    </section>
  );
}
