import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../api/client";
import { useDashboard, useLearningSummary } from "../api/queries";
import { AsyncState } from "../components/AsyncState";
import { ArrowRight, Book, Search } from "../components/Icons";

interface SavedPath { pathId: string; role: string; roleId: string; createdAt: string }

/** My Courses: the learner's real generated paths, searchable and filterable. */
export function PathsPage() {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "completed">("all");
  const pathsQuery = useQuery({
    queryKey: ["my-paths"],
    queryFn: () => apiFetch<{ paths: SavedPath[] }>("/path"),
  });
  const dash = useDashboard();
  const summary = useLearningSummary();

  const paths = useMemo(() => {
    const all = pathsQuery.data?.paths ?? [];
    const filtered = all.filter((path) => path.role.toLowerCase().includes(query.toLowerCase()));
    if (filter === "all") return filtered;
    const complete = (dash.data?.percentComplete ?? 0) >= 100;
    return filtered.filter((path) => filter === "completed" ? complete : !complete);
  }, [pathsQuery.data, query, filter, dash.data]);

  return (
    <div className="page">
      <header className="page-head">
        <div><p className="eyebrow">My Courses</p><h1>Your personalized course library</h1><p className="page-lead">Every course is generated from your profile and verified skills. Open one to continue where you left off.</p></div>
        <Link to="/roles" className="button button--small">NEW COURSE <ArrowRight size={15} /></Link>
      </header>

      <div className="toolbar">
        <label className="search-field"><Search size={18} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search your courses" aria-label="Search courses" /></label>
        <div className="filter-tabs" role="group" aria-label="Course filter">
          {(["all", "active", "completed"] as const).map((value) => (
            <button key={value} type="button" className={filter === value ? "is-active" : ""} onClick={() => setFilter(value)}>{value}</button>
          ))}
        </div>
      </div>

      <AsyncState
        loading={pathsQuery.isPending}
        error={pathsQuery.error}
        empty={paths.length === 0}
        emptyTitle="No courses here yet"
        emptyText="Choose a career direction and we'll generate your first personalized course."
        onRetry={() => void pathsQuery.refetch()}
      >
        <div className="role-grid role-grid--app">
          {paths.map((path) => {
            const target = dash.data?.role === path.role ? (dash.data.items.find((i) => i.topicsTotal !== null)?.skillName ?? "First topic ready") : "Ready to open";
            const difficulty = (summary.data?.totalSkills ?? 0) >= 6 ? "Advanced" : (summary.data?.verifiedSkills ?? 0) >= 3 ? "Intermediate" : "Beginner";
            return (
              <Link className="course-card" to={`/path/${path.pathId}`} key={path.pathId}>
                <div className="course-card__thumb"><Book size={26} /></div>
                <span className="recommended__badge">AI PERSONALIZED</span>
                <h2>{path.role}</h2>
                <p>{target} · {difficulty} · {new Date(path.createdAt).toLocaleDateString("en", { dateStyle: "medium" })}</p>
                <div className="fit-meter"><i style={{ width: `${dash.data?.role === path.role ? dash.data.percentComplete ?? 0 : 0}%` }} /></div>
                <small className="muted">{dash.data?.role === path.role ? `${dash.data.percentComplete ?? 0}% complete` : "Open to view progress"}</small>
                <span className="view-all">CONTINUE LEARNING <ArrowRight size={15} /></span>
              </Link>
            );
          })}
        </div>
      </AsyncState>
    </div>
  );
}
