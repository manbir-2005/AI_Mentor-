import { useEffect, useRef, type MouseEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import { useReviews, useSiteStats } from "../api/queries";
import { AsyncState } from "../components/AsyncState";
import { BookStack } from "../components/BookStack";
import { SmartAvatar } from "../components/avatars/SmartAvatar";
import { CountUp } from "../components/CountUp";
import { ArrowRight, ArrowUpRight, Book, Chart, Check, Compass, PlayCircle, Route, Shield, Spark, Target, Users } from "../components/Icons";
import { AmbientLighting, FloatingParticles, GeometricBackground, ShaderBackground } from "../components/visuals/VisualSystem";
import { useReveal } from "../hooks/useReveal";

const roles = [
  "DevOps Engineer", "Full-Stack Web", "Backend Development", "AI & ML",
  "Data Analyst", "Cybersecurity", "Software Engineer",
];

const layers = [
  { id: "01", name: "Presentation", text: "One responsive React app carries every screen — onboarding, quiz, path, dashboard and lesson. Keyboard-first, 360px and up.", tag: "6 SCREENS" },
  { id: "02", name: "API edge", text: "Express validates every body with Zod, signs JWTs, checks ownership, applies rate limits and serves one error contract.", tag: "JWT · RBAC" },
  { id: "03", name: "Domain", text: "Gaps, path ordering, role fit and quiz scoring are plain deterministic code. Identical inputs always produce identical output.", tag: "NO AI CALL" },
  { id: "04", name: "AI content plane", text: "Gemini writes, Groq backs up. Every answer passes structure, safety and relevance checks before it is ever saved.", tag: "3 RETRIES" },
  { id: "05", name: "Data & operations", text: "PostgreSQL is the system of record across 12 SRS tables. Redis holds disposable counters and cache — never learner data.", tag: "12 TABLES" },
];

const flow = [
  ["P1", "PROFILE"], ["P2", "ASSESS"], ["P3", "CAREER"],
  ["P4", "GENERATE"], ["P5", "CHECK"], ["P6", "DASHBOARD"],
];

const rules = [
  ["Deterministic where it counts", "Quiz scoring, fit, gaps and ordering run in code — never in a model."],
  ["AI output is untrusted", "Schema, safety and relevance gates run before anything is saved or shown."],
  ["No personal data in prompts", "Only skill keys, levels and topic names ever leave the API."],
  ["Answer keys stay server-side", "The browser sees questions and options. Never the key or explanation."],
  ["A check only marks done", "Passing a lesson check moves the next topic. It never raises a verified level."],
  ["Saved work stays saved", "Outlines and lessons are cached by skill, level and prompt version."],
];

const marquee = "PROVE YOUR SKILLS  ·  FOLLOW A REAL PATH  ·  LEARN SOMETHING THAT STICKS  ·  ";

export function LandingPage() {
  const { hash } = useLocation();
  const heroRef = useRef<HTMLElement>(null);
  const statsQuery = useSiteStats();
  const reviewsQuery = useReviews();
  const stats = statsQuery.data;
  const reviews = reviewsQuery.data?.reviews ?? [];

  useReveal(stats, reviews.length);

  useEffect(() => {
    if (!hash) return;
    document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [hash]);

  const spotlight = (event: MouseEvent<HTMLElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--mx", `${event.clientX - rect.left}px`);
    event.currentTarget.style.setProperty("--my", `${event.clientY - rect.top}px`);
  };

  return (
    <div className="landing">
      <section className="hero" ref={heroRef} onMouseMove={spotlight}>
        <ShaderBackground intensity={1} className="hero__shader" />
        <GeometricBackground variant="hero" />
        <AmbientLighting tone="mixed" />
        <FloatingParticles count={12} className="hero__particles" />
        <div className="hero__inner">
          <div className="hero__copy">
            <p className="eyebrow"><span className="eyebrow__bar" /> AI-POWERED EDTECH PLATFORM</p>
            <h1>
              KNOW WHERE<br />YOU STAND.<br />
              <span className="hero__accent">LEARN WHAT'S<br />NEXT.</span>
            </h1>
            <p className="hero__lead">
              AI Tutor turns your real skills into a personalized learning journey — with AI-generated
              lessons, honest progress, and a live tutor that explains the moment you get stuck.
            </p>
            <div className="hero__actions">
              <Link to="/register" className="button button--large">START LEARNING <ArrowRight size={18} /></Link>
              <Link to="/login" className="button button--outline button--large"><PlayCircle size={18} /> EXPLORE PLATFORM</Link>
            </div>
            <ul className="hero__facts">
              <li><Check size={15} /> 7 career paths</li>
              <li><Check size={15} /> Real quiz-verified progress</li>
              <li><Check size={15} /> Live AI tutor in EN / HI / Hinglish</li>
            </ul>
          </div>

          <div className="hero__visual">
            <div className="visual-frame" aria-hidden="true" />
            <div className="hero__artWrap">
              <BookStack />
            </div>
            <div className="console console--main hero__productCard">
              <div className="console__head">
                <span className="console__dot" /> LEARNER DASHBOARD <span className="console__live">LIVE</span>
              </div>
              <div className="console__row">
                <div><small>TARGET ROLE</small><strong>DEVOPS ENGINEER</strong></div>
                <div><small>VERIFIED</small><strong>02 / 08</strong></div>
              </div>
              <div className="console__meter"><i /></div>
              <ul className="console__steps">
                <li className="is-done"><span>01</span> LINUX <em>PROVEN</em></li>
                <li className="is-current"><span>02</span> DOCKER <em>NEXT</em></li>
                <li><span>03</span> KUBERNETES <em>GAP 2</em></li>
              </ul>
              <div className="console__foot">AI LESSONS · REAL QUIZZES · SAVED PROGRESS</div>
            </div>
            <div className="console console--float console--float-a">
              <Spark size={16} /> AI TUTOR <strong>LIVE</strong>
            </div>
            <div className="console console--float console--float-b">
              <Shield size={16} /> ANSWER KEY <strong>SERVER ONLY</strong>
            </div>
          </div>
        </div>
        <div className="hero__marquee" aria-hidden="true">
          <div className="hero__marquee-track">{marquee.repeat(6)}</div>
        </div>
      </section>

      <section className="stats-strip" aria-label="Live platform numbers">
        {[
          ["LEARNERS", stats?.learners ?? 0, "real accounts"],
          ["ROLES", stats?.roles ?? 0, "seed-defined paths"],
          ["SKILLS", stats?.skills ?? 0, "in the catalog"],
          ["REVIEWS", stats?.reviews ?? 0, `${stats?.averageRating ?? 0} / 5 average`],
        ].map(([label, value, note]) => (
          <div className="stat-block" key={String(label)} data-reveal>
            <strong><CountUp value={Number(value)} /></strong>
            <span>{label}</span>
            <small>{note}</small>
          </div>
        ))}
      </section>

      <section className="section section--showcase" id="product">
        <div className="section__head" data-reveal>
          <p className="eyebrow"><span className="eyebrow__bar" /> PRODUCT PREVIEW</p>
          <h2>A DASHBOARD THAT FEELS<br />AS SMART AS IT LOOKS.</h2>
          <p>AI Tutor brings your path, progress, quizzes, and tutor into one calm workspace. Every card reflects real learner data.</p>
        </div>
        <div className="showcase-grid">
          <article className="showcase-card showcase-card--wide" data-reveal>
            <div className="showcase-card__visual showcase-card__visual--dashboard">
              <div className="mini-ui">
                <div className="mini-ui__side"><i /><i /><i /><i /><i /></div>
                <div className="mini-ui__main">
                  <div className="mini-ui__hero"><span /><span /></div>
                  <div className="mini-ui__kpis"><i /><i /><i /><i /></div>
                  <div className="mini-ui__panels"><b /><b /></div>
                </div>
              </div>
            </div>
            <div className="showcase-card__copy">
              <span className="recommended__badge">DASHBOARD</span>
              <h3>Everything in one view</h3>
              <p>Performance, next lesson, progress, and quick actions — arranged so you always know what to do next.</p>
            </div>
          </article>
          <article className="showcase-card" data-reveal>
            <div className="showcase-card__icon"><Spark size={24} /></div>
            <h3>AI-generated courses</h3>
            <p>Outlines and lessons are generated for your level, then saved so you can return without waiting.</p>
          </article>
          <article className="showcase-card" data-reveal>
            <div className="showcase-card__icon"><Users size={24} /></div>
            <h3>Live AI tutor</h3>
            <p>An animated educator explains concepts, listens to questions, and responds with context from your lesson.</p>
          </article>
          <article className="showcase-card" data-reveal>
            <div className="showcase-card__icon"><Chart size={24} /></div>
            <h3>Real analytics</h3>
            <p>Accuracy, completion, quiz history and rank come from your actual learning record — not demo charts.</p>
          </article>
        </div>
      </section>

      <section className="section section--inside" id="inside">
        <div className="section__head" data-reveal>
          <p className="eyebrow"><span className="eyebrow__bar" /> INSIDE THE SYSTEM</p>
          <h2>NOT A BLACK BOX.<br />FIVE LAYERS, ONE JOB EACH.</h2>
          <p>Every number on this page comes from the running database. Here is what actually sits behind the interface.</p>
        </div>
        <div className="layer-stack">
          {layers.map((layer) => (
            <article className="layer" key={layer.id} data-reveal>
              <span className="layer__id">{layer.id}</span>
              <div className="layer__body"><h3>{layer.name}</h3><p>{layer.text}</p></div>
              <span className="layer__tag">{layer.tag}</span>
            </article>
          ))}
        </div>
        <div className="data-spine" data-reveal>
          <div><span>POSTGRESQL</span><strong>SYSTEM OF RECORD</strong><small>{stats?.paths ?? 0} paths · {stats?.quizzes ?? 0} quizzes · {stats?.outlines ?? 0} outlines · {stats?.lessons ?? 0} lessons saved</small></div>
          <div><span>REDIS</span><strong>DISPOSABLE STATE</strong><small>Rate counters and rebuildable cache. No learner record lives here.</small></div>
          <div><span>PROMPTS</span><strong>VERSIONED</strong><small>Changing the prompt version retires old saved content instead of mixing it.</small></div>
        </div>
      </section>

      <section className="section section--how" id="how">
        <div className="section__head" data-reveal>
          <p className="eyebrow"><span className="eyebrow__bar" /> THE FLOW</p>
          <h2>FROM PROFILE TO PROOF<br />IN FOUR MOVES.</h2>
        </div>
        <div className="flow-strip" data-reveal>
          {flow.map(([code, name]) => <div key={code}><span>{code}</span>{name}</div>)}
        </div>
        <div className="step-grid">
          {[
            ["01", "Tell us where you are", "Qualification, tools, syllabus and a role — or an honest 'not sure yet'."],
            ["02", "Prove what you know", "Ten questions at your claimed level. Six correct keeps it. A lower score finds the right starting level."],
            ["03", "Follow a path with reasons", "Prerequisites first, then importance, then gap. Every item explains itself in one line."],
            ["04", "Learn one topic at a time", "A five-part lesson, a five-question check, and your place saved for tomorrow."],
          ].map(([number, title, text]) => (
            <article className="step-card" key={number} data-reveal>
              <span className="step-card__number">{number}</span>
              <h3>{title}</h3><p>{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="section section--rules" id="rules">
        <div className="section__head" data-reveal>
          <p className="eyebrow"><span className="eyebrow__bar" /> THE RULES</p>
          <h2>BUILT SO YOU CAN<br />TRUST THE PLAN.</h2>
        </div>
        <div className="rule-grid">
          {rules.map(([title, text], index) => (
            <article key={title} data-reveal>
              <span>{String(index + 1).padStart(2, "0")}</span>
              <div><h3>{title}</h3><p>{text}</p></div>
            </article>
          ))}
        </div>
      </section>

      <section className="section section--roles" id="roles">
        <div className="section__head" data-reveal>
          <p className="eyebrow"><span className="eyebrow__bar" /> CAREER PATHS</p>
          <h2>SEVEN DIRECTIONS.<br />CHANGE ONE ANYTIME.</h2>
          <p>Each role is a data file: skills, target levels, importance and prerequisites. Proven skills carry over when you switch.</p>
        </div>
        <div className="role-grid">
          {roles.map((role, index) => (
            <Link to="/register" className="role-tile" key={role} data-reveal>
              <span>{String(index + 1).padStart(2, "0")}</span>
              <strong>{role}</strong>
              <ArrowUpRight size={18} />
            </Link>
          ))}
        </div>
      </section>

      <section className="undecided" data-reveal>
        <div><Compass size={30} /><p className="eyebrow">NOT SURE YET?</p></div>
        <h2>THAT'S A STARTING POINT, NOT A DEAD END.</h2>
        <p>Rate six foundation skills and the system ranks all seven paths by fit. Choose now, or later — nothing is lost.</p>
        <Link to="/register" className="button button--light">EXPLORE MY OPTIONS <ArrowRight size={17} /></Link>
      </section>

      <section className="section section--reviews" id="reviews">
        <div className="section__head" data-reveal>
          <p className="eyebrow"><span className="eyebrow__bar" /> FROM REAL LEARNERS</p>
          <h2>{reviews.length > 0 ? `${reviews.length} REVIEWS. NO GARNISH.` : "REVIEWS FROM REAL LEARNERS."}</h2>
          <p>Stored in the same database as every account, path and lesson on this page.</p>
        </div>
        <AsyncState
          loading={reviewsQuery.isPending}
          error={reviewsQuery.error}
          empty={reviews.length === 0}
          emptyTitle="No reviews yet"
          emptyText="Be the first learner to leave one."
          onRetry={() => void reviewsQuery.refetch()}
        >
          <div className="review-grid">
            {reviews.map((review) => (
              <article className="review" key={review.id} data-reveal>
                <div className="review__top">
                  <span className="stars" aria-label={`${review.rating} out of 5`}>{"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}</span>
                  <small>{new Date(review.createdAt).toLocaleDateString("en", { month: "short", year: "numeric" })}</small>
                </div>
                <h3>{review.title}</h3>
                <p>{review.body}</p>
                <footer><span>{review.author}</span><small>{review.role}</small></footer>
              </article>
            ))}
          </div>
        </AsyncState>
      </section>

      <section className="section section--tutorShow" id="tutor-showcase">
        <div className="tutorShow-grid">
          <div className="tutorShow__visual" data-reveal>
            <div className="tutorShow__stage">
              <GeometricBackground variant="stage" />
              <AmbientLighting tone="mixed" />
              <div className="tutorShow__avatar">
                <div className="tutorShow__avatarRing"><SmartAvatar persona="aarav" state="explaining" mouth={0.1} /></div>
                <div className="tutorShow__wave" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /></div>
              </div>
              <div className="tutorShow__caption">
                <span>LIVE AI TUTOR</span>
                <p>“Let’s break Docker down step by step. First, think of a container as a lightweight package for your app…”</p>
              </div>
              <div className="tutorShow__chips">
                <span>English</span><span>हिन्दी</span><span>Hinglish</span><span>Voice + Text</span>
              </div>
            </div>
          </div>
          <div className="tutorShow__copy" data-reveal>
            <p className="eyebrow"><span className="eyebrow__bar" /> AI TUTOR & CLASSROOM</p>
            <h2>AN EDUCATOR THAT<br />ACTUALLY RESPONDS.</h2>
            <p>AI Tutor’s tutor is connected to your real lesson context. Ask by text or voice, get a clear explanation, and keep the conversation going.</p>
            <ul className="benefit-list">
              <li><Check size={16} /> Real AI answers through the AI Tutor tutor API</li>
              <li><Check size={16} /> Animated educator with speaking/listening/thinking states</li>
              <li><Check size={16} /> Voice input and spoken replies in supported browsers</li>
              <li><Check size={16} /> Whiteboard, captions, notes, and interruption controls</li>
            </ul>
            <Link to="/register" className="button">TRY THE LEARNING FLOW <ArrowRight size={16} /></Link>
          </div>
        </div>
      </section>

      <section className="section section--benefits" id="benefits">
        <div className="section__head" data-reveal>
          <p className="eyebrow"><span className="eyebrow__bar" /> WHY STUDENTS USE IT</p>
          <h2>BUILT FOR CONFIDENCE,<br />NOT CONFUSION.</h2>
        </div>
        <div className="benefit-grid">
          {([
            { Icon: Target, title: "Personalized path", text: "Your route is ordered by prerequisites, importance, and your real skill gaps." },
            { Icon: Book, title: "Learn by doing", text: "Every lesson ends with practice and a quick check before you move on." },
            { Icon: Chart, title: "Honest progress", text: "Charts and ranks come from verified results, not motivational placeholders." },
            { Icon: Users, title: "Support when stuck", text: "The live tutor explains the same concept in a simpler way, in your language." },
          ] as const).map(({ Icon, title, text }) => (
            <article className="benefit-card" key={title} data-reveal>
              <span className="benefit-card__icon"><Icon size={22} /></span>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="section section--pricing" id="pricing">
        <div className="section__head" data-reveal>
          <p className="eyebrow"><span className="eyebrow__bar" /> PRICING</p>
          <h2>START FREE.<br />GROW WHEN YOU'RE READY.</h2>
          <p>Phase 1 is open to every learner. Voice tutor is available now in supported browsers; video & mentor studio are planned for Phase 2.</p>
        </div>
        <div className="pricing-grid">
          <article className="price-card" data-reveal>
            <span className="recommended__badge">AVAILABLE NOW</span>
            <h3>Foundation</h3>
            <p className="price">Free</p>
            <ul><li>Personalized skill quizzes</li><li>AI-generated learning paths</li><li>Saved lessons and outlines</li><li>Live text + voice AI tutor</li></ul>
            <Link to="/register" className="button">START LEARNING <ArrowRight size={16} /></Link>
          </article>
          <article className="price-card" data-reveal>
            <span className="recommended__badge">PHASE 2</span>
            <h3>Pro Mentor</h3>
            <p className="price">Planned</p>
            <ul><li>Video tutors & licensed mentor personas</li><li>Mentor Studio and voice bank</li><li>Advanced analytics</li><li>Everything in Foundation</li></ul>
            <Link to="/register" className="button button--outline">JOIN FOUNDATION FIRST <ArrowRight size={16} /></Link>
          </article>
        </div>
      </section>

      <section className="section section--faq" id="faq">
        <div className="section__head" data-reveal>
          <p className="eyebrow"><span className="eyebrow__bar" /> QUESTIONS</p>
          <h2>GOOD QUESTIONS.<br />STRAIGHT ANSWERS.</h2>
        </div>
        <div className="faq-list">
          {[
            ["How does AI Tutor decide my level?", "You rate your skills, then a short quiz confirms them. Six correct out of ten keeps your claimed level; a lower score finds the right starting point with a re-test."],
            ["Does the AI decide my career path?", "No. Gaps, path order and role fit are calculated in code from your verified skills and seed files. AI only writes questions, outlines and lessons."],
            ["What happens to my saved work?", "Outlines and lessons are stored per skill, level and prompt version. Reopening them never calls the AI provider again."],
            ["Can I change career direction later?", "Yes. Verified skills carry over and the gaps and path are rebuilt for the new role."],
            ["Are live voice tutors available?", "Voice, video and mentor studio are Phase 2 features and are switched off in this release. The live text tutor is available now."],
          ].map(([question, answer]) => (
            <details key={question} data-reveal><summary>{question}</summary><p>{answer}</p></details>
          ))}
        </div>
      </section>

      <section className="cta-band" data-reveal>
        <div>
          <p className="eyebrow"><span className="eyebrow__bar" /> START WHERE YOU ARE</p>
          <h2>YOUR NEXT STEP IS<br />SMALLER THAN YOU THINK.</h2>
          <p>Create an account, answer a few questions, and see your first path today.</p>
        </div>
        <Link to="/register" className="button button--light button--large">CREATE MY ACCOUNT <ArrowRight size={18} /></Link>
      </section>
    </div>
  );
}
