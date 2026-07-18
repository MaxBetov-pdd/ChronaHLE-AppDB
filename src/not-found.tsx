import { SearchX } from "lucide-react";
import { Link } from "react-router-dom";

export default function NotFound() {
  return <div className="page-container"><section className="empty-state"><div className="empty-icon"><SearchX size={42} /></div><h1>Page not found</h1><p>The compatibility record may have moved or never existed.</p><Link className="button" to="/">Back to apps</Link></section></div>;
}
