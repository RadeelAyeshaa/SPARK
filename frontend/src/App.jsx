import { Routes, Route } from "react-router-dom";

import Welcome from "./pages/auth/Welcome";
import Signup from "./pages/auth/Signup";

import Dashboard from "./pages/dashboard/Dashboard";
import AddChild from "./pages/children/AddChild";

import Questionnaire from "./pages/screening/Questionnaire";
import ModelLab from "./pages/screening/ModelLab";
import VideoScreening from "./pages/screening/VideoScreening";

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

          {/* Screening.jsx was an old copy of the questionnaire with no model call,
              so this route now opens the real (model-connected) questionnaire. */}
          <Route
            path="/screening/:childId"
            element={<Questionnaire />}
          />

          <Route
            path="/screening/:childId/questionnaire"
            element={<Questionnaire />}
          />

          {/* Module 7: guided video recording + analysis */}
          <Route
            path="/screening/:childId/video-intro"
            element={<VideoScreening />}
          />

          {/* Testing tool: run many answer sets through the model side by side */}
          <Route
            path="/model-lab"
            element={<ModelLab />}
          />

        </Route>

      </Route>

    </Routes>
  );
}

export default App;