import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useResources } from "../api/queries";
import { AsyncState } from "../components/AsyncState";
import { ArrowRight, Book, Search } from "../components/Icons";

export function ResourcesPage() {
  const { data, isPending, error, refetch } = useResources();
  const [query, setQuery] = useState("");
  const [type, setType] = useState<"all" | "outline" | "lesson">("all");
  const items = useMemo(() => {
    const all = [...(data?.outlines ?? []), ...(data?.lessons ?? [])];
    return all.filter((item) => (type === "all" || item.type === type) &&
      `${item.skillName} ${item.title}`.toLowerCase().includes(query.toLowerCase()));
  }, [data, query, type]);

  return (
    <div className="page">
      <header className="page-head">
        <div><p className="eyebrow">Study Resources</p><h1>Everything saved for you</h1><p className="page-lead">Outlines and lessons already generated for your skills. Reopening them makes no new AI call.</p></div>
      </header>
      <div className="toolbar">
        <label className="search-field"><Search size={18} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search resources" aria-label="Search resources" /></label>
        <div className="filter-tabs" role="group" aria-label="Resource type">
          {(["all", "outline", "lesson"] as const).map((value) => <button key={value} type="button" className={type === value ? "is-active" : ""} onClick={() => setType(value)}>{value}</button>)}
        </div>
      </div>
      <AsyncState loading={isPending} error={error} empty={items.length === 0} emptyTitle="No saved resources yet" emptyText="Open a lesson from your path and its outline and study material will appear here." onRetry={() => void refetch()}>
        <div className="role-grid role-grid--app">
          {items.map((item) => (
            <article className="resource-card" key={`${item.type}-${item.id}`}>
              <span className="role-card__icon"><Book size={20} /></span>
              <span className="recommended__badge">{item.type.toUpperCase()}</span>
              <h2>{item.title}</h2>
              <p>{item.skillName}</p>
              <small className="muted">Saved {new Date(item.createdAt).toLocaleDateString("en", { dateStyle: "medium" })}</small>
              {item.type === "lesson" && <Link className="view-all" to={`/path/current/lessons/${encodeURIComponent(item.skillKey)}?topic=${encodeURIComponent(item.title)}`}>OPEN LESSON <ArrowRight size={15} /></Link>}
            </article>
          ))}
        </div>
      </AsyncState>
    </div>
  );
}
