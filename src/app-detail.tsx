import { CalendarDays, Camera, CheckCircle2, Cpu, ExternalLink, Monitor, Plus, Send, ShieldAlert, Smartphone } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { api, formatDate } from "./api";
import { useAuth } from "./auth";
import { AppIcon, BackLink, Button, Field, Loading, Modal, Notice, Rating } from "./components";
import type { AppDetail as AppDetailType, Report, Version } from "./types";

type DetailResponse = { app: AppDetailType; versions: Version[]; reports: Report[] };

export default function AppDetail() {
  const { slug } = useParams();
  const { user, signIn } = useAuth();
  const [data, setData] = useState<DetailResponse | null>(null);
  const [error, setError] = useState("");
  const [versionOpen, setVersionOpen] = useState(false);
  const [reportVersion, setReportVersion] = useState<Version | null>(null);
  const load = async () => {
    try { setData(await api<DetailResponse>(`/apps/${slug}`)); setError(""); }
    catch (loadError) { setError(loadError instanceof Error ? loadError.message : "Could not load app."); }
  };
  useEffect(() => { void load(); }, [slug]);
  const bestRating = useMemo(() => data?.reports.filter((report) => report.status === "approved").reduce((best, report) => Math.max(best, report.rating), 0) || null, [data]);
  if (error) return <div className="page-container"><BackLink to="/">All apps</BackLink><Notice type="error">{error}</Notice></div>;
  if (!data) return <div className="page-container"><Loading label="Loading app details" /></div>;
  return (
    <div className="page-container detail-page">
      <BackLink to="/">All apps</BackLink>
      <section className="app-profile">
        <AppIcon src={data.app.iconUrl} name={data.app.name} large />
        <div className="app-profile-main"><span className="eyebrow">Compatibility profile</span><h1>{data.app.name}</h1><p>{data.app.developer}{data.app.release_year ? ` · ${data.app.release_year}` : ""}</p></div>
        <div className="profile-rating"><small>Best approved rating</small><Rating value={bestRating} /></div>
      </section>

      <section className="section-block">
        <div className="section-title"><div><h2>App versions</h2><p>Compatibility is tracked separately for each iOS release.</p></div>{user?.isAdmin && <Button onClick={() => setVersionOpen(true)}><Plus size={18} /> Add version</Button>}</div>
        {data.versions.length === 0 ? <div className="inline-empty"><Cpu size={30} /><div><h3>No versions yet</h3><p>Add the first app version before submitting compatibility reports.</p></div></div> : (
          <div className="version-grid">
            {data.versions.map((version) => (
              <article className="version-card" key={version.id}>
                <header><div><h3>{version.version_number}</h3><p>{version.display_name}</p></div><Rating value={version.best_rating} label={false} /></header>
                <dl><div><dt>Bundle ID</dt><dd>{version.bundle_identifier}</dd></div><div><dt>Minimum iOS</dt><dd>{version.minimum_ios}</dd></div><div><dt>Architecture</dt><dd><span className="badge badge-dark">{version.architecture}</span></dd></div><div><dt>Reports</dt><dd>{version.report_count}</dd></div></dl>
                <Button className="button-secondary button-small" onClick={() => user ? setReportVersion(version) : signIn(window.location.pathname)}><Send size={16} /> Submit report</Button>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="section-block">
        <div className="section-title"><div><h2>Test reports</h2><p>Hardware-specific results submitted by the community.</p></div><span className="count-badge">{data.reports.length}</span></div>
        {data.reports.length === 0 ? <div className="inline-empty"><Monitor size={30} /><div><h3>No reports yet</h3><p>Run this app in ChronaHLE and submit the first result.</p></div></div> : (
          <div className="reports-list">
            {data.reports.map((report) => <ReportCard key={report.id} report={report} />)}
          </div>
        )}
      </section>
      {versionOpen && <AddVersionModal appId={data.app.id} onClose={() => setVersionOpen(false)} onCreated={async () => { setVersionOpen(false); await load(); }} />}
      {reportVersion && <ReportModal version={reportVersion} onClose={() => setReportVersion(null)} onCreated={async () => { setReportVersion(null); await load(); }} />}
    </div>
  );
}

function ReportCard({ report }: { report: Report }) {
  return (
    <article className={`report-card ${report.status !== "approved" ? "report-pending" : ""}`}>
      <header>
        <div className="report-author"><img src={report.author_avatar_url} alt="" /><span><strong>@{report.author_login}</strong><small>{formatDate(report.created_at)} · app {report.version_number}</small></span></div>
        <div className="report-rating"><Rating value={report.rating} />{report.status === "pending" && <span className="badge badge-warning"><ShieldAlert size={13} /> Pending review</span>}</div>
      </header>
      <div className="report-specs"><span><Monitor size={16} />{report.operating_system}</span><span><Smartphone size={16} />{report.device}</span><span><Cpu size={16} />{report.gpu}</span><span><CheckCircle2 size={16} />Scale: {report.scale_hack.replace("_", " ")}</span></div>
      {report.remarks && <p className="report-remarks">{report.remarks}</p>}
      <footer><code>{report.chronahle_version}</code>{report.screenshotUrl && <a href={report.screenshotUrl} target="_blank" rel="noreferrer"><Camera size={16} /> Screenshot <ExternalLink size={13} /></a>}</footer>
    </article>
  );
}

function AddVersionModal({ appId, onClose, onCreated }: { appId: string; onClose: () => void; onCreated: () => Promise<void> }) {
  const [error, setError] = useState(""); const [submitting, setSubmitting] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setSubmitting(true); setError("");
    const form = new FormData(event.currentTarget);
    try {
      await api(`/admin/apps/${appId}/versions`, { method: "POST", body: JSON.stringify(Object.fromEntries(form)) });
      await onCreated();
    } catch (submitError) { setError(submitError instanceof Error ? submitError.message : "Could not add version."); setSubmitting(false); }
  };
  return <Modal title="Add app version" onClose={onClose}><form className="form-grid" onSubmit={(event) => void submit(event)}>{error && <Notice type="error">{error}</Notice>}
    <div className="two-columns"><Field label="Version number" htmlFor="version-number" required><input id="version-number" name="versionNumber" required autoFocus /></Field><Field label="Display name" htmlFor="display-name" required><input id="display-name" name="displayName" required /></Field></div>
    <Field label="Bundle identifier" htmlFor="bundle-id" required hint="For example: com.publisher.Game"><input id="bundle-id" name="bundleIdentifier" required /></Field>
    <div className="two-columns"><Field label="Minimum iOS" htmlFor="minimum-ios" required><input id="minimum-ios" name="minimumIos" required placeholder="4.3" /></Field><Field label="Architecture" htmlFor="architecture" required><select id="architecture" name="architecture" defaultValue="armv7"><option>armv6</option><option>armv7</option><option>arm64</option><option>universal</option><option>unknown</option></select></Field></div>
    <div className="form-actions"><Button type="button" className="button-secondary" onClick={onClose}>Cancel</Button><Button disabled={submitting}><Plus size={18} />{submitting ? "Adding…" : "Add version"}</Button></div>
  </form></Modal>;
}

function ReportModal({ version, onClose, onCreated }: { version: Version; onClose: () => void; onCreated: () => Promise<void> }) {
  const [error, setError] = useState(""); const [submitting, setSubmitting] = useState(false); const [rating, setRating] = useState("4");
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setSubmitting(true); setError(""); const form = new FormData(event.currentTarget); form.set("versionId", version.id);
    try { await api("/reports", { method: "POST", body: form }); await onCreated(); }
    catch (submitError) { setError(submitError instanceof Error ? submitError.message : "Could not submit report."); setSubmitting(false); }
  };
  return <Modal title={`Report ${version.display_name} ${version.version_number}`} onClose={onClose}><form className="form-grid" onSubmit={(event) => void submit(event)}>{error && <Notice type="error">{error}</Notice>}
    <Notice>Reports are public only after administrator approval. Do not link to or upload app files.</Notice>
    <div className="two-columns"><Field label="ChronaHLE version" htmlFor="chronahle-version" required><input id="chronahle-version" name="chronahleVersion" required placeholder="v0.3.1" autoFocus /></Field><Field label="Operating system" htmlFor="operating-system" required><input id="operating-system" name="operatingSystem" required placeholder="Windows 11 / Android 16" /></Field></div>
    <Field label="Device" htmlFor="device" required><input id="device" name="device" required placeholder="Pixel 7a / desktop PC" /></Field>
    <div className="two-columns"><Field label="CPU" htmlFor="cpu"><input id="cpu" name="cpu" /></Field><Field label="GPU" htmlFor="gpu" required><input id="gpu" name="gpu" required /></Field></div>
    <div className="two-columns"><Field label="Scale hack" htmlFor="scale-hack" required><select id="scale-hack" name="scaleHack" defaultValue="not_tested"><option value="not_tested">Not tested</option><option value="yes">Works</option><option value="no">Does not work</option></select></Field><Field label="Rating" htmlFor="report-rating" required><select id="report-rating" name="rating" value={rating} onChange={(event) => setRating(event.target.value)}>{[5,4,3,2,1].map((value) => <option key={value} value={value}>{"★".repeat(value)} — {value}</option>)}</select></Field></div>
    <Field label="Remarks" htmlFor="remarks" required={Number(rating) <= 2} hint={Number(rating) <= 2 ? "Required for 1- and 2-star reports. Include the crash or missing API." : "Briefly describe issues, performance, audio, and controls."}><textarea id="remarks" name="remarks" rows={4} maxLength={2000} required={Number(rating) <= 2} /></Field>
    <Field label="Screenshot" htmlFor="screenshot" hint="Optional image, maximum 1 MB."><input id="screenshot" name="screenshot" type="file" accept="image/png,image/jpeg,image/webp" /></Field>
    <div className="form-actions"><Button type="button" className="button-secondary" onClick={onClose}>Cancel</Button><Button disabled={submitting}><Send size={18} />{submitting ? "Submitting…" : "Submit report"}</Button></div>
  </form></Modal>;
}
