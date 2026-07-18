import { Database, Github, LogOut, Menu, Plus, ShieldCheck, X } from "lucide-react";
import { useState } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { useAuth } from "./auth";
import { GitHubMark } from "./components";

export default function Layout() {
  const { user, loading, signIn, signOut, devSignIn } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const local = ["localhost", "127.0.0.1"].includes(window.location.hostname);
  return (
    <div className="site-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <Link to="/" className="brand" onClick={() => setMenuOpen(false)}>
            <img src="/brand-mark.svg" alt="" />
            <span><strong>ChronaHLE</strong><small>AppDB</small></span>
          </Link>
          <button className="menu-button" onClick={() => setMenuOpen((value) => !value)} aria-label="Toggle navigation">
            {menuOpen ? <X /> : <Menu />}
          </button>
          <nav className={menuOpen ? "nav-open" : ""}>
            <NavLink to="/" onClick={() => setMenuOpen(false)}><Database size={17} /> Apps</NavLink>
            {user?.isAdmin && <NavLink to="/admin/moderation" onClick={() => setMenuOpen(false)}><ShieldCheck size={17} /> Moderation</NavLink>}
            <a href="https://chronahle.xyz"><span className="nav-glyph">C</span> ChronaHLE.xyz</a>
          </nav>
          <div className="auth-actions">
            {!loading && !user && (
              <>
                {local && <button className="button button-secondary button-small" onClick={() => void devSignIn()}><ShieldCheck size={17} /> Dev admin</button>}
                <button className="button button-dark button-small" onClick={() => signIn()}><GitHubMark /> Sign in</button>
              </>
            )}
            {user && (
              <div className="user-menu">
                <img src={user.avatarUrl} alt="" />
                <span><small>{user.isAdmin ? "Administrator" : "Contributor"}</small><strong>@{user.login}</strong></span>
                <button className="icon-button inverse" onClick={() => void signOut()} aria-label="Sign out"><LogOut size={18} /></button>
              </div>
            )}
          </div>
        </div>
      </header>
      <main><Outlet /></main>
      <footer className="site-footer">
        <div>
          <p><strong>ChronaHLE AppDB</strong> tracks community-tested compatibility. No app files are hosted here.</p>
          <p>Contributions are licensed under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Screenshots remain the property of their respective copyright holders.</p>
        </div>
        <a href="https://github.com/MaxBetov-pdd/ChronaHLE"><Github size={18} /> Emulator source</a>
      </footer>
    </div>
  );
}

export function AdminAddButton({ onClick }: { onClick: () => void }) {
  const { user } = useAuth();
  if (!user?.isAdmin) return null;
  return <button className="button" onClick={onClick}><Plus size={18} /> Add app</button>;
}
