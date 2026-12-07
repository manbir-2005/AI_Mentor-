import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent } from "react";
import { Link } from "react-router-dom";
import { apiFetch, ApiClientError } from "../api/client";
import { useDashboard } from "../api/queries";
import { educators, type AvatarState, type EducatorId } from "../components/avatars/EducatorAvatar";
import { SmartAvatar } from "../components/avatars/SmartAvatar";
import { AmbientLighting, FloatingParticles, GeometricBackground } from "../components/visuals/VisualSystem";
import {
  ArrowRight, Brain, Camera, CameraOff, Close, Expand, FileText, Mic, MicOff, Note, Screen, Send, Spark, Stop, Volume, VolumeOff,
} from "../components/Icons";
import { createLipSync, SpeechRecognitionService, TextToSpeechService, type TutorLanguage } from "../lib/voice";

interface Message { id: string; role: "user" | "tutor"; text: string; time: string }

const quickPrompts = [
  "Explain this topic like I'm a beginner",
  "Give me a real-world example",
  "Quiz me with one question",
  "Summarize the key idea",
];

function now() {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function ClassroomPage() {
  const dash = useDashboard();
  const next = dash.data?.nextTopic;
  const skill = dash.data?.skills.find((item) => item.skillKey === next?.skillKey);

  const [persona, setPersona] = useState<EducatorId>("aarav");
  const [language, setLanguage] = useState<TutorLanguage>("en");
  const [caption, setCaption] = useState("Ask a question to start the live session. Captions will appear here.");
  const [messages, setMessages] = useState<Message[]>([
    { id: "m0", role: "tutor", text: "Welcome to the AI Tutor classroom. I can explain your current topic, answer doubts, and slow down whenever you need.", time: now() },
  ]);
  const [input, setInput] = useState("");
  const [micOn, setMicOn] = useState(false);
  const [cameraOn, setCameraOn] = useState(true);
  const [voiceOn, setVoiceOn] = useState(true);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [boardOn, setBoardOn] = useState(true);
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [ended, setEnded] = useState(false);
  const [avatarState, setAvatarState] = useState<AvatarState>("idle");
  const [mouth, setMouth] = useState(0.05);
  const [sessionSeconds, setSessionSeconds] = useState(0);
  const [voiceError, setVoiceError] = useState("");
  const [note, setNote] = useState(() => localStorage.getItem("edugenie.classroom.note") ?? "");

  const stageRef = useRef<HTMLElement>(null);
  const boardRef = useRef<HTMLCanvasElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const draw = useRef(false);
  const recognizerRef = useRef<ReturnType<typeof SpeechRecognitionService.create>>(null);
  const lipSync = useRef(createLipSync(setMouth));

  const status = useQuery({
    queryKey: ["ai-status"],
    queryFn: () => apiFetch<{ available: boolean; provider: string; configured: boolean }>("/ai/status"),
    staleTime: 20_000,
  });

  useEffect(() => { localStorage.setItem("edugenie.classroom.note", note); }, [note]);
  useEffect(() => { logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" }); }, [messages]);
  useEffect(() => {
    const timer = window.setInterval(() => setSessionSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => () => { TextToSpeechService.stop(); lipSync.current.stop(); recognizerRef.current?.abort(); }, []);

  const connection = ended ? "Session ended" : status.data?.available ? "Connected" : status.isPending ? "Connecting…" : "Tutor offline";
  const duration = `${String(Math.floor(sessionSeconds / 60)).padStart(2, "0")}:${String(sessionSeconds % 60).padStart(2, "0")}`;

  const speak = (text: string) => {
    if (!voiceOn || !TextToSpeechService.supported()) {
      setAvatarState("idle");
      return;
    }
    TextToSpeechService.stop();
    setSpeaking(true);
    setAvatarState("explaining");
    lipSync.current.start();
    TextToSpeechService.speak(text, {
      language,
      onStart: () => { setSpeaking(true); setAvatarState("speaking"); lipSync.current.start(); },
      onBoundary: () => lipSync.current.pulse(),
      onEnd: () => { setSpeaking(false); lipSync.current.stop(); setAvatarState("waiting"); window.setTimeout(() => setAvatarState("idle"), 900); },
      onError: (message) => { setVoiceError(message); setSpeaking(false); lipSync.current.stop(); setAvatarState("idle"); },
    });
  };

  const ask = useMutation({
    mutationFn: (question: string) => apiFetch<{ answer: string; provider: string }>("/ai/tutor", {
      method: "POST",
      body: JSON.stringify({ question, skillKey: next?.skillKey, level: skill?.verifiedLevel, language }),
    }),
    onSuccess: (reply) => {
      const text = reply.answer;
      setMessages((current) => [...current, { id: `m${Date.now()}`, role: "tutor", text, time: now() }]);
      setCaption(text);
      speak(text);
    },
    onError: (cause) => {
      const message = cause instanceof ApiClientError ? cause.message : "The tutor couldn't answer right now.";
      setVoiceError(message);
      setAvatarState("confused");
      window.setTimeout(() => setAvatarState("idle"), 1400);
    },
  });

  const interrupt = () => {
    TextToSpeechService.stop();
    lipSync.current.stop();
    setSpeaking(false);
    setAvatarState("listening");
    window.setTimeout(() => setAvatarState("idle"), 500);
  };

  const send = (textValue?: string) => {
    const question = (textValue ?? input).trim();
    if (!question || ask.isPending || ended) return;
    if (speaking) interrupt();
    setVoiceError("");
    setMessages((current) => [...current, { id: `u${Date.now()}`, role: "user", text: question, time: now() }]);
    setInput("");
    setAvatarState("thinking");
    ask.mutate(question);
  };

  const toggleMic = () => {
    if (ended) return;
    if (listening) {
      recognizerRef.current?.stop();
      setListening(false);
      setMicOn(false);
      setAvatarState("idle");
      return;
    }
    if (!SpeechRecognitionService.supported()) {
      setVoiceError("Voice input is not available in this browser. Use Chrome or Edge, or type your question.");
      return;
    }
    if (speaking) interrupt();
    setVoiceError("");
    const recognizer = SpeechRecognitionService.create({
      language,
      onStart: () => { setListening(true); setMicOn(true); setAvatarState("listening"); },
      onEnd: () => { setListening(false); setMicOn(false); setAvatarState((current) => (current === "listening" ? "idle" : current)); },
      onError: (message) => { setVoiceError(message); setListening(false); setMicOn(false); setAvatarState("idle"); },
      onTranscript: (text, final) => {
        setInput(text);
        setCaption(text);
        if (final) { setListening(false); setMicOn(false); send(text); }
      },
    });
    recognizerRef.current = recognizer;
    recognizer?.start();
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void stageRef.current?.requestFullscreen();
  };

  const point = (event: PointerEvent<HTMLCanvasElement>) => {
    const canvas = boardRef.current!;
    const rect = canvas.getBoundingClientRect();
    return { x: (event.clientX - rect.left) * (canvas.width / rect.width), y: (event.clientY - rect.top) * (canvas.height / rect.height) };
  };
  const startDraw = (event: PointerEvent<HTMLCanvasElement>) => {
    draw.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    const ctx = boardRef.current!.getContext("2d")!;
    const p = point(event);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  };
  const moveDraw = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!draw.current) return;
    const ctx = boardRef.current!.getContext("2d")!;
    const p = point(event);
    ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#F08A6A";
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  };
  const clearBoard = () => {
    const canvas = boardRef.current;
    if (!canvas) return;
    canvas.getContext("2d")!.clearRect(0, 0, canvas.width, canvas.height);
  };

  const voiceSupported = TextToSpeechService.supported();
  const sttSupported = SpeechRecognitionService.supported();
  const boardPrompt = useMemo(() => next?.topic ?? next?.skillName ?? "Your lesson", [next]);

  return (
    <div className="page classroom-page">
      <header className="classroom-top">
        <div>
          <p className="eyebrow">AI Tutor Classroom</p>
          <h1>{next?.skillName ?? "Live learning session"}</h1>
          <p className="page-lead">{next?.topic ? `Current lesson: ${next.topic}` : "Choose a path to give the tutor lesson context."}</p>
        </div>
        <div className="classroom-top__meta">
          <span><span className={`live-dot${ended ? "" : " is-live"}`} /> {connection}</span>
          <span><ClockIcon /> {duration}</span>
          <Link className="button button--small button--quiet" to="/dashboard">EXIT CLASSROOM</Link>
        </div>
      </header>

      <div className="classroom-layout">
        <section className="class-stage panel-cut" ref={stageRef}>
          <GeometricBackground variant="stage" />
          <AmbientLighting tone="mixed" />
          <FloatingParticles count={8} />

          <div className="class-stage__bar">
            <div className="class-stage__title">
              <Brain size={16} /> <span>{educators[persona].name}</span>
              <small>{educators[persona].subject}</small>
            </div>
            <div className="class-stage__state">
              <span className={`state-pill is-${avatarState}`}>{avatarState}</span>
              {speaking && <button type="button" className="state-pill state-pill--stop" onClick={interrupt}><Stop size={13} /> Interrupt</button>}
            </div>
          </div>

          <div className="class-stage__main">
            <div className={`class-stage__avatar${cameraOn ? "" : " is-camera-off"}`}>
              {cameraOn ? (
                <SmartAvatar persona={persona} state={ask.isPending ? "thinking" : avatarState} mouth={speaking ? mouth : 0.04} />
              ) : (
                <div className="avatar-camera-off"><CameraOff size={28} /><p>Camera is off</p></div>
              )}
              <div className="class-stage__nameplate">
                <strong>{educators[persona].name}</strong>
                <span>Original AI Tutor educator · {educators[persona].note.toLowerCase()}</span>
              </div>
            </div>

            {boardOn && (
              <div className="class-stage__board">
                <div className="board-head">
                  <span><Screen size={15} /> Whiteboard</span>
                  <button type="button" onClick={clearBoard}>Clear</button>
                </div>
                <div className="board-canvas-wrap">
                  <div className="board-prompt">
                    <p className="board-prompt__eyebrow">Lesson focus</p>
                    <h3>{boardPrompt}</h3>
                    <ul>
                      <li>Ask for a step-by-step explanation.</li>
                      <li>Use voice or text in English, Hindi, or Hinglish.</li>
                      <li>Draw or note key ideas while the tutor speaks.</li>
                    </ul>
                  </div>
                  <canvas ref={boardRef} width={900} height={520} className="whiteboard whiteboard--lg" onPointerDown={startDraw} onPointerMove={moveDraw} onPointerUp={() => { draw.current = false; }} onPointerLeave={() => { draw.current = false; }} />
                </div>
              </div>
            )}
          </div>

          {captionsOn && (
            <div className="class-stage__captions" aria-live="polite">
              <span>LIVE CAPTIONS</span>
              <p>{caption}</p>
            </div>
          )}

          <div className="class-stage__controls">
            <button type="button" className={micOn ? "is-on" : ""} onClick={toggleMic}><span>{micOn ? <MicOff size={16} /> : <Mic size={16} />}</span>{micOn ? "Stop mic" : "Microphone"}</button>
            <button type="button" className={cameraOn ? "is-on" : ""} onClick={() => setCameraOn((value) => !value)}><span>{cameraOn ? <Camera size={16} /> : <CameraOff size={16} />}</span>{cameraOn ? "Camera on" : "Camera off"}</button>
            <button type="button" className={boardOn ? "is-on" : ""} onClick={() => setBoardOn((value) => !value)}><span><Screen size={16} /></span>Whiteboard</button>
            <button type="button" className={captionsOn ? "is-on" : ""} onClick={() => setCaptionsOn((value) => !value)}><span><FileText size={16} /></span>Captions</button>
            <button type="button" className={voiceOn ? "is-on" : ""} onClick={() => { setVoiceOn((value) => !value); if (voiceOn) interrupt(); }}><span>{voiceOn ? <Volume size={16} /> : <VolumeOff size={16} />}</span>{voiceOn ? "Voice on" : "Voice off"}</button>
            <button type="button" onClick={toggleFullscreen}><span><Expand size={16} /></span>Fullscreen</button>
            <button type="button" className="end-call" onClick={() => { interrupt(); recognizerRef.current?.abort(); setEnded(true); setAvatarState("idle"); }}><span><Close size={16} /></span>End session</button>
          </div>

          {(!voiceSupported || !sttSupported) && (
            <p className="class-stage__notice">
              {!sttSupported ? "Voice input needs browser speech recognition (Chrome/Edge). " : ""}
              {!voiceSupported ? "Voice playback is unavailable in this browser; captions and text still work." : "Text chat and captions remain available."}
            </p>
          )}
          {voiceError && <p className="form-error" role="alert">{voiceError}</p>}
        </section>

        <aside className="class-side">
          <section className="surface panel-cut">
            <p className="surface__label">Tutor setup</p>
            <div className="setup-grid">
              <label className="field">
                <span>Educator</span>
                <select value={persona} onChange={(event) => setPersona(event.target.value as EducatorId)}>
                  <option value="aarav">Modi (original)</option>
                  <option value="meera">Meera Iyer (original)</option>
                </select>
              </label>
              <label className="field">
                <span>Language</span>
                <select value={language} onChange={(event) => setLanguage(event.target.value as TutorLanguage)}>
                  <option value="en">English (India)</option>
                  <option value="hi">हिन्दी</option>
                  <option value="hinglish">Hinglish</option>
                </select>
              </label>
            </div>
            <p className="muted setup-note">
              Voice profile: <strong>AI Tutor original Indian male educator</strong> (warm, deep-mid, Hindi/Indian English, mentor tone). Browser TTS uses the closest installed voice; connect a TTS provider for full studio quality. No real-person imitation.
            </p>
            <div style={{marginTop:'.75rem'}}>
              <audio controls preload="metadata" src="/audio/tutor-sample.mp3" style={{width:'100%'}}>
                Your browser does not support audio playback.
              </audio>
              <small className="muted">Reference voice sample (from Documents). Dynamic answers need a TTS provider to match this voice/accent.</small>
            </div>
          </section>

          <section className="surface panel-cut class-chat">
            <p className="surface__label">Live conversation</p>
            <div className="chat-log" ref={logRef} role="log" aria-live="polite">
              {messages.map((message) => (
                <div key={message.id} className={`chat-msg chat-msg--${message.role}`}>
                  <div className="chat-msg__meta"><strong>{message.role === "tutor" ? educators[persona].name : "You"}</strong><span>{message.time}</span></div>
                  <p>{message.text}</p>
                </div>
              ))}
              {ask.isPending && <div className="chat-msg chat-msg--tutor is-thinking"><p><Spark size={14} /> Thinking…</p></div>}
            </div>
            <div className="chat-prompts">
              {quickPrompts.map((prompt) => <button key={prompt} type="button" onClick={() => send(prompt)} disabled={ask.isPending || ended}>{prompt}</button>)}
            </div>
            <form className="chat-compose" onSubmit={(event: FormEvent) => { event.preventDefault(); send(); }}>
              <input value={input} onChange={(event) => setInput(event.target.value)} placeholder={ended ? "Session ended" : listening ? "Listening…" : "Ask a question…"} aria-label="Ask a question" disabled={ended} />
              <button type="submit" disabled={!input.trim() || ask.isPending || ended} aria-label="Send"><Send size={16} /></button>
            </form>
          </section>

          <section className="surface panel-cut">
            <p className="surface__label"><Note size={15} /> Notes</p>
            <textarea className="note-box" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Write what you want to remember…" aria-label="Class notes" />
          </section>
        </aside>
      </div>
    </div>
  );
}

function ClockIcon() {
  return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
}
