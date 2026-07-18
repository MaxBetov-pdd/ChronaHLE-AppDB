import { ArrowDownUp, CalendarDays, Filter, Gamepad2, Plus, Search, ShieldCheck } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, formatDate } from "./api";
import { AppIcon, Button, Field, Loading, Modal, Notice, Rating, ratingName } from "./components";
import { AdminAddButton } from "./layout";
import type { AppSummary } from "./types";

type AppsResponse = {
  apps: AppSummary[];
  stats: { total: number; rated: number; ratings: Record<string, number> };
};

const ratingDescriptions = [
  "Crashes at launch or cannot be used.",
  "Only the intro, loading screen, or part of the main menu works.",
  "Main content runs, but major issues prevent normal use.",
  "Main content is playable or usable with only minor issues.",
  "Fully usable with no known compatibility issues.",
];

export default function Home() {
  const [data, setData] = useState<AppsResponse | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [rating, setRating] = useState("all");
  const [ios, setIos] = useState("all");
  const [architecture, setArchitecture] = useState("all");
  const [sort, setSort] = useState("name");
  const [addOpen, setAddOpen] = useState(false);

  const load = async () => {
    try {
      setData(await api<AppsResponse>("/apps"));
      setError("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load apps.");
    }
  };
  useEffect(() => { void load(); }, []);

  const iosOptions = useMemo(() => Array.from(new Set(data?.apps.flatMap((app) => app.iosVersions) ?? [])).sort(), [data]);
  const architectureOptions = useMemo(() => Array.from(new Set(data?.apps.flatMap((app) => app.architectures) ?? [])).sort(), [data]);
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return [...(data?.apps ?? [])]
      .filter((app) => !query || `${app.name} ${app.developer}`.toLowerCase().includes(query))
      .filter((app) => rating === "all" || (rating === "unrated" ? !app.best_rating : app.best_rating === Number(rating)))
      .filter((app) => ios === "all" || app.iosVersions.includes(ios))
      .filter((app) => architecture === "all" || app.architectures.includes(architecture))
      .sort((left, right) => {
        if (sort === "rating") return (right.best_rating ?? 0) - (left.best_rating ?? 0) || left.name.localeCompare(right.name);
        if (sort === "updated") return new Date(right.updated_at).getTime() - new Date(left.updated_at).getTime();
        if (sort === "year") return (right.release_year ?? 0) - (left.release_year ?? 0) || left.name.localeCompare(right.name);
        return left.name.localeCompare(right.name);
      });
  }, [data, search, rating, ios, architecture, sort]);

  return (
    <div className="page-container catalog-page">
      <section className="page-heading compact-heading">
        <div>
          <span className="eyebrow"><Gamepad2 size={15} /> iOS 1-6 compatibility</span>
          <h1>App compatibility</h1>
          <p>Community test results for games and apps running in ChronaHLE.</p>
        </div>
        <AdminAddButton onClick={() => setAddOpen(true)} />
      </section>

      {error && <Notice type="error">{error}</Notice>}
      {!data && !error && <Loading label="Loading compatibility database" />}
      {data && (
        <>
          <section className="stats-band" aria-label="Compatibility statistics">
            <div className="stat-total"><strong>{data.stats.total}</strong><span>apps catalogued</span></div>
            <div className="stat-total"><strong>{data.stats.rated}</strong><span>apps rated</span></div>
            <div className="rating-stats">
              {[5, 4, 3, 2, 1].map((value) => (
                <button key={value} onClick={() => setRating(String(value))} className={rating === String(value) ? "active" : ""}>
                  <span>{"★".repeat(value)}</span>
                  <strong>{data.stats.ratings[String(value)] ?? 0}</strong>
                  <small>{ratingName(value)}</small>
                </button>
              ))}
            </div>
          </section>

          <section className="toolbar" aria-label="App filters">
            <div className="search-field">
              <Search size={18} />
              <label className="sr-only" htmlFor="app-search">Search apps</label>
              <input id="app-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by app or developer" />
            </div>
            <label className="select-control"><Filter size={17} /><span className="sr-only">Rating</span>
              <select value={rating} onChange={(event) => setRating(event.target.value)}>
                <option value="all">All ratings</option>
                <option value="unrated">Not rated</option>
                {[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value} stars: {ratingName(value)}</option>)}
              </select>
            </label>
            <label className="select-control"><span className="select-prefix">iOS</span><span className="sr-only">Minimum iOS</span>
              <select value={ios} onChange={(event) => setIos(event.target.value)}>
                <option value="all">All versions</option>
                {iosOptions.map((value) => <option key={value}>{value}</option>)}
              </select>
            </label>
            <label className="select-control"><span className="sr-only">Architecture</span>
              <select value={architecture} onChange={(event) => setArchitecture(event.target.value)}>
                <option value="all">All architectures</option>
                {architectureOptions.map((value) => <option key={value}>{value}</option>)}
              </select>
            </label>
            <label className="select-control"><ArrowDownUp size={17} /><span className="sr-only">Sort</span>
              <select value={sort} onChange={(event) => setSort(event.target.value)}>
                <option value="name">Name A-Z</option><option value="rating">Best rating</option><option value="updated">Recently updated</option><option value="year">Release year</option>
              </select>
            </label>
          </section>

          {data.apps.length === 0 ? (
            <section className="empty-state">
              <div className="empty-icon"><Gamepad2 size={42} /></div>
              <h2>The database is ready</h2>
              <p>No apps have been added yet. The first compatibility records can be created by the administrator.</p>
              <AdminAddButton onClick={() => setAddOpen(true)} />
            </section>
          ) : filtered.length === 0 ? (
            <section className="empty-state small-empty"><Search size={36} /><h2>No matching apps</h2><p>Try changing the search or filters.</p><Button className="button-secondary" onClick={() => { setSearch(""); setRating("all"); setIos("all"); setArchitecture("all"); }}>Clear filters</Button></section>
          ) : (
            <>
              <div className="result-count"><strong>{filtered.length}</strong> {filtered.length === 1 ? "app" : "apps"}</div>
              <div className="app-table-wrapper">
                <table className="app-table">
                  <thead><tr><th>App</th><th>Release</th><th>iOS / CPU</th><th>Reports</th><th>Best rating</th><th>Updated</th></tr></thead>
                  <tbody>
                    {filtered.map((app) => (
                      <tr key={app.id}>
                        <th scope="row"><Link className="app-cell" to={`/apps/${app.slug}`}><AppIcon src={app.iconUrl} name={app.name} /><span><strong>{app.name}</strong><small>{app.developer}</small></span></Link></th>
                        <td>{app.release_year ?? "—"}</td>
                        <td><div className="badge-list">{app.iosVersions.slice(0, 2).map((value) => <span className="badge" key={`ios-${value}`}>iOS {value}</span>)}{app.architectures.slice(0, 2).map((value) => <span className="badge badge-dark" key={value}>{value}</span>)}</div></td>
                        <td><strong>{app.report_count}</strong><small className="table-subtext"> across {app.version_count} {app.version_count === 1 ? "version" : "versions"}</small></td>
                        <td><Rating value={app.best_rating} /></td>
                        <td><span className="date-cell"><CalendarDays size={15} />{formatDate(app.updated_at)}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="app-mobile-list">
                {filtered.map((app) => <Link to={`/apps/${app.slug}`} className="mobile-app-row" key={app.id}><AppIcon src={app.iconUrl} name={app.name} /><span><strong>{app.name}</strong><small>{app.developer}</small><span className="mobile-meta">{app.release_year ?? "Year unknown"} · {app.report_count} reports</span></span><Rating value={app.best_rating} label={false} /></Link>)}
              </div>
            </>
          )}

          <details className="legend-panel">
            <summary>Rating guide</summary>
            <div>{ratingDescriptions.map((description, index) => <div className="legend-row" key={description}><Rating value={index + 1} /><p>{description}</p><strong>{data.stats.ratings[String(index + 1)] ?? 0}</strong></div>)}</div>
          </details>
        </>
      )}
      {addOpen && <AddAppModal onClose={() => setAddOpen(false)} />}
    </div>
  );
}

function AddAppModal({ onClose }: { onClose: () => void }) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setSubmitting(true); setError("");
    try {
      const result = await api<{ slug: string }>("/admin/apps", { method: "POST", body: new FormData(event.currentTarget) });
      navigate(`/apps/${result.slug}`);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Could not add app."); setSubmitting(false);
    }
  };
  return (
    <Modal title="Add app" onClose={onClose}>
      <form id="add-app-form" className="form-grid" onSubmit={(event) => void submit(event)}>
        {error && <Notice type="error">{error}</Notice>}
        <Field label="App name" htmlFor="new-app-name" required><input id="new-app-name" name="name" required maxLength={120} autoFocus /></Field>
        <Field label="Developer / Publisher" htmlFor="new-app-developer" required><input id="new-app-developer" name="developer" required maxLength={160} /></Field>
        <Field label="Release year" htmlFor="new-app-year"><input id="new-app-year" name="releaseYear" inputMode="numeric" min="1970" max="2100" type="number" /></Field>
        <Field label="App icon" htmlFor="new-app-icon" hint="PNG, JPG, or WebP. Maximum 1 MB."><input id="new-app-icon" name="icon" type="file" accept="image/png,image/jpeg,image/webp" /></Field>
        <div className="form-actions"><Button type="button" className="button-secondary" onClick={onClose}>Cancel</Button><Button disabled={submitting}><Plus size={18} />{submitting ? "Adding…" : "Add app"}</Button></div>
      </form>
    </Modal>
  );
}
