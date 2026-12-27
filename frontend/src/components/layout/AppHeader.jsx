import { NavLink, useNavigate } from "react-router-dom";
import { FlaskConical, LayoutGrid, LogOut } from "lucide-react";

import { signOut } from "../../services/authService";
import Logo from "../common/Logo";

const linkClass = ({ isActive }) =>
  `flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition ${
    isActive ? "bg-white/10 text-white" : "text-white/65 hover:bg-white/5 hover:text-white"
  }`;

function AppHeader() {
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await signOut();
    } catch (error) {
      console.error("Logout failed:", error);
    }
    navigate("/");
  };

  return (
    <header className="sticky top-0 z-40 bg-brand">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 lg:px-8">
        <Logo light />

        <nav className="flex items-center gap-1">
          <NavLink to="/dashboard" className={linkClass}>
            <LayoutGrid size={16} />
            <span className="hidden sm:inline">Dashboard</span>
          </NavLink>
          <NavLink to="/model-lab" className={linkClass}>
            <FlaskConical size={16} />
            <span className="hidden sm:inline">Model lab</span>
          </NavLink>
          <span className="mx-2 hidden h-5 w-px bg-white/15 sm:block" />
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-white/65 transition hover:bg-white/5 hover:text-white"
          >
            <LogOut size={16} />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </nav>
      </div>
    </header>
  );
}

export default AppHeader;
