import { useDashboard, useLearningSummary, useQuizHistory } from "../api/queries";
import { AsyncState } from "../components/AsyncState";
import { ArrowRight, Chart } from "../components/Icons";
import { Link } from "react-router-dom";

export function PerformancePage() {
  const dash = useDashboard();
  const summary = useLearningSummary();
  const history = useQuizHistory();
  const attempts = history.data?.attempts ?? [];

  const bySkillMap = attempts.reduce<Record<string, { label: string; total: number; count: number }>>((acc, attempt) => {
    const key = attempt.skill;
    acc[key] ??= { label: attempt.skill, total: 0, count: 0 };
    acc[key].total += Math.round((attempt.score / attempt.questionCount) * 100);
    acc[key].count += 1;
    return acc;
  }, {});
  const bySkill = Object.values(bySkillMap).map((value) => ({ label: value.label, accuracy: Math.round(value.total / value.count) }));

  const accuracy = attempts.length ? Math.round(attempts.reduce((sum, a) => sum + a.score / a.questionCount, 0) / attempts.length * 100) : 0;

  return (
    <div className="page">
      <header className="page-head">
        <div><p className="eyebrow">Performance Analytics</p><h1>Your learning, measured</h1><p className="page-lead">Every figure comes from your quiz results, verified skills and saved paths — no decorative charts.</p></div>
        <Link to="/practice" className="button button--small">PRACTICE MORE <ArrowRight size={15} /></Link>
      </header>

      <div className="kpi-grid">
        <article className="kpi"><div className="kpi__head"><span className="kpi__icon"><Chart size={20} /></span></div><strong>{dash.data?.percentComplete ?? 0}%</strong><span className="kpi__label">Skill proficiency</span><small>{summary.data?.verifiedSkills ?? 0} verified skills</small></article>
        <article className="kpi"><div className="kpi__head"><span className="kpi__icon"><Chart size={20} /></span></div><strong>{accuracy}%</strong><span className="kpi__label">Quiz accuracy</span><small>{attempts.length} submitted attempts</small></article>
        <article className="kpi"><div className="kpi__head"><span className="kpi__icon"><Chart size={20} /></span></div><strong>{summary.data?.topicsDone ?? 0}</strong><span className="kpi__label">Lessons completed</span><small>from topic progress</small></article>
        <article className="kpi"><div className="kpi__head"><span className="kpi__icon"><Chart size={20} /></span></div><strong>{summary.data?.rank ? `#${summary.data.rank}` : "—"}</strong><span className="kpi__label">Batch rank</span><small>of {summary.data?.cohortSize ?? 0} learners</small></article>
      </div>

      <div className="two-column section-gap">
        <section className="surface">
          <p className="surface__label">Topic proficiency</p>
          <AsyncState loading={summary.isPending} error={summary.error} empty={bySkill.length === 0} emptyTitle="No quiz data yet" emptyText="Your topic accuracy appears after your first quiz." onRetry={() => void summary.refetch()}>
            <div className="bar-chart">
              {bySkill.map((skill) => (
                <div key={skill.label}><span>{skill.label}</span><div className="bar-chart__track"><i style={{ width: `${skill.accuracy}%` }} /></div><strong>{skill.accuracy}%</strong></div>
              ))}
            </div>
          </AsyncState>
        </section>
        <section className="surface">
          <p className="surface__label">Assessment history</p>
          <AsyncState loading={history.isPending} error={history.error} empty={attempts.length === 0} emptyTitle="No assessments yet" onRetry={() => void history.refetch()}>
            <ol className="timeline">
              {attempts.map((attempt) => (
                <li key={attempt.quizId}><span className={attempt.passed ? "status status--pass" : "status"}>{attempt.passed ? "PASS" : "RETRY"}</span><div><strong>{attempt.skill}</strong><small>{attempt.score}/{attempt.questionCount} · {new Date(attempt.submittedAt).toLocaleDateString("en", { dateStyle: "medium" })}</small></div></li>
              ))}
            </ol>
          </AsyncState>
        </section>
      </div>
    </div>
  );
}
