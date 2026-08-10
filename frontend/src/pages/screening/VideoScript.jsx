import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Video } from "lucide-react";
import { getParentScript } from "../../services/videoScriptService";

function VideoScript() {
  const navigate = useNavigate();
  const { childId } = useParams();

  const [script, setScript] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadScript() {
      try {
        const data = await getParentScript();
        setScript(data || []);
      } catch (err) {
        setError("Unable to load the parent script.");
        console.error(err);
      } finally {
        setLoading(false);
      }
    }

    loadScript();
  }, []);

  // ------------------------------------------
  // LOADING STATE
  // ------------------------------------------
  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#FFFDF7]">
        <p className="font-semibold text-[#8190A7]">Loading script...</p>
      </main>
    );
  }

  // ------------------------------------------
  // ERROR / EMPTY STATE
  // ------------------------------------------
  if (error || script.length === 0) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#FFFDF7] px-6">
        <div className="w-full max-w-md rounded-[32px] border border-[#E8EEF5] bg-white p-8 text-center shadow-[0_20px_60px_rgba(55,80,120,0.07)]">
          <p className="text-sm font-bold text-red-500">
            {error || "No parent script is available at this time."}
          </p>
          <button
            onClick={() => navigate(`/screening/${childId}/video-intro`)}
            className="mt-6 rounded-full bg-[#4E8DE3] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#397CCF]"
          >
            Back
          </button>
        </div>
      </main>
    );
  }

  // ------------------------------------------
  // SCRIPT SCREEN
  // ------------------------------------------
  return (
    <main className="min-h-screen bg-[#FFFDF7]">

      {/* HEADER */}
      <header className="border-b border-[#EEF1F5] bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5 lg:px-10">
          

          <div className="flex items-center gap-2 text-sm font-semibold text-[#8190A7]">
            <Video size={16} />
            Parent script
          </div>
        </div>
      </header>

      {/* MAIN */}
      <section className="mx-auto max-w-2xl px-6 py-10 lg:py-14">

        {/* BACK */}
        <button
          onClick={() => navigate(`/screening/${childId}/video-intro`)}
          className="mb-8 flex items-center gap-2 text-sm font-bold text-[#568FE0] transition hover:text-[#3D72B8]"
        >
          <ArrowLeft size={17} />
          Back
        </button>

        <div className="text-center">
          <p className="text-sm font-bold uppercase tracking-[0.12em] text-[#79A4E8]">
            Parent script
          </p>

          <h1 className="mt-2 font-[Quicksand] text-3xl font-bold text-[#243B67]">
            Here's what to do
          </h1>

          <p className="mx-auto mt-4 max-w-lg text-sm leading-7 text-[#71809A]">
            Follow these steps while you record. Ask each one naturally,
            in your own words, and give your child time to respond.
          </p>
        </div>

        {/* SCRIPT ITEMS */}
        <div className="mt-8 space-y-4">
          {script.map((item, index) => (
            <div
              key={item.id ?? index}
              className="flex items-start gap-4 rounded-[24px] border border-[#E8EEF5] bg-white p-6 shadow-[0_12px_40px_rgba(55,80,120,0.05)]"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F1F7FE] text-sm font-bold text-[#568FE0]">
                {index + 1}
              </span>

              <p className="mt-1 text-sm font-semibold leading-6 text-[#344C72]">
                {item.prompt}
              </p>
            </div>
          ))}
        </div>

        <button
          onClick={() => navigate(`/screening/${childId}/video-recording`)}
          className="mt-8 flex w-full items-center justify-center gap-2 rounded-full bg-[#4E8DE3] px-6 py-4 font-bold text-white transition hover:bg-[#397CCF]"
        >
          Start recording
          <ArrowRight size={18} />
        </button>

        <p className="mx-auto mt-6 max-w-xl text-center text-xs leading-5 text-[#98A4B5]">
          You'll be able to review your video and re-record before submitting.
        </p>

      </section>

    </main>
  );
}

export default VideoScript;
