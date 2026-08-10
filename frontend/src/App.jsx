import { Routes, Route } from "react-router-dom";

import Welcome from "./pages/auth/Welcome";
import Signup from "./pages/auth/Signup";

import Dashboard from "./pages/dashboard/Dashboard";
import AddChild from "./pages/children/AddChild";

import Screening from "./pages/screening/Screening";
import Questionnaire from "./pages/screening/Questionnaire";
import VideoIntro from "./pages/screening/VideoIntro";
import VideoScript from "./pages/screening/VideoScript";
import VideoRecording from "./pages/screening/VideoRecording";

import ProtectedRoute from "./components/ProtectedRoute";
import AppLayout from "./components/layout/AppLayout";

function App() {
  return (
    <Routes>

      {/* =========================
          PUBLIC PAGES
      ========================== */}

      <Route
        path="/"
        element={<Welcome />}
      />

      <Route
        path="/signup"
        element={<Signup />}
      />


      {/* =========================
          PROTECTED PAGES
      ========================== */}

      <Route element={<ProtectedRoute />}>

        <Route element={<AppLayout />}>

          <Route
            path="/dashboard"
            element={<Dashboard />}
          />

          <Route
            path="/children/add"
            element={<AddChild />}
          />

          <Route
            path="/screening/:childId"
            element={<Screening />}
          />

          <Route
            path="/screening/:childId/questionnaire"
            element={<Questionnaire />}
          />

          <Route
            path="/screening/:childId/video-intro"
            element={<VideoIntro />}
          />

          <Route
            path="/screening/:childId/video-script"
            element={<VideoScript />}
          />

          <Route
            path="/screening/:childId/video-recording"
            element={<VideoRecording />}
          />

        </Route>

      </Route>

    </Routes>
  );
}

export default App;