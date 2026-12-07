import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import Live2DAvatar, { TutorState } from "./components/Live2DAvatar";

type Message = { role: "student" | "tutor"; text: string };

const MODEL_URL = "/avatars/modi-inspired/modi.model3.json";

function getTutorAnswer(question: string) {
  // Demo fallback only. Replace with your authenticated AI backend.
  return `Bahut achha sawaal! ${question} Is concept ko simple example se samajhte hain. Pehle iska basic idea dekhenge, phir ek practical example aur uske baad aap ek chhota sa question solve karenge.`;
}

export default function App() {
  const [state, setState] = useState<TutorState>("idle");
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([
    { role: "tutor", text: "Namaste! Aaj hum milkar kuch naya seekhenge. Aap apna sawaal poochhiye." }
  ]);
  const [modelError, setModelError] = useState("");
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [language, setLanguage] = useState("hi-IN");
  const [busy, setBusy] = useState(false);
  const recognitionRef = useRef<any>(null);

  const handleModelError = useCallback((message: string) => setModelError(message), []);

  const stopSpeaking = useCallback(() => {
    window.speechSynthesis?.cancel();
    setState("idle");
    setBusy(false);
  }, []);

  const speak = useCallback((text: string) => {
    if (!voiceEnabled || !("speechSynthesis" in window)) {
      setState("idle");
      setBusy(false);
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language;
    utterance.rate = 0.94;
    utterance.pitch = 1;
    utterance.onstart = () => setState("speaking");
    utterance.onend = () => {
      setState("idle");
      setBusy(false);
    };
    utterance.onerror = () => {
      setState("idle");
      setBusy(false);
    };
    window.speechSynthesis.speak(utterance);
  }, [language, voiceEnabled]);

  useEffect(() => () => {
    window.speechSynthesis?.cancel();
    recognitionRef.current?.stop?.();
  }, []);

  async function submitQuestion(event?: FormEvent) {
    event?.preventDefault();
    const text = question.trim();
    if (!text || busy) return;

    setQuestion("");
    setMessages(prev => [...prev, { role: "student", text }]);
    setState("thinking");
    setBusy(true);

    try {
      // Replace this demo response with POST /api/tutor/ask.
      // Send courseId, lessonId, studentProfile and conversation history
      // from your real EduGenie application.
      const answer = getTutorAnswer(text);
      setMessages(prev => [...prev, { role: "tutor", text: answer }]);
      speak(answer);
    } catch {
      setMessages(prev => [...prev, {
        role: "tutor",
        text: "Maaf kijiye, abhi response generate nahi ho paaya. Dobara try kariye."
      }]);
      setState("idle");
      setBusy(false);
    }
  }

  function startListening() {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setMessages(prev => [...prev, {
        role: "tutor",
        text: "Is browser mein speech recognition available nahi hai. Aap type karke sawaal poochh sakte hain."
      }]);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = language;
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.onstart = () => setState("listening");
    recognition.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      setQuestion(transcript);
      setState("idle");
    };
    recognition.onerror = () => setState("idle");
    recognition.onend = () => {
      if (state === "listening") setState("idle");
    };
    recognitionRef.current = recognition;
    recognition.start();
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-mark">✦</div>
        <div>
          <strong>EduGenie</strong>
          <small>Learn · Practice · Grow</small>
        </div>
        <div className="topbar-spacer" />
        <span className="course-pill">Machine Learning · Lesson 01</span>
        <span className="live-pill"><i /> AI TUTOR</span>
      </header>

      <section className="classroom">
        <section className="educator-panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">YOUR PERSONAL AI EDUCATOR</span>
              <h1>Learn with your AI Tutor</h1>
              <p>Ask questions. Explore concepts. Learn at your own pace.</p>
            </div>
            <span className={`state-pill ${state}`}>{state.toUpperCase()}</span>
          </div>

          <Live2DAvatar
            modelUrl={MODEL_URL}
            state={state}
            onError={handleModelError}
          />

          {modelError && (
            <div className="model-error">
              <strong>Avatar model not found</strong>
              <span>{modelError}</span>
              <small>Place your exported Live2D model in public/avatars/modi-inspired/.</small>
            </div>
          )}

          <div className="educator-caption">
            <span className="sound-bars"><i /><i /><i /><i /><i /></span>
            {state === "speaking" ? "Your tutor is explaining…" :
             state === "listening" ? "Listening to your question…" :
             state === "thinking" ? "Preparing an explanation…" :
             "Namaste! What would you like to learn today?"}
          </div>

          <div className="stage-controls">
            <button onClick={startListening} title="Ask by voice">🎙 Voice question</button>
            <button onClick={() => setState("explaining")}>✋ Explain gesture</button>
            <button onClick={() => setState("happy")}>☺ Encourage</button>
            <button className="stop-button" onClick={stopSpeaking}>■ Stop</button>
          </div>
        </section>

        <aside className="learning-panel">
          <div className="chat-heading">
            <div>
              <span className="eyebrow">LIVE CLASSROOM</span>
              <h2>Ask your tutor</h2>
            </div>
            <span className="online-dot">● Online</span>
          </div>

          <div className="language-row">
            <label htmlFor="language">Teaching language</label>
            <select id="language" value={language} onChange={e => setLanguage(e.target.value)}>
              <option value="hi-IN">Hindi</option>
              <option value="en-IN">English (India)</option>
            </select>
            <label className="voice-toggle">
              <input type="checkbox" checked={voiceEnabled} onChange={e => setVoiceEnabled(e.target.checked)} />
              Voice
            </label>
          </div>

          <div className="messages">
            {messages.map((message, index) => (
              <div className={`message ${message.role}`} key={index}>
                <span className="message-role">{message.role === "tutor" ? "AI Tutor" : "You"}</span>
                <p>{message.text}</p>
              </div>
            ))}
          </div>

          <form className="question-form" onSubmit={submitQuestion}>
            <textarea
              value={question}
              onChange={e => setQuestion(e.target.value)}
              onKeyDown={e => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void submitQuestion();
                }
              }}
              placeholder="Ask anything about this lesson…"
              rows={2}
            />
            <button type="submit" disabled={busy || !question.trim()}>
              {busy ? "…" : "Send ↗"}
            </button>
          </form>

          <div className="privacy-note">
            Demo voice uses the browser's available system voice. It is not an imitation of any real person's voice.
          </div>
        </aside>
      </section>
    </main>
  );
}
