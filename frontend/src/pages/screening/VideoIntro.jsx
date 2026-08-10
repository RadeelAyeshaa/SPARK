import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  RotateCcw,
  Sun,
  Video,
  Volume2,
} from "lucide-react";

const TIPS = [
  {
    icon: <Sun size={18} />,
    text: "Find a quiet, well-lit space to record in.",
  },
  {
    icon: <Volume2 size={18} />,
    text: "Keep background noise to a minimum.",
  },
  {
    icon: <Clock size={18} />,
    text: "The activity usually takes about 3–5 minutes.",
  },
  {
    icon: <RotateCcw size={18} />,
    text: "You can re-record as many times as you like.",
  },
];

function VideoIntro() {
  const navigate = useNavigate();
  const { childId } = useParams();

  return (
    <main className="min-h-screen bg-[#FFFDF7]">

      {/* HEADER */}
      <header className="border-b border-[#EEF1F5] bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5 lg:px-10">
          

          <div className="flex items-center gap-2 text-sm font-semibold text-[#8190A7]">
            <Video size={16} />
            Video activity
          </div>
        </div>
      </header>

      {/* MAIN */}
      <section className="mx-auto max-w-2xl px-6 py-10 lg:py-14">

        {/* BACK */}
        <button
          onClick={() => navigate(`/screening/${childId}`)}
          className="mb-8 flex items-center gap-2 text-sm font-bold text-[#568FE0] transition hover:text-[#3D72B8]"
        >
          <ArrowLeft size={17} />
          Back to screening
        </button>

        <div className="rounded-[32px] border border-[#E8EEF5] bg-white p-8 shadow-[0_20px_60px_rgba(55,80,120,0.07)] md:p-10">

          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F1F7FE] text-[#568FE0]">
            <Video size={26} />
          </div>

          <p className="mt-6 text-center text-sm font-bold uppercase tracking-[0.12em] text-[#79A4E8]">
            Video activity
          </p>

          <h1 className="mt-2 text-center font-[Quicksand] text-3xl font-bold text-[#243B67]">
            Before you start recording
          </h1>

          <p className="mx-auto mt-4 max-w-lg text-center text-sm leading-7 text-[#71809A]">
            This activity helps us observe a natural moment between you
            and your child. You'll follow a short parent script, then
            record a brief video together.
          </p>

          {/* TIPS */}
          <div className="mt-8 space-y-3">
            {TIPS.map((tip, index) => (
              <div
                key={index}
                className="flex items-center gap-4 rounded-2xl border border-[#E4EAF1] bg-[#FAFCFE] px-5 py-4"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#6E9BE5] shadow-sm">
                  {tip.icon}
                </span>

                <span className="text-sm font-semibold text-[#71809A]">
                  {tip.text}
                </span>
              </div>
            ))}
          </div>

          <button
            onClick={() => navigate(`/screening/${childId}/video-script`)}
            className="mt-8 flex w-full items-center justify-center gap-2 rounded-full bg-[#4E8DE3] px-6 py-4 font-bold text-white transition hover:bg-[#397CCF]"
          >
            View parent script
            <ArrowRight size={18} />
          </button>

        </div>

        <p className="mx-auto mt-6 max-w-xl text-center text-xs leading-5 text-[#98A4B5]">
          There's nothing to prepare — SPARK will guide you through
          exactly what to say and do.
        </p>

      </section>

    </main>
  );
}

export default VideoIntro;
