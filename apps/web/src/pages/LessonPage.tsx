import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { apiFetch, ApiClientError } from "../api/client";
import { useDashboard } from "../api/queries";
import { AsyncState } from "../components/AsyncState";
import { ArrowRight, Book, Check, Spark } from "../components/Icons";
import { TutorCard } from "../components/TutorCard";

interface Lesson {
  lessonId: string; skillKey: string; topic: string; verifiedLevel: number;
  content: { objectives: string; explanation: string; codeExamples: string; practice: string; summary: string };
  promptVersion: string;
}
interface CheckDelivery { quizId: string; questions: Array<{ questionId: string; prompt: string; options: string[] }> }
interface Outcome { score: number; questionCount: number; passed: boolean }

const parts: Array<[keyof Lesson["content"], string]> = [
  ["objectives", "Learning objectives"], ["explanation", "Explanation"], ["codeExamples", "Code examples"],
  ["practice", "Practice"], ["summary", "Key takeaways"],
];

export function LessonPage() {
  const { pathId, lessonId } = useParams();
  const [params] = useSearchParams();
  const topic = params.get("topic") ?? undefined;
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [errorText, setErrorText] = useState("");
  const [check, setCheck] = useState<CheckDelivery | null>(null);
  const [note, setNote] = useState(() => localStorage.getItem(`note:${lessonId}`) ?? "");
  const [bookmarked, setBookmarked] = useState(() => localStorage.getItem(`bookmark:${lessonId}`) === "1");
  const dash = useDashboard(pathId);

  const query = `/path/${pathId}/lessons/${encodeURIComponent(lessonId ?? "")}${topic ? `?topic=${encodeURIComponent(topic)}` : ""}`;
  const lessonQuery = useQuery({ queryKey: ["lesson", pathId, lessonId, topic], queryFn: () => apiFetch<Lesson>(query) });

  useEffect(() => { localStorage.setItem(`note:${lessonId}`, note); }, [note, lessonId]);
  useEffect(() => { localStorage.setItem(`bookmark:${lessonId}`, bookmarked ? "1" : "0"); }, [bookmarked, lessonId]);

  const startCheck = useMutation({
    mutationFn: () => apiFetch<CheckDelivery>(`/path/${pathId}/lessons/${encodeURIComponent(lessonId ?? "")}/check`, {
      method: "POST", body: JSON.stringify({ topic: lessonQuery.data!.topic }),
    }),
    onSuccess: (delivery) => { setCheck(delivery); setAnswers({}); },
    onError: (cause) => setErrorText(cause instanceof ApiClientError ? cause.message : "We couldn't start the check."),
  });
  const submitCheck = useMutation({
    mutationFn: () => apiFetch<Outcome>(`/quiz/${check!.quizId}/submit`, {
      method: "POST", body: JSON.stringify({ answers: Object.entries(answers).map(([questionId, selectedOption]) => ({ questionId, selectedOption })) }),
    }),
    onError: (cause) => setErrorText(cause instanceof ApiClientError ? cause.message : "We couldn't score that."),
  });
  const complete = useMutation({
    mutationFn: () => apiFetch("/learning/topics/complete", {
      method: "POST", body: JSON.stringify({ pathId, topic: lessonQuery.data!.topic }),
    }),
    onSuccess: () => void dash.refetch(),
    onError: (cause) => setErrorText(cause instanceof ApiClientError ? cause.message : "Could not mark this topic done."),
  });

  const items = dash.data?.items ?? [];
  const index = items.findIndex((item) => item.skillKey === lessonId);
  const previous = index > 0 ? items[index - 1] : null;
  const next = index >= 0 && index < items.length - 1 ? items[index + 1] : null;
  const lessonHref = (skillKey: string) => `/path/${pathId}/lessons/${encodeURIComponent(skillKey)}`;

  return (
    <div className="page lesson-shell">
      <header className="page-head">
        <div><p className="eyebrow">Learning environment</p><h1>{lessonQuery.data?.skillKey.replaceAll("_", " ") ?? "Lesson"}</h1><p className="page-lead">Distraction-free study material with your AI tutor beside you.</p></div>
        <span className="pill pill--accent"><Book size={16} /> {dash.data?.role ?? "Learning path"}</span>
      </header>
      {errorText && <p className="form-error" role="alert">{errorText}</p>}

      <div className="lesson-grid">
        <aside className="surface lesson-modules">
          <p className="surface__label">Course modules</p>
          <ol className="path-list">
            {items.map((item) => (
              <li key={item.skillKey} className={`${item.skillKey === lessonId ? "is-current" : ""} ${item.finished ? "is-finished" : ""}`}>
                <span className="path-list__number">{item.finished ? <Check size={14} /> : item.position}</span>
                <Link to={lessonHref(item.skillKey)}>{item.skillName}<small className="muted">{item.topicsDone}/{item.topicsTotal ?? "—"} topics</small></Link>
              </li>
            ))}
          </ol>
        </aside>

        <section className="surface lesson-main">
          <AsyncState loading={lessonQuery.isPending} error={lessonQuery.error} onRetry={() => void lessonQuery.refetch()}>
            {lessonQuery.data && (
              <>
                <p className="surface__label">{lessonQuery.data.topic} · LEVEL {lessonQuery.data.verifiedLevel}</p>
                {parts.map(([key, label]) => (
                  <article className="lesson-block" key={key}>
                    <h2>{label}</h2>
                    {key === "codeExamples" ? <pre>{lessonQuery.data.content[key]}</pre> : <p>{lessonQuery.data.content[key]}</p>}
                  </article>
                ))}

                <div className="lesson-check">
                  <div className="surface__head"><div><p className="surface__label">Practice this topic</p><h2>Five-question check</h2></div>
                    {!check && <button type="button" className="button button--small" disabled={startCheck.isPending} onClick={() => startCheck.mutate()}>START CHECK</button>}
                  </div>
                  {check && !submitCheck.data && (
                    <>
                      <ol className="question-list question-list--compact">
                        {check.questions.map((question, i) => (
                          <li key={question.questionId}><fieldset><legend><span>{i + 1}</span> {question.prompt}</legend>
                            <div className="option-grid">{question.options.map((option, oi) => (
                              <label key={oi} className={answers[question.questionId] === oi ? "is-selected" : ""}>
                                <input type="radio" name={question.questionId} checked={answers[question.questionId] === oi}
                                  onChange={() => setAnswers((current) => ({ ...current, [question.questionId]: oi }))} />{option}
                              </label>
                            ))}</div>
                          </fieldset></li>
                        ))}
                      </ol>
                      <button type="button" className="button button--small" disabled={Object.keys(answers).length < check.questions.length || submitCheck.isPending} onClick={() => submitCheck.mutate()}>SUBMIT ANSWERS</button>
                    </>
                  )}
                  {submitCheck.data && <p className="form-success">{submitCheck.data.score}/{submitCheck.data.questionCount} correct — {submitCheck.data.passed ? "topic marked done" : "try again when ready"}.</p>}
                </div>
              </>
            )}
          </AsyncState>
        </section>

        <aside className="class-side">
          <TutorCard skillKey={lessonId} level={lessonQuery.data?.verifiedLevel} />
          <section className="surface">
            <p className="surface__label"><Spark size={15} /> My notes</p>
            <textarea className="note-box" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Write a note — saved on this device" aria-label="Lesson notes" />
            <small className="muted">Saved automatically</small>
          </section>
          <section className="surface">
            <p className="surface__label">Bookmark</p>
            <button type="button" className="button button--small button--quiet" onClick={() => setBookmarked((v) => !v)}>{bookmarked ? "★ Saved to bookmarks" : "☆ Bookmark this lesson"}</button>
          </section>
        </aside>
      </div>

      <div className="lesson-footer">
        {previous ? <Link className="button button--quiet" to={lessonHref(previous.skillKey)}>← PREVIOUS</Link> : <span />}
        <button type="button" className="button" disabled={complete.isPending || !lessonQuery.data} onClick={() => complete.mutate()}>{complete.isPending ? "SAVING…" : "MARK AS COMPLETED"}</button>
        {next ? <Link className="button" to={lessonHref(next.skillKey)}>NEXT <ArrowRight size={16} /></Link> : <Link className="button" to="/dashboard">BACK TO DASHBOARD <ArrowRight size={16} /></Link>}
      </div>
    </div>
  );
}
