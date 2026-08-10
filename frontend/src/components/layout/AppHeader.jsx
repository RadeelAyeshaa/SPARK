import { useNavigate } from "react-router-dom";
import { signOut } from "../../services/authService";
import logo from "../../assets/logos/spark-logo.png";

function AppHeader() {
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await signOut();
      navigate("/");
    } catch (error) {
      console.error("Logout failed:", error);
    }
  };

  return (
    <header className="sticky top-0 z-50 border-b border-[#E6EEF7] bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-[88px] max-w-7xl items-center justify-between px-6 lg:px-10">

        {/* SPARK Logo */}
        <button
          type="button"
          onClick={() => navigate("/dashboard")}
          className="transition duration-200 hover:scale-[1.02]"
        >
          <img
            src={logo}
            alt="SPARK - Screening Program for Autism Risk in Kids"
            className="h-[58px] w-auto object-contain"
          />
        </button>

        {/* Navigation */}
        <div className="flex items-center gap-3">

          <button
            type="button"
            onClick={() => navigate("/dashboard")}
            className="rounded-full px-5 py-2.5 text-sm font-semibold text-[#536B8D] transition hover:bg-[#F1F7FD] hover:text-[#315D9F]"
          >
            Dashboard
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="rounded-full bg-[#243B67] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#315D9F]"
          >
            Sign out
          </button>

        </div>

      </div>
    </header>
  );
}

export default AppHeader;