import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch, ApiClientError } from "../api/client";
import { createLipSync, SpeechRecognitionService, TextToSpeechService } from "../lib/voice";
import { type AvatarState } from "./avatars/EducatorAvatar";
import { SmartAvatar } from "./avatars/SmartAvatar";
import { Camera, Expand, FileText, Mic, MicOff, PhoneOff, Settings, Volume, VolumeOff } from "./Icons";

interface Props {
  skillKey?: string;
  level?: number;
  topic?: string;
  studentName: string;
}

type BubbleRole = "tutor" | "you" | "system";

/**
 * Video-call styled preview of the live AI tutor used on the dashboard.
 * It is a real session: speech recognition, the /ai/tutor endpoint, TTS and
 * mouth animation all run here; the classroom holds the full transcript UI.
 */
export function LiveTutorPreview({ skillKey, level, topic, studentName }: Props) {
  const navigate = useNavigate();
  const opener = topic ? `Chaliye aaj hum ${topic} se shuru karte hain!` : "Chaliye aaj hum aapke agle topic se shuru karte hain!";
  const [bubble, setBubble] = useState(opener);
  const [role, setRole] = useState<BubbleRole>("tutor");
  const [captions, setCaptions] = useState(true);
  const [voiceOn, setVoiceOn] = useState(true);
  const [selfView, setSelfView] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [avatarState, setAvatarState] = useState<AvatarState>("idle");
  const [mouth, setMouth] = useState(0.05);
  const lipSync = useRef(createLipSync(setMouth));
  const recognizer = useRef<ReturnType<typeof SpeechRecognitionService.create>>(null);
  const alive = useRef(true);

  const status = useQuery({
    queryKey: ["ai-status"],
    queryFn: () => apiFetch<{ available: boolean; provider: string }>("/ai/status"),
    staleTime: 30_000,
  });

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      recognizer.current?.abort();
      TextToSpeechService.stop();
      lipSync.current.stop();
    };
  }, []);

  const speak = (text: string) => {
    if (!voiceOn) return;
    TextToSpeechService.stop();
    lipSync.current.stop();
    setSpeaking(true);
    setAvatarState("speaking");
    lipSync.current.start();
    TextToSpeechService.speak(text, {
      language: "hinglish",
      onStart: () => { if (!alive.current) return; setSpeaking(true); setAvatarState("speaking"); lipSync.current.start(); },
      onBoundary: () => lipSync.current.pulse(),
      onEnd: () => { if (!alive.current) return; setSpeaking(false); lipSync.current.stop(); setAvatarState("idle"); },
      onError: () => { if (!alive.current) return; setSpeaking(false); lipSync.current.stop(); setAvatarState("idle"); },
    });
  };

  const ask = useMutation({
    mutationFn: (question: string) => apiFetch<{ answer: string; provider: string }>("/ai/tutor", {
      method: "POST",
      body: JSON.stringify({ question, skillKey, level, language: "hinglish" }),
    }),
    onMutate: () => {
      setThinking(true);
      setRole("you");
      setAvatarState("thinking");
    },
    onSuccess: (reply) => {
      if (!alive.current) return;
      setThinking(false);
      setRole("tutor");
      setBubble(reply.answer);
      speak(reply.answer);
    },
    onError: (cause) => {
      if (!alive.current) return;
      setThinking(false);
      setRole("system");
      setBubble(cause instanceof ApiClientError ? cause.message : "The tutor is unavailable right now. Try again in a moment.");
      setAvatarState("confused");
      window.setTimeout(() => { if (alive.current) setAvatarState("idle"); }, 1600);
    },
  });

  const startListening = () => {
    if (listening) {
      recognizer.current?.stop();
      setListening(false);
      setAvatarState("idle");
      return;
    }
    if (!SpeechRecognitionService.supported()) {
      setRole("system");
      setBubble("Voice input is not available in this browser. Open the classroom to type your question.");
      return;
    }
    if (speaking) {
      TextToSpeechService.stop();
      lipSync.current.stop();
      setSpeaking(false);
    }
    recognizer.current = SpeechRecognitionService.create({
      language: "hinglish",
      onStart: () => { setListening(true); setRole("you"); setBubble("Sun raha hoon…"); setAvatarState("listening"); },
      onEnd: () => { setListening(false); setAvatarState((current) => (current === "listening" ? "idle" : current)); },
      onError: (message) => { setListening(false); setRole("system"); setBubble(message); setAvatarState("idle"); },
      onTranscript: (text, final) => {
        setRole("you");
        setBubble(text);
        if (final) {
          setListening(false);
          const question = text.trim();
          if (question) ask.mutate(question);
        }
      },
    });
    recognizer.current?.start();
  };

  const endSession = () => {
    recognizer.current?.abort();
    TextToSpeechService.stop();
    lipSync.current.stop();
    setListening(false);
    setSpeaking(false);
    setThinking(false);
    setAvatarState("idle");
    setRole("system");
    setBubble("Session ended. Tap the mic to start again, or open the classroom for the full lesson.");
  };

  const statusText = listening ? "Sun raha hoon…" : thinking ? "Soch raha hoon…" : speaking ? "Bol raha hoon…" : "Ready to help";

  return (
    <section className="live-tutor" aria-label="Live AI tutor preview">
      <header className="live-tutor__head">
        <span className="live-tutor__dot" aria-hidden="true" />
        <span className="live-tutor__title">Live AI Tutor</span>
        <span className={`live-tutor__live${status.data?.available ? " is-on" : ""}`}>
          <i aria-hidden="true" /> {status.data?.available ? "Live" : status.isPending ? "Connecting" : "Offline"}
        </span>
        <button type="button" className="live-tutor__mini" onClick={() => {
          if (voiceOn) {
            TextToSpeechService.stop();
            lipSync.current.stop();
            setSpeaking(false);
            setAvatarState("idle");
          }
          setVoiceOn(!voiceOn);
        }} aria-label={voiceOn ? "Mute tutor voice" : "Unmute tutor voice"} title={voiceOn ? "Mute voice" : "Unmute voice"}>
          {voiceOn ? <Volume size={15} /> : <VolumeOff size={15} />}
        </button>
        <button type="button" className="live-tutor__mini" onClick={() => navigate("/classroom")} aria-label="Expand to full classroom" title="Open full classroom"><Expand size={15} /></button>
      </header>

      <div className="live-tutor__stage">
        <div className="live-tutor__aurora" aria-hidden="true" />
        <div className="live-tutor__avatar">
          <SmartAvatar persona="aarav" state={thinking ? "thinking" : listening ? "listening" : avatarState} mouth={speaking ? mouth : 0.04} />
        </div>

        {captions && (
          <div className={`live-tutor__bubble is-${role}`} role="status" aria-live="polite" title={bubble}>
            <span>{role === "you" ? "You" : role === "system" ? "AI Tutor" : "Modi"}</span>
            <p>{bubble}</p>
          </div>
        )}

        {selfView && (
          <div className="live-tutor__self" aria-label="Your camera preview is off; showing your initials">
            <span>{studentName.charAt(0).toUpperCase()}</span>
            <small>Self view</small>
          </div>
        )}

        <div className="live-tutor__status" aria-live="polite">
          <i aria-hidden="true" /> {statusText}
        </div>

        <div className="live-tutor__controls">
          <button type="button" className={listening ? "is-active" : ""} onClick={startListening} aria-label={listening ? "Stop listening" : "Ask by voice"} title={listening ? "Stop listening" : "Ask by voice"}>
            {listening ? <MicOff size={17} /> : <Mic size={17} />}
          </button>
          <button type="button" className={selfView ? "is-active" : ""} onClick={() => setSelfView((value) => !value)} aria-label={selfView ? "Hide self view" : "Show self view"} title="Self view">
            <Camera size={17} />
          </button>
          <button type="button" className={captions ? "is-active" : ""} onClick={() => setCaptions((value) => !value)} aria-label={captions ? "Hide captions" : "Show captions"} title="Captions">
            <FileText size={17} />
          </button>
          <button type="button" className="is-end" onClick={endSession} aria-label="End this tutor preview" title="End session">
            <PhoneOff size={18} />
          </button>
          <button type="button" onClick={() => navigate("/classroom")} aria-label="Open classroom settings" title="Live classroom"><Settings size={17} /></button>
          <button type="button" onClick={() => navigate("/classroom")} aria-label="Open full classroom" title="Full classroom"><Expand size={17} /></button>
        </div>
      </div>
    </section>
  );
}
