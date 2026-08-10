import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Circle,
  RotateCcw,
  Square,
  Video,
} from "lucide-react";
import { uploadScreeningVideo } from "../../services/screeningSessionService";

const STAGE = {
  LOADING: "loading",
  READY: "ready",
  RECORDING: "recording",
  REVIEW: "review",
  SUBMITTED: "submitted",
  ERROR: "error",
};

function VideoRecording() {
  const navigate = useNavigate();
  const { childId } = useParams();

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const recordedBlobRef = useRef(null);

  const [stage, setStage] = useState(STAGE.LOADING);
  const [seconds, setSeconds] = useState(0);
  const [recordedUrl, setRecordedUrl] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  // ------------------------------------------
  // CAMERA SETUP
  // ------------------------------------------
  const setupCamera = async (cancelled) => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });

      if (cancelled) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = stream;

      setStage(STAGE.READY);
    } catch (err) {
      console.error(err);
      setErrorMessage(
        "SPARK needs access to your camera and microphone to record this activity."
      );
      setStage(STAGE.ERROR);
    }
  };

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    let cancelled = false;

    async function init() {
      await setupCamera(cancelled);
    }

    init();

    return () => {
      cancelled = true;
      clearInterval(timerRef.current);
      stopStream();
    };
  }, []);

  // Keep the preview element attached to the live stream. Doing this
  // here (rather than right after getUserMedia resolves) guarantees
  // the <video> element already exists in the DOM, and re-attaches
  // it defensively on every stage change so the preview can't be
  // left stale once recording starts.
  useEffect(() => {
    if (
      (stage === STAGE.READY || stage === STAGE.RECORDING) &&
      videoRef.current &&
      streamRef.current
    ) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [stage]);

  // ------------------------------------------
  // RECORDING CONTROLS
  // ------------------------------------------
  const startRecording = () => {
    if (!streamRef.current) return;

    chunksRef.current = [];
    const recorder = new MediaRecorder(streamRef.current);

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        chunksRef.current.push(event.data);
      }
    };

    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: "video/webm" });
      recordedBlobRef.current = blob;
      setRecordedUrl(URL.createObjectURL(blob));
    };

    recorder.start();
    recorderRef.current = recorder;

    setSeconds(0);
    setStage(STAGE.RECORDING);

    timerRef.current = setInterval(() => {
      setSeconds((previous) => previous + 1);
    }, 1000);
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }

    clearInterval(timerRef.current);
    stopStream();
    setStage(STAGE.REVIEW);
  };

  const retake = async () => {
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
    }

    recordedBlobRef.current = null;
    setRecordedUrl(null);
    setSeconds(0);
    setSubmitError("");
    setStage(STAGE.LOADING);
    await setupCamera(false);
  };

  const submitVideo = async () => {
    if (!recordedBlobRef.current) return;

    setSubmitting(true);
    setSubmitError("");

    try {
      await uploadScreeningVideo(childId, recordedBlobRef.current);
      setStage(STAGE.SUBMITTED);
    } catch (err) {
      console.error(err);
      setSubmitError("We couldn't submit your video. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const formatTime = (totalSeconds) => {
    const minutes = Math.floor(totalSeconds / 60)
      .toString()
      .padStart(2, "0");
    const secs = (totalSeconds % 60).toString().padStart(2, "0");
    return `${minutes}:${secs}`;
  };

  // ------------------------------------------
  // SUBMITTED
  // ------------------------------------------
  if (stage === STAGE.SUBMITTED) {
    return (
      <main className="min-h-screen bg-[#FFFDF7]">
        <header className="border-b border-[#EEF1F5] bg-white/90">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5 lg:px-10">
            <button
              onClick={() => navigate("/dashboard")}
              className="font-[Quicksand] text-xl font-bold text-[#243B67]"
            >
              SPARK
            </button>
            <span className="text-sm font-semibold text-[#8190A7]">
              Video activity
            </span>
          </div>
        </header>

        <section className="mx-auto flex min-h-[75vh] max-w-2xl items-center justify-center px-6 py-12">
          <div className="w-full rounded-[32px] border border-[#E8EEF5] bg-white p-8 text-center shadow-[0_20px_60px_rgba(55,80,120,0.07)] md:p-12">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#EAF7EF]">
              <Check size={30} className="text-[#62A878]" />
            </div>

            <p className="mt-7 text-sm font-bold uppercase tracking-[0.12em] text-[#79A4E8]">
              Activity complete
            </p>

            <h1 className="mt-3 font-[Quicksand] text-3xl font-bold text-[#243B67]">
              Thank you for sharing.
            </h1>

            <p className="mx-auto mt-4 max-w-md text-sm leading-7 text-[#71809A]">
              Your video has been submitted for this screening. You can
              return to the screening page at any time.
            </p>

            <div className="mt-8 flex justify-center">
              <button
                onClick={() => navigate(`/screening/${childId}`)}
                className="flex items-center justify-center gap-2 rounded-full bg-[#4E8DE3] px-6 py-3 font-bold text-white transition hover:bg-[#397CCF]"
              >
                Back to screening
                <ArrowRight size={17} />
              </button>
            </div>
          </div>
        </section>
      </main>
    );
  }

  // ------------------------------------------
  // ERROR (camera / mic permission)
  // ------------------------------------------
  if (stage === STAGE.ERROR) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#FFFDF7] px-6">
        <div className="w-full max-w-md rounded-[32px] border border-[#E8EEF5] bg-white p-8 text-center shadow-[0_20px_60px_rgba(55,80,120,0.07)]">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#FFF1F1] text-red-500">
            <AlertCircle size={26} />
          </div>

          <p className="mt-5 text-sm font-bold text-red-500">
            {errorMessage}
          </p>

          <button
            onClick={() => retake()}
            className="mt-6 rounded-full bg-[#4E8DE3] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#397CCF]"
          >
            Try again
          </button>

          <button
            onClick={() => navigate(`/screening/${childId}/video-script`)}
            className="mt-4 block w-full text-xs font-bold text-[#8A98AC] transition hover:text-[#568FE0]"
          >
            Back to script
          </button>
        </div>
      </main>
    );
  }

  // ------------------------------------------
  // LOADING / READY / RECORDING / REVIEW
  // ------------------------------------------
  return (
    <main className="min-h-screen bg-[#FFFDF7]">

      {/* HEADER */}
      <header className="border-b border-[#EEF1F5] bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5 lg:px-10">
          <button
            onClick={() => navigate(`/screening/${childId}`)}
            className="font-[Quicksand] text-xl font-bold text-[#243B67]"
          >
            SPARK
          </button>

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
          onClick={() => navigate(`/screening/${childId}/video-script`)}
          className="mb-8 flex items-center gap-2 text-sm font-bold text-[#568FE0] transition hover:text-[#3D72B8]"
        >
          <ArrowLeft size={17} />
          Back to script
        </button>

        <div className="text-center">
          <p className="text-sm font-bold uppercase tracking-[0.12em] text-[#79A4E8]">
            Video activity
          </p>

          <h1 className="mt-2 font-[Quicksand] text-3xl font-bold text-[#243B67]">
            {stage === STAGE.REVIEW
              ? "Review your video"
              : "Record when you're ready"}
          </h1>
        </div>

        {/* CAMERA / PLAYBACK */}
        <div className="mt-8 overflow-hidden rounded-[32px] border border-[#E8EEF5] bg-black shadow-[0_20px_60px_rgba(55,80,120,0.07)]">
          <div className="relative aspect-video w-full bg-black">

            {stage === STAGE.LOADING && (
              <div className="flex h-full items-center justify-center text-sm font-semibold text-white/70">
                Setting up your camera...
              </div>
            )}

            {(stage === STAGE.READY || stage === STAGE.RECORDING) && (
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className="h-full w-full object-cover"
              />
            )}

            {stage === STAGE.REVIEW && recordedUrl && (
              <video
                src={recordedUrl}
                controls
                playsInline
                className="h-full w-full object-cover"
              />
            )}

            {stage === STAGE.RECORDING && (
              <div className="absolute left-4 top-4 flex items-center gap-2 rounded-full bg-black/60 px-3 py-1.5 text-xs font-bold text-white">
                <Circle size={10} className="animate-pulse fill-red-500 text-red-500" />
                REC {formatTime(seconds)}
              </div>
            )}

          </div>
        </div>

        {/* CONTROLS */}
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">

          {stage === STAGE.READY && (
            <button
              onClick={startRecording}
              className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[#4E8DE3] px-6 py-4 font-bold text-white transition hover:bg-[#397CCF]"
            >
              <Video size={18} />
              Start recording
            </button>
          )}

          {stage === STAGE.RECORDING && (
            <button
              onClick={stopRecording}
              className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[#E36B6B] px-6 py-4 font-bold text-white transition hover:bg-[#CF5555]"
            >
              <Square size={16} />
              Stop recording
            </button>
          )}

          {stage === STAGE.REVIEW && (
            <>
              <button
                onClick={retake}
                disabled={submitting}
                className="flex flex-1 items-center justify-center gap-2 rounded-full border border-[#DCE4EF] px-6 py-4 font-bold text-[#568FE0] transition hover:bg-[#F7FAFD] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RotateCcw size={17} />
                Retake
              </button>

              <button
                onClick={submitVideo}
                disabled={submitting}
                className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[#4E8DE3] px-6 py-4 font-bold text-white transition hover:bg-[#397CCF] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? "Submitting..." : "Submit video"}
                {!submitting && <ArrowRight size={18} />}
              </button>
            </>
          )}

        </div>

        {submitError && (
          <p className="mt-4 text-center text-xs font-semibold text-red-500">
            {submitError}
          </p>
        )}

        <p className="mx-auto mt-6 max-w-xl text-center text-xs leading-5 text-[#98A4B5]">
          Your video stays private and is only used for this screening.
        </p>

      </section>

    </main>
  );
}

export default VideoRecording;
