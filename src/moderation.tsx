import { Check, ExternalLink, Inbox, ShieldCheck, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { api, formatDate } from "./api";
import { useAuth } from "./auth";
import { Button, Loading, Notice, Rating } from "./components";

type PendingReport = {
  id: string;
  app_name: string;
  app_slug: string;
  version_number: string;
  display_name: string;
  chronahle_version: string;
  operating_system: string;
  device: string;
  cpu: string;
  gpu: string;
  scale_hack: string;
  rating: number;
  remarks: string;
  author_login: string;
  author_avatar_url: string;
  created_at: string;
  screenshotUrl: string | null;
};

export default function Moderation() {
  const { user, loading } = useAuth();
  const [reports, setReports] = useState<PendingReport[]>([]);
  const [pageLoading, setPageLoading] = useState(true);
  const [error, setError] = useState("");
  const [working, setWorking] = useState("");
  const load = async () => {
    try { const result = await api<{ reports: PendingReport[] }>("/admin/moderation"); setReports(result.reports); setError(""); }
    catch (loadError) { setError(loadError instanceof Error ? loadError.message : "Could not load moderation queue."); }
    finally { setPageLoading(false); }
  };
  useEffect(() => { if (user?.isAdmin) void load(); }, [user]);
  if (loading) return <div className="page-container"><Loading /></div>;
  if (!user?.isAdmin) return <Navigate to="/" replace />;
  const moderate = async (id: string, action: "approve" | "reject") => {
    setWorking(id); setError("");
    try { await api(`/admin/reports/${id}/${action}`, { method: "POST", body: JSON.stringify({}) }); setReports((current) => current.filter((report) => report.id !== id)); }
    catch (moderationError) { setError(moderationError instanceof Error ? moderationError.message : "Moderation failed."); }
    finally { setWorking(""); }
  };
  return (
    <div className="page-container moderation-page">
      <section className="page-heading compact-heading"><div><span className="eyebrow"><ShieldCheck size={15} /> Administrator</span><h1>Moderation queue</h1><p>Review community reports before they affect public compatibility ratings.</p></div><span className="queue-count">{reports.length} pending</span></section>
      {error && <Notice type="error">{error}</Notice>}
      {pageLoading ? <Loading label="Loading reports" /> : reports.length === 0 ? <section className="empty-state"><div className="empty-icon"><Inbox size={42} /></div><h2>Queue is clear</h2><p>New community reports will appear here for review.</p></section> : (
        <div className="moderation-list">{reports.map((report) => <article className="moderation-card" key={report.id}>
          <header><div className="report-author"><img src={report.author_avatar_url} alt="" /><span><strong>@{report.author_login}</strong><small>{formatDate(report.created_at)}</small></span></div><Rating value={report.rating} /></header>
          <div className="moderation-title"><div><Link to={`/apps/${report.app_slug}`}>{report.app_name}</Link><span>{report.display_name} {report.version_number}</span></div><code>{report.chronahle_version}</code></div>
          <dl className="moderation-specs"><div><dt>Operating system</dt><dd>{report.operating_system}</dd></div><div><dt>Device</dt><dd>{report.device}</dd></div><div><dt>CPU / GPU</dt><dd>{[report.cpu, report.gpu].filter(Boolean).join(" / ")}</dd></div><div><dt>Scale hack</dt><dd>{report.scale_hack.replace("_", " ")}</dd></div></dl>
          {report.remarks && <blockquote>{report.remarks}</blockquote>}
          {report.screenshotUrl && <a className="screenshot-link" href={report.screenshotUrl} target="_blank" rel="noreferrer">View screenshot <ExternalLink size={14} /></a>}
          <footer><Button className="button-danger" disabled={working === report.id} onClick={() => void moderate(report.id, "reject")}><X size={18} /> Reject</Button><Button className="button-success" disabled={working === report.id} onClick={() => void moderate(report.id, "approve")}><Check size={18} /> Approve</Button></footer>
        </article>)}</div>
      )}
    </div>
  );
}
