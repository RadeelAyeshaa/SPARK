import { Outlet } from "react-router-dom";

import AppHeader from "./AppHeader";
import FloatingChatbot from "../chatbot/FloatingChatbot";

function AppLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <AppHeader />

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t-2 border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-1 px-5 pb-24 pt-5 text-xs text-muted sm:flex-row sm:justify-between sm:pb-5 sm:pr-44 lg:px-8 lg:pr-44">
          <span>SPARK: Screening Program for Autism Risk in Kids</span>
          <span>A screening aid for parents, not a diagnosis.</span>
        </div>
      </footer>

      <FloatingChatbot />
    </div>
  );
}

export default AppLayout;
