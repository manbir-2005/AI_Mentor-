import type { Level } from "@ai-mentor/shared";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client";
import { useQuizHistory } from "../api/queries";
import { useAuth } from "../auth/AuthContext";
import { AsyncState } from "../components/AsyncState";
import { ArrowRight, Shield } from "../components/Icons";

interface Claim { skillKey: string; claimedLevel: Level }

export function PracticePage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const history = useQuizHistory();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const { data: profile } = useQuery({
    queryKey: ["onboarding"],
    queryFn: () => apiFetch<{ skillClaims: Claim[] }>("/onboarding/form"),
    retry: false,
  });

  async function start(skillKey: string, level: number) {
    setBusy(skillKey); setError("");
    try {
      const quiz = await apiFetch<{ quizId: string }>("/quiz/generate", {
        method: "POST", body: JSON.stringify({ skillKey, level: Math.max(1, level) }),
      });
      navigate(`/quiz/${quiz.quizId}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not start the quiz.");
    } finally { setBusy(""); }
  }

  return (
    <div className="page">
      <header className="page-head">
        <div><p className="eyebrow">Practice Arena</p><h1>Prove what you know</h1><p className="page-lead">AI-generated questions, scored on the server. Answer keys are never sent to your browser before you submit.</p></div>
        <span className="pill pill--accent"><Shield size={16} /> Server-side scoring</span>
      </header>
      {error && <p className="form-error" role="alert">{error}</p>}

      <section className="surface">
        <p className="surface__label">Available skill checks</p>
        <div className="proof-list skill-check-grid">
          {(profile?.skillClaims ?? []).filter((claim) => claim.claimedLevel > 0).map((claim) => (
            <div key={claim.skillKey}>
              <div><strong>{claim.skillKey.replaceAll("_", " ")}</strong><small className="muted">Claimed level {claim.claimedLevel} · 10 questions</small></div>
              <button type="button" className="button button--small" disabled={busy === claim.skillKey} onClick={() => void start(claim.skillKey, claim.claimedLevel)}>
                {busy === claim.skillKey ? "Preparing…" : <>START QUIZ <ArrowRight size={15} /></>}
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="surface section-gap">
        <p className="surface__label">Assessment history</p>
        <AsyncState loading={history.isPending} error={history.error} empty={history.data?.attempts.length === 0} emptyTitle="No attempts yet" emptyText="Take your first quiz to see results here." onRetry={() => void history.refetch()}>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Skill</th><th>Score</th><th>Result</th><th>Date</th></tr></thead>
              <tbody>
                {history.data?.attempts.map((attempt) => (
                  <tr key={attempt.quizId}>
                    <td>{attempt.skill}</td>
                    <td>{attempt.score}/{attempt.questionCount}</td>
                    <td><span className={attempt.passed ? "status status--pass" : "status"}>{attempt.passed ? "Passed" : "Retry recommended"}</span></td>
                    <td>{new Date(attempt.submittedAt).toLocaleDateString("en", { dateStyle: "medium" })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </AsyncState>
      </section>
      <p className="page-footnote">Signed in as {user?.email}</p>
    </div>
  );
}
