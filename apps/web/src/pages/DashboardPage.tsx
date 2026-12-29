import { useMutation, useQuery } from "@tanstack/react-query";
import type { Level, LearningSummary } from "@ai-mentor/shared";
import { useId, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiFetch, ApiClientError } from "../api/client";
import { useDashboard, useLearningSummary, useQuizHistory } from "../api/queries";
import { useAuth } from "../auth/AuthContext";
import { AsyncState } from "../components/AsyncState";
import { BookStack } from "../components/BookStack";
import { DemoModal } from "../components/DemoModal";
import { SmartAvatar } from "../components/avatars/SmartAvatar";
import { LiveTutorPreview } from "../components/LiveTutorPreview";
import {
  ArrowRight, Book, Calendar, Chart, Check, Clock, Download, FileText, Flame, PlayCircle, Route,
  Shield, Spark, Star, Target, Trophy, Users,
} from "../components/Icons";

interface Claim { skillKey: string; claimedLevel: Level }
interface Profile { skillClaims: Claim[]; targetRole?: string }
interface KpiCard {
  icon: typeof Chart;
  tone: "coral" | "champagne";
  value: string;
  label: string;
  delta: string;
  up: boolean;
  note: string;
  spark?: number[];
}

const levelNames = ["None", "Beginner", "Intermediate", "Advanced"] as const;

function greeting(): string {
  const hour = new Date().getHours();
  return hour < 12 ? "Good Morning" : hour < 17 ? "Good Afternoon" : "Good Evening";
}

