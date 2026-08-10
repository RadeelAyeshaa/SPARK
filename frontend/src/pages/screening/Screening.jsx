import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ClipboardList,
  Video,
} from "lucide-react";
import { getScreeningSession } from "../../services/screeningSessionService";

function Screening() {
  const navigate = useNavigate();
  const { childId } = useParams();

  // Temporary value.
  // We will connect this to the child's Supabase record later.
  const childName = "Aiden";

  const [questionnaireCompleted, setQuestionnaireCompleted] = useState(false);
  const [videoCompleted, setVideoCompleted] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadStatus() {
      try {
        const session = await getScreeningSession(childId);

        if (cancelled) return;

        setQuestionnaireCompleted(Boolean(session?.questionnaire_completed_at));
        setVideoCompleted(Boolean(session?.video_completed_at));
      } catch (err) {
        console.error(err);
      }
    }

    loadStatus();

    return () => {
      cancelled = true;
    };
  }, [childId]);

  const completedCount =
    Number(questionnaireCompleted) + Number(videoCompleted);

  const startQuestionnaire = () => {
    navigate(`/screening/${childId}/questionnaire`);
  };

  const startVideo = () => {
    navigate(`/screening/${childId}/video-intro`);
  };

  return (
    <main className="min-h-screen bg-[#FFFDF7]">

      {/* ================= HEADER ================= */}

      <header className="border-b border-[#EEF1F5] bg-white/90 backdrop-blur">

        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5 lg:px-10">

        

          <div className="text-sm font-semibold text-[#8190A7]">
            Screening
          </div>

        </div>

      </header>


      {/* ================= MAIN ================= */}

      <section className="mx-auto max-w-3xl px-6 py-10 lg:py-14">

        {/* BACK */}

        <button
          onClick={() => navigate("/dashboard")}
          className="mb-8 flex items-center gap-2 text-sm font-bold text-[#568FE0] transition hover:text-[#3D72B8]"
        >
          <ArrowLeft size={17} />

          Back to dashboard
        </button>


        {/* ================= INTRO ================= */}

        <div className="text-center">

          <p className="text-sm font-bold uppercase tracking-[0.12em] text-[#79A4E8]">
            Child's screening
          </p>

          <h1 className="mt-3 font-[Quicksand] text-3xl font-bold leading-tight text-[#243B67] md:text-4xl">
            Let's get started
          </h1>

          <p className="mx-auto mt-4 max-w-md text-sm leading-7 text-[#71809A]">
            Choose how you'd like to complete {childName}'s screening.
          </p>

        </div>


        {/* ================= ACTIVITY CARDS ================= */}

        <div className="mt-10 grid gap-6 md:grid-cols-2">


          {/* QUESTIONNAIRE */}

          <ActivityCard
            icon={<ClipboardList size={22} />}
            illustration="/illustrations/questionnaire.png"
            title="Questionnaire"
            description="Answer questions based on what you've observed."
            completed={questionnaireCompleted}
            onClick={startQuestionnaire}
            actionText={questionnaireCompleted ? "Review" : "Start"}
          />


          {/* VIDEO ACTIVITY */}

          <ActivityCard
            icon={<Video size={22} />}
            illustration="/illustrations/video-activity.png"
            title="Video activity"
            description="Follow a simple parent script and record your child."
            completed={videoCompleted}
            onClick={startVideo}
            actionText={videoCompleted ? "Review video" : "View script"}
          />

        </div>


        {/* ================= NOTE ================= */}

        <p className="mt-8 text-center text-sm text-[#8190A7]">
          You can complete either activity first.
        </p>


        {/* ================= CONTINUE ================= */}

        {completedCount === 2 && (

          <div className="mt-10 flex justify-center">

            <button
              onClick={() =>
                navigate(`/screening/${childId}/results`)
              }
              className="flex items-center gap-2 rounded-full bg-[#4E8DE3] px-7 py-3.5 font-bold text-white shadow-[0_10px_25px_rgba(78,141,227,0.20)] transition hover:bg-[#397CCF]"
            >
              See screening results

              <ArrowRight size={18} />

            </button>

          </div>

        )}

      </section>

    </main>
  );
}


/* =========================================================
   ACTIVITY CARD
========================================================= */

function ActivityCard({
  icon,
  illustration,
  title,
  description,
  completed,
  onClick,
  actionText,
}) {
  return (

    <button
      type="button"
      onClick={onClick}
      className="group relative flex flex-col items-start overflow-hidden rounded-[28px] border border-[#E8EEF5] bg-white p-6 text-left shadow-[0_14px_45px_rgba(55,80,120,0.06)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_20px_55px_rgba(55,80,120,0.10)]"
    >

      {completed && (

        <div className="absolute right-5 top-5 flex items-center gap-1.5 rounded-full bg-[#EAF7EF] px-3 py-1.5 text-xs font-bold text-[#62A878]">

          <Check size={13} />

          Completed

        </div>

      )}


      {/* SMALL IMAGE */}

      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#F3F8FD] p-3">

        <img
          src={illustration}
          alt=""
          className="h-full w-full object-contain"
        />

      </div>


      {/* CONTENT */}

      <div className="mt-5 flex items-center gap-2 text-[#6E9BE5]">

        {icon}

        <h3 className="font-[Quicksand] text-lg font-bold text-[#344C72]">
          {title}
        </h3>

      </div>

      <p className="mt-2 text-sm leading-6 text-[#8190A7]">
        {description}
      </p>


      <span className="mt-5 flex items-center gap-1.5 text-sm font-bold text-[#568FE0] transition group-hover:gap-2.5 group-hover:text-[#397CCF]">
        {actionText}
        <ArrowRight size={16} />
      </span>

    </button>
  );
}

export default Screening;
