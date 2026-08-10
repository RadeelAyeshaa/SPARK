import { Outlet, useNavigate } from "react-router-dom";
import { LogOut } from "lucide-react";

import { signOut } from "../../services/authService";
import FloatingChatbot from "../chatbot/FloatingChatbot";

function AppLayout() {
  const navigate = useNavigate();

  const handleLogout = async () => {
    await signOut();
    navigate("/");
  };

  return (
    <div className="min-h-screen bg-[#FFFDF7]">

      {/* =========================
          SHARED SPARK HEADER
      ========================== */}

      <header className="border-b border-[#EEF1F5] bg-white/90">

        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5 lg:px-10">

          {/* SPARK LOGO */}

          <button
            onClick={() => navigate("/dashboard")}
            className="flex items-center gap-3"
          >

            <div className="grid h-11 w-11 grid-cols-2 gap-1 rounded-2xl bg-white p-2 shadow-sm">

              <div className="rounded-lg bg-[#9C83D8]" />
              <div className="rounded-lg bg-[#F6C95B]" />
              <div className="rounded-lg bg-[#70B7E8]" />
              <div className="rounded-lg bg-[#7FC88A]" />

            </div>

            <div className="text-left">

              <h1 className="font-[Poppins] text-xl font-bold text-[#243B67]">
                SPARK
              </h1>

              <p className="text-[10px] font-medium text-[#8190A7]">
                Screening Program for Autism Risk in Kids
              </p>

            </div>

          </button>


          {/* SIGN OUT */}

          <button
            onClick={handleLogout}
            className="flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold text-[#71809A] transition hover:bg-[#F5F8FC] hover:text-[#397CCF]"
          >

            <LogOut size={17} />

            Sign out

          </button>

        </div>

      </header>


      {/* =========================
          PAGE CONTENT
      ========================== */}

      <main>
        <Outlet />
      </main>


      {/* =========================
          FLOATING SPARK CHATBOT
      ========================== */}

      <FloatingChatbot />

    </div>
  );
}

export default AppLayout;