function dayStreak(dates: string[]): number {
  const days = new Set(dates.map((value) => new Date(value).toDateString()));
  let streak = 0;
  const cursor = new Date();
  while (days.has(cursor.toDateString())) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function Sparkline({ values }: { values: number[] }) {
  const uid = useId().replaceAll(":", "");
  const max = Math.max(1, ...values);
  const points = values.map((value, index) => {
    const x = values.length === 1 ? 50 : (index / (values.length - 1)) * 100;
    const y = 28 - (value / max) * 22;
    return `${x},${y}`;
  });
  const line = points.join(" ");
  const area = `0,30 ${line} 100,30`;
  return (
    <span className="kpi__spark" aria-hidden="true">
      <svg viewBox="0 0 100 32" preserveAspectRatio="none">
        <defs>
          <linearGradient id={`${uid}-fill`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#F08A6A" stopOpacity=".35" />
            <stop offset="1" stopColor="#F08A6A" stopOpacity="0" />
          </linearGradient>
        </defs>
        <polygon points={area} fill={`url(#${uid}-fill)`} />
        <polyline points={line} fill="none" stroke="#F08A6A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
    </span>
  );
}

function CourseCover({ label }: { label: string }) {
  const uid = useId().replaceAll(":", "");
  const id = (name: string) => `${uid}-${name}`;
  return (
    <svg className="course-cover" viewBox="0 0 240 168" role="img" aria-label={`${label} course illustration`}>
      <defs>
        <linearGradient id={id("bg")} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#3B3A40" />
          <stop offset=".55" stopColor="#2A282E" />
          <stop offset="1" stopColor="#1F1E23" />
        </linearGradient>
        <linearGradient id={id("code")} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#F5A48A" />
          <stop offset="1" stopColor="#D06D52" />
        </linearGradient>
        <linearGradient id={id("chart")} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#D6B58A" stopOpacity=".85" />
          <stop offset="1" stopColor="#D6B58A" stopOpacity=".1" />
        </linearGradient>
        <radialGradient id={id("glow")}>
          <stop stopColor="#F08A6A" stopOpacity=".45" />
          <stop offset="1" stopColor="#F08A6A" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="240" height="168" fill={`url(#${id("bg")})`} />
      <g stroke="#E7E4E6" strokeOpacity=".06">
        {Array.from({ length: 9 }).map((_, index) => <path key={`v${index}`} d={`M${index * 30} 0v168`} />)}
        {Array.from({ length: 6 }).map((_, index) => <path key={`h${index}`} d={`M0 ${index * 30}h240`} />)}
      </g>
      <ellipse cx="198" cy="24" rx="70" ry="55" fill={`url(#${id("glow")})`} />

      <rect x="22" y="26" width="176" height="118" rx="9" fill="#232227" stroke="#E7E4E6" strokeOpacity=".14" />
      <rect x="22" y="26" width="176" height="19" rx="9" fill="#343238" />
      <circle cx="34" cy="35.5" r="2.6" fill="#F08A6A" />
      <circle cx="43" cy="35.5" r="2.6" fill="#D6B58A" />
      <circle cx="52" cy="35.5" r="2.6" fill="#E7E4E6" fillOpacity=".35" />

      <g>
        <rect x="34" y="56" width="16" height="4" rx="2" fill="#D6B58A" opacity=".8" />
        <rect x="54" y="56" width="54" height="4" rx="2" fill="#F08A6A" opacity=".8" />
        <rect x="112" y="56" width="30" height="4" rx="2" fill="#E7E4E6" opacity=".22" />
        <rect x="42" y="67" width="26" height="4" rx="2" fill="#E7E4E6" opacity=".3" />
        <rect x="72" y="67" width="62" height="4" rx="2" fill="#D6B58A" opacity=".55" />
        <rect x="42" y="78" width="42" height="4" rx="2" fill="#F08A6A" opacity=".6" />
        <rect x="88" y="78" width="20" height="4" rx="2" fill="#E7E4E6" opacity=".25" />
        <rect x="34" y="89" width="12" height="4" rx="2" fill="#E7E4E6" opacity=".3" />
        <rect x="50" y="89" width="76" height="4" rx="2" fill="#E7E4E6" opacity=".16" />
      </g>

      <g>
        <rect x="120" y="102" width="64" height="30" rx="5" fill="#2B2930" stroke="#E7E4E6" strokeOpacity=".1" />
        <path d="M126 124 136 116 144 120 154 108 164 112 178 105v19h-52z" fill={`url(#${id("chart")})`} opacity=".55" />
        <polyline points="126,124 136,116 144,120 154,108 164,112 178,105" fill="none" stroke="#D6B58A" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="154" cy="108" r="2.4" fill="#F7F6F3" />
      </g>

      <g>
        <rect x="172" y="94" width="34" height="34" rx="9" fill={`url(#${id("code")})`} />
        <rect x="172" y="94" width="34" height="34" rx="9" fill="none" stroke="#FFC9B6" strokeOpacity=".5" />
        <text x="189" y="116" textAnchor="middle" fill="#2C2B30" fontFamily="Plus Jakarta Sans, sans-serif" fontSize="13" fontWeight="800">AI</text>
      </g>

      <path d="M18 152h204" stroke="#E7E4E6" strokeOpacity=".08" />
      <text x="24" y="165" fill="#E7E4E6" fillOpacity=".55" fontFamily="Inter, sans-serif" fontSize="7" letterSpacing="1.6">{label.slice(0, 26).toUpperCase()}</text>
    </svg>
  );
}

export function DashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const dash = useDashboard();
  const summaryQuery = useLearningSummary();
  const historyQuery = useQuizHistory();
  const [notice, setNotice] = useState("");
  const [slide, setSlide] = useState(0);
  const [demoOpen, setDemoOpen] = useState(false);
  const { data: profile } = useQuery({
    queryKey: ["onboarding"],
    queryFn: () => apiFetch<Profile>("/onboarding/form"),
    retry: false,
  });

  const summary: LearningSummary | undefined = summaryQuery.data;
  const data = dash.data;
  const history = historyQuery.data?.attempts ?? [];
  const streak = useMemo(() => dayStreak(history.map((attempt) => attempt.submittedAt)), [history]);

  const defaultName = (() => {
    const raw = (user?.email.split("@")[0] ?? "Learner").trim();
    return raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : "Learner";
  })();
  const displayName = (() => {
    const stored = localStorage.getItem("ai-mentor.displayName");
    return stored?.trim() ? stored.trim() : defaultName;
  })();

  const startQuiz = useMutation({
    mutationFn: (claim: Claim) => apiFetch<{ quizId: string }>("/quiz/generate", {
      // The level comes from the saved claim on the server; the browser sends only the skill.
      method: "POST", body: JSON.stringify({ skillKey: claim.skillKey }),
    }),
    onSuccess: (quiz) => navigate(`/quiz/${quiz.quizId}`),
    onError: (cause) => setNotice(cause instanceof ApiClientError ? cause.message : "We couldn't start that quiz."),
  });

  const buildPath = useMutation({
    // {} = the role saved in onboarding or on the roles page; no role yet = Foundation view (pathId null).
    mutationFn: () => apiFetch<{ pathId: string | null }>("/path/generate", { method: "POST", body: "{}" }),
    onSuccess: (path) => (path.pathId ? navigate(`/path/${path.pathId}`) : navigate("/roles")),
    onError: (cause) => setNotice(cause instanceof ApiClientError ? cause.message : "We couldn't build the path."),
  });

  const proofQueue = (profile?.skillClaims ?? []).filter((claim) => {
    const verified = data?.skills.find((skill) => skill.skillKey === claim.skillKey)?.verifiedLevel ?? 0;
    return claim.claimedLevel > 0 && verified < claim.claimedLevel;
  });

  const next = data?.nextTopic;
  const currentSkill = data?.skills.find((skill) => skill.skillKey === next?.skillKey);
  const lessonHref = next
    ? `/path/${data!.pathId ?? "current"}/lessons/${encodeURIComponent(next.skillKey)}${next.topic ? `?topic=${encodeURIComponent(next.topic)}` : ""}`
    : "/roles";
  const accuracy = history.length ? Math.round(history.reduce((sum, attempt) => sum + (attempt.score / attempt.questionCount), 0) / history.length * 100) : 0;
  const recentScores = history.slice(0, 7).map((attempt) => Math.round((attempt.score / attempt.questionCount) * 100)).reverse();
  const points = (summary?.topicsDone ?? 0) * 150 + (summary?.quizzesPassed ?? 0) * 50;

  const scoreDelta = recentScores.length >= 2 ? recentScores[recentScores.length - 1] - recentScores[0] : 0;
  const rankPercent = summary?.rank && summary.cohortSize
    ? Math.max(1, Math.ceil((summary.rank / summary.cohortSize) * 100))
    : null;

  const kpis: KpiCard[] = [
    {
      icon: Chart, tone: "coral", value: `${data?.percentComplete ?? 0}%`, label: "Overall Performance",
      delta: `${scoreDelta >= 0 ? "+" : ""}${scoreDelta}%`, up: scoreDelta > 0,
      note: `${summary?.verifiedSkills ?? 0} of ${summary?.totalSkills ?? 0} skills verified`,
    },
    {
      icon: PlayCircle, tone: "coral", value: `${summary?.paths ?? 0}`, label: "Courses Enrolled",
      delta: `${data?.items.length ?? 0} path items`, up: false,
      note: "Active learning paths",
    },
    {
      icon: Target, tone: "coral", value: `${points}`, label: "Practice Points",
      delta: `${history.length} quiz${history.length === 1 ? "" : "zes"}`, up: false,
      note: `${accuracy}% average accuracy`,
    },
    {
      icon: Star, tone: "champagne", value: rankPercent ? `Top ${rankPercent}%` : "—", label: "in Your Batch",
      delta: "", up: false,
      note: `${summary?.cohortSize ?? 0} learner${summary?.cohortSize === 1 ? "" : "s"} · based on verified levels`,
      spark: [4, 5, 5, 6, 6, 7, 8],
    },
    {
      icon: Flame, tone: "coral", value: `${streak}-Day`, label: "Learning Streak",
      delta: "", up: false,
      note: streak > 0 ? "Consecutive active days" : "Finish a lesson today to start your streak",
    },
  ];

  const carousel = (data?.items ?? []).slice(0, 4);
  const safeSlide = Math.min(slide, Math.max(0, carousel.length - 1));
  const active = carousel[safeSlide];
  const activeSkill = data?.skills.find((skill) => skill.skillKey === active?.skillKey);
  const activeHref = data?.pathId && active
    ? `/path/${data.pathId}/lessons/${encodeURIComponent(active.skillKey)}`
    : lessonHref;
  const totalTopics = data?.items.reduce((sum, item) => sum + (item.topicsTotal ?? 0), 0) ?? 0;
  const certificateReady = Boolean(data?.items.length && data.items.every((item) => item.finished));
  const materialItems = (data?.items ?? []).slice(0, 2);

  return (
    <div className="page dash-page">
      {notice && <p className="form-error" role="alert">{notice}</p>}

      <section className="dash-hero" aria-label="Welcome">
        <div className="dash-hero__copy">
          <p className="dash-greeting">{greeting()}, {displayName}!</p>
          <h1>Your Personalized<br /><span className="dash-hero__highlight">Learning Journey</span> Awaits</h1>
          <p className="dash-hero__lead">Smarter learning. Better career. Powered by AI.</p>
          <div className="dash-hero__meta">
            <span>Target role: <strong>{profile?.targetRole && profile.targetRole !== "not_sure" ? profile.targetRole : "Not sure yet"}</strong></span>
            {(!profile?.targetRole || profile.targetRole === "not_sure") && <Link className="inline-link" to="/roles">See role fit ranking <ArrowRight size={14} /></Link>}
          </div>
          <div className="dash-hero__actions">
            <Link className="button" to={lessonHref}>Continue Learning <ArrowRight size={17} /></Link>
            <button className="button button--outline" type="button" onClick={() => setDemoOpen(true)}>
              <PlayCircle size={17} /> Watch Demo
            </button>
          </div>
        </div>

        <div className="dash-hero__art">
          <div className="dash-hero__artGlow" aria-hidden="true" />
          <BookStack />
        </div>

        <div className="dash-hero__tutor">
          <LiveTutorPreview
            skillKey={next?.skillKey}
            level={currentSkill?.verifiedLevel}
            topic={next?.topic ?? undefined}
            studentName={displayName}
          />
        </div>
      </section>

      <section className="kpi-grid" aria-label="Performance statistics">
        {kpis.map((card) => {
          const Icon = card.icon;
          return (
            <article className={`kpi kpi--${card.tone}`} key={card.label} title={card.note}>
              <span className="kpi__icon"><Icon size={20} /></span>
              <div className="kpi__body">
                <div className="kpi__valueRow">
                  <strong>{card.value}</strong>
                  {card.delta && <span className={`kpi__delta${card.up ? " is-up" : ""}`}>{card.delta}</span>}
                </div>
                <span className="kpi__label">{card.label}</span>
              </div>
              {card.spark && <Sparkline values={card.spark} />}
            </article>
          );
        })}
      </section>

      <AsyncState
        loading={dash.isPending || summaryQuery.isPending}
        error={dash.error ?? summaryQuery.error}
        empty={data?.items.length === 0 && !data.roleRankingLink}
        emptyTitle="Your path is clear"
        emptyText="Every topic in this path is finished. Choose another role to keep going."
        onRetry={() => { void dash.refetch(); void summaryQuery.refetch(); void historyQuery.refetch(); }}
      >
        {data && (
          <>
            {!data.pathId && data.role !== "Not sure yet" && (
              <div className="notice notice--inline">
                <span className="notice__icon"><Route size={16} /></span>
                <div><strong>Your path is ready to build.</strong><p>Ordered by prerequisites, importance and gap — with a reason for every step.</p></div>
                <button type="button" className="button button--small" disabled={buildPath.isPending} onClick={() => buildPath.mutate()}>
                  {buildPath.isPending ? "Building…" : "BUILD MY PATH"}
                </button>
              </div>
            )}

            <div className="dash-panels">
              <section className="surface recommended">
                <div className="panel-head">
                  <div className="panel-head__title">
                    <span className="panel-head__icon"><Star size={17} /></span>
                    <h2>Recommended for You</h2>
                  </div>
                  <Link to="/courses" className="view-all">View All <ArrowRight size={15} /></Link>
                </div>

                <div className="recommended__body">
                  <div className="recommended__media">
                    <div className="recommended__thumb">
                      <CourseCover label={active?.skillName ?? data.role} />
                    </div>
                    {carousel.length > 1 && (
                      <div className="carousel-dots" role="tablist" aria-label="Recommended courses">
                        {carousel.map((item, index) => (
                          <button
                            key={item.skillKey}
                            type="button"
                            role="tab"
                            aria-selected={safeSlide === index}
                            aria-label={`Show ${item.skillName}`}
                            className={safeSlide === index ? "is-active" : ""}
                            onClick={() => setSlide(index)}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="recommended__copy">
                    <span className="recommended__badge">Personalized</span>
                    <h3>
                      {active
                        ? `${active.skillName} ${activeSkill?.targetLevel ? `(${levelNames[Math.min(3, activeSkill.targetLevel)]})` : ""}`
                        : data.role}
                    </h3>
                    <p>
                      {active
                        ? `${active.gap ? `${active.gap} level gap · ` : ""}${active.topicsDone}/${active.topicsTotal ?? 0} topics complete. Your AI tutor adapts each lesson to your verified level.`
                        : "Your current path is complete. Pick a new direction to keep momentum."}
                    </p>
                    <div className="recommended__footer">
                      <div className="recommended__meta">
                        <span><Clock size={14} /> {active?.topicsTotal ? `${active.topicsTotal * 25} min est.` : "Self-paced"}</span>
                        <span><Target size={14} /> {data.role}</span>
                        <span><Shield size={14} /> {summary?.quizzesPassed ?? 0} quizzes passed</span>
                      </div>
                      <Link className="button button--small" to={activeHref}>Start Learning <ArrowRight size={15} /></Link>
                    </div>
                  </div>
                </div>
              </section>

              <section className="surface dash-progress">
                <div className="panel-head">
                  <div className="panel-head__title">
                    <span className="panel-head__icon"><Chart size={17} /></span>
                    <h2>Your Progress</h2>
                  </div>
                </div>
                <div className="progress-body">
                  <div className="progress-ring" style={{ ["--progress" as string]: `${data.percentComplete ?? 0}%` }}>
                    <div><strong>{data.percentComplete ?? 0}%</strong></div>
                  </div>
                  <ul className="progress-checklist">
                    <li className={(summary?.topicsDone ?? 0) > 0 ? "is-done" : ""}>
                      <span>{(summary?.topicsDone ?? 0) > 0 ? <Check size={13} /> : null}</span>
                      <em>Concepts Learned</em>
                      <b>{summary?.topicsDone ?? 0}/{totalTopics || "—"}</b>
                    </li>
                    <li className={(summary?.quizzesTaken ?? 0) > 0 ? "is-done" : ""}>
                      <span>{(summary?.quizzesTaken ?? 0) > 0 ? <Check size={13} /> : null}</span>
                      <em>Practice Completed</em>
                      <b>{summary?.quizzesTaken ?? 0} taken</b>
                    </li>
                    <li className={(summary?.quizzesPassed ?? 0) > 0 ? "is-done" : ""}>
                      <span>{(summary?.quizzesPassed ?? 0) > 0 ? <Check size={13} /> : null}</span>
                      <em>Quizzes Passed</em>
                      <b>{summary?.quizzesPassed ?? 0}/{Math.max(summary?.quizzesTaken ?? 0, summary?.quizzesPassed ?? 0)}</b>
                    </li>
                    <li className={certificateReady ? "is-done" : ""}>
                      <span>{certificateReady ? <Check size={13} /> : null}</span>
                      <em>Certificate Ready</em>
                      <b className="progress-checklist__award">{certificateReady ? "Ready" : "Locked"} <Trophy size={13} /></b>
                    </li>
                  </ul>
                </div>
              </section>

              <section className="surface quick-actions">
                <div className="panel-head">
                  <div className="panel-head__title">
                    <span className="panel-head__icon"><Spark size={17} /></span>
                    <h2>Quick Actions</h2>
                  </div>
                </div>
                <div className="quick-grid">
                  <Link to="/practice"><span className="quick-grid__icon"><Target size={17} /></span><span>Take a Quiz</span><ArrowRight size={16} /></Link>
                  <Link to="/classroom"><span className="quick-grid__icon"><Users size={17} /></span><span>Join Live Class</span><ArrowRight size={16} /></Link>
                  <Link to="/performance"><span className="quick-grid__icon"><Chart size={17} /></span><span>View Analytics</span><ArrowRight size={16} /></Link>
                  <Link to="/courses"><span className="quick-grid__icon"><Book size={17} /></span><span>Browse Courses</span><ArrowRight size={16} /></Link>
                </div>
              </section>
            </div>

            <div className="dash-bottom">
              <section className="surface study-materials">
                <div className="panel-head">
                  <div className="panel-head__title">
                    <span className="panel-head__icon"><Book size={17} /></span>
                    <h2>Your Study Materials</h2>
                  </div>
                  <Link to="/resources" className="view-all">View All <ArrowRight size={15} /></Link>
                </div>
                <div className="material-grid">
                  {materialItems.map((item) => (
                    <Link className="material-card" key={item.skillKey} to={`/path/${data.pathId ?? "current"}/lessons/${encodeURIComponent(item.skillKey)}`} title={`Open ${item.skillName} materials`}>
                      <span className="material-card__icon"><FileText size={19} /></span>
                      <span className="material-card__copy">
                        <strong>{item.skillName}</strong>
                        <small>{item.topicsTotal != null ? `${item.topicsDone}/${item.topicsTotal} topics · notes saved` : "Up next · open lesson"}</small>
                      </span>
                      <span className="material-card__download"><Download size={15} /></span>
                    </Link>
                  ))}
                  <Link className="material-card material-card--library" to="/resources" title="Open the study library">
                    <span className="material-card__icon"><Book size={19} /></span>
                    <span className="material-card__copy">
                      <strong>Study library</strong>
                      <small>All notes & practice sets</small>
                    </span>
                    <span className="material-card__download"><ArrowRight size={15} /></span>
                  </Link>
                </div>
              </section>

              <section className="surface upcoming-session">
                <div className="panel-head">
                  <div className="panel-head__title">
                    <span className="panel-head__icon"><Calendar size={17} /></span>
                    <h2>Upcoming Live Session</h2>
                  </div>
                  <Link to="/classroom" className="view-all">View All <ArrowRight size={15} /></Link>
                </div>
                <div className="session-card">
                  <div className="session-card__portrait" aria-hidden="true">
                    <SmartAvatar persona="aarav" state="smiling" mouth={0.08} />
                  </div>
                  <div className="session-card__copy">
                    <strong>Live Session with Modi</strong>
                    <p>{next?.skillName ?? "Your next lesson"} · AI educator</p>
                    <small><Clock size={13} /> Ready when you are</small>
                  </div>
                  <Link className="button button--small session-card__join" to="/classroom">Join Session <ArrowRight size={15} /></Link>
                </div>
              </section>

              <section className="surface career-growth">
                <div className="panel-head">
                  <div className="panel-head__title">
                    <span className="panel-head__icon"><Chart size={17} /></span>
                    <h2>Career Growth</h2>
                  </div>
                </div>
                <div className="growth-score">
                  <strong>{scoreDelta >= 0 ? "+" : ""}{scoreDelta}%</strong>
                  <span className="growth-score__trend" aria-hidden="true"><Chart size={16} /></span>
                  <span className="growth-score__bars" aria-hidden="true">
                    {(recentScores.length ? recentScores : [22, 34, 30, 46, 58, 64, 78]).slice(-7).map((value, index) => (
                      <i key={index} style={{ height: `${Math.max(12, value)}%` }} />
                    ))}
                    <Trophy size={22} className="growth-trophy" />
                  </span>
                </div>
                <p className="growth-copy">
                  {history.length
                    ? "Improvement in your learning score across recent quizzes."
                    : "Take your first quiz to start measuring learning growth."}
                </p>
              </section>
            </div>

            {proofQueue.length > 0 && (
              <section className="surface proof-card" id="proof">
                <div className="surface__head">
                  <p className="surface__label"><Shield size={16} /> PROVE YOUR SKILLS</p>
                  <span className="pill">{proofQueue.length} TO VERIFY</span>
                </div>
                <ul className="proof-list">
                  {proofQueue.map((claim) => (
                    <li key={claim.skillKey}>
                      <div><strong>{claim.skillKey.replaceAll("_", " ")}</strong><small className="muted">Claimed level {claim.claimedLevel}</small></div>
                      <button type="button" className="button button--small" disabled={startQuiz.isPending} onClick={() => startQuiz.mutate(claim)}>TAKE QUIZ <ArrowRight size={15} /></button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </AsyncState>

      <DemoModal open={demoOpen} onClose={() => setDemoOpen(false)} />
    </div>
  );
}
