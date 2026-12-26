import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  Camera,
  Check,
  Eye,
  Loader2,
  Megaphone,
  MessageSquareText,
  RotateCcw,
  Smile,
  Square,
  Upload,
  Video,
  Waves,
} from "lucide-react";
import { analyzeVideo, getVideoHistory, saveVideoResult } from "../../services/videoService";
import { supabase } from "../../services/supabaseClient";
import { calculateAgeInMonths } from "../../utilis/ageUtils";
import {
  BackLink,
  Badge,
  Bar,
  Button,
  Card,
  DISPLAY,
  Eyebrow,
  formatDateTime,
  Notice,
  tone,
} from "../../components/ui";

/*
  Video screening (Module 7)
  1. intro  -> 2. record (guided prompts) or upload  -> 3. review  -> 4. analysing -> 5. results
  During recording the app tells the parent when to call the child's name and stores the exact
  times, so the backend can measure how quickly the child turns to their name.
*/

const MAX_SECONDS = 180;

// Analysis on a laptop CPU takes roughly 2.4 x the video length (measured) plus ~0.5 x for speech,
// used for the progress estimate.
const SECONDS_PER_VIDEO_SECOND = 2.9;

// Guided script the parent follows while recording.
// type "call" = parent calls the child's name (used to measure response to name).
// {name} is replaced with the child's name. Each activity targets one of the 4 video checks.
const SCRIPT = [
  {
    at: 0, title: "Get ready to play", check: "Warm-up",
    do: "Sit on the floor 1–2 metres in front of your child, at their eye level. Play together with a toy, like blocks or a ball.",
    say: "Let's play together!",
  },
  {
    at: 12, type: "call", title: "Call the name (1 of 3)", check: "Response to name",
    do: "Wait until your child is looking at the toy, not at you. Call once in your normal voice. Don't touch, wave or clap. Then tap the button.",
    say: "{name}!",
  },
  {
    at: 20, title: "Keep playing", check: "Eye contact",
    do: "Play and talk to your child as usual. Look at their face and wait for them to look back.",
    say: "What's this? Wow, look at the blocks!",
  },
  {
    at: 35, title: "Point and share", check: "Eye contact",
    do: "Point at something interesting across the room (a lamp, a picture). Keep pointing for a few seconds.",
    say: "Look! Look at that!",
  },
  {
    at: 45, type: "call", title: "Call the name (2 of 3)", check: "Response to name",
    do: "Wait until your child is busy with the toy. Call once, then stay quiet for 5 seconds. Tap the button.",
    say: "{name}!",
  },
  {
    at: 53, title: "Smile with a toy", check: "Facial expressions",
    do: "Hold a favourite toy next to your face. Smile big at your child.",
    say: "Look what I have! Do you want it?",
  },
  {
    at: 68, title: "Peek-a-boo", check: "Facial expressions",
    do: "Cover your face with your hands, wait 2 seconds, then open them with a happy face. Repeat 3 times.",
    say: "Where's Mummy/Daddy?… Peek-a-boo!",
  },
  {
    at: 85, type: "call", title: "Call the name (3 of 3)", check: "Response to name",
    do: "Wait until your child is looking away from you. Call once, then stay quiet. Tap the button.",
    say: "{name}!",
  },
  {
    at: 93, title: "Free play", check: "Repetitive movements",
    do: "Give your child their favourite toy. Sit back and let them play the way they like. Don't talk much and don't stop any movements.",
    say: "You play. I'm watching!",
  },
  {
    at: 150, title: "All done", check: "Finish",
    do: "You can stop the recording now.",
    say: "All done! Great job!",
  },
];

const TIPS = [
  "Use a bright room with light in front of your child, not behind.",
  "Place the phone or laptop at your child's eye level, 1–2 m away.",
  "Keep your child's face and whole upper body in the picture.",
  "Only your child should be in the picture. You sit next to the camera.",
];

// Short ideas shown when the parent records without the play guide
const FREE_IDEAS = [
  "Play together the way you usually do.",
  "Once or twice, call your child's name while they are busy, then tap the yellow button.",
  "Smile, point at things and let your child play freely for a while.",
];

// Shown one after another while the server works. These are an estimate from the video length:
// the server doesn't report its progress. Unsuitable videos are rejected by a quick check first.
const STAGES = [
  { until: 0.1, label: "Checking the video shows a young child" },
  { until: 0.35, label: "Finding your child in each frame" },
  { until: 0.5, label: "Measuring eye contact and response to name" },
  { until: 0.6, label: "Reading facial expressions" },
  { until: 0.82, label: "Checking for repetitive movements" },
  { until: 1, label: "Listening to speech and sounds" },
];

const EMOTION_LABELS = {
  happy: "Happy",
  neutral: "Neutral",
  sad: "Sad",
  surprise: "Surprised",
  angry: "Angry",
  fear: "Fearful",
  disgust: "Disgusted",
};

const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

function parseTimes(text) {
  // "0:15, 0:45, 1:20" or "15, 45" -> seconds
  return text
    .split(/[,\s]+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => {
      if (t.includes(":")) {
        const [m, s] = t.split(":");
        return Number(m) * 60 + Number(s);
      }
      return Number(t);
    })
    .filter((n) => Number.isFinite(n) && n >= 0);
}

function MetricCard({ icon: Icon, title, children }) {
  return (
    <div className="rounded-lg border-2 border-line p-5">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
        <Icon size={16} /> {title}
      </h2>
      {children}
    </div>
  );
}

function VideoScreening() {
  const navigate = useNavigate();
  const { childId } = useParams();

  const [step, setStep] = useState("intro"); // intro | record | review | analysing | result
  const [mode, setMode] = useState(null); // record | upload
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [videoDuration, setVideoDuration] = useState(0);
  const [nameCalls, setNameCalls] = useState([]);
  const [manualTimes, setManualTimes] = useState("");
  const [progress, setProgress] = useState(0);
  const [analysisSeconds, setAnalysisSeconds] = useState(0);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState(() => getVideoHistory(childId));

  // recording state
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const startRef = useRef(0);
  const timerRef = useRef(null);
  const callsRef = useRef([]);
  const lastTapRef = useRef(-99);
  const [callCount, setCallCount] = useState(0);
  const [justTapped, setJustTapped] = useState(false);
  // The play guide is optional: parents can switch it on if they'd like ideas for what to do.
  const [showGuide, setShowGuide] = useState(false);
  const guideUsedRef = useRef(false); // was the guide on at any point during the recording?
  const [recording, setRecording] = useState(false);
  useEffect(() => {
    if (recording && showGuide) guideUsedRef.current = true;
  }, [recording, showGuide]);
  const [elapsed, setElapsed] = useState(0);
  const [cameraError, setCameraError] = useState("");
  const [childName, setChildName] = useState("");
  const [childAgeMonths, setChildAgeMonths] = useState(null);

  useEffect(() => {
    supabase
      .from("children")
      .select("name, date_of_birth")
      .eq("child_id", childId)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.name) setChildName(data.name.split(" ")[0]);
        if (data?.date_of_birth) setChildAgeMonths(calculateAgeInMonths(data.date_of_birth));
      })
      .catch(() => {});
  }, [childId]);

  const fill = (text) => text.replaceAll("{name}", childName || "[your child's name]");

  const questionnaire = (() => {
    try {
      return JSON.parse(sessionStorage.getItem(`spark_questionnaire_result_${childId}`));
    } catch {
      return null;
    }
  })();

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  useEffect(
    () => () => {
      clearInterval(timerRef.current);
      stopStream();
    },
    []
  );

  useEffect(() => () => previewUrl && URL.revokeObjectURL(previewUrl), [previewUrl]);

  // attach the camera stream once the <video> element is on screen
  useEffect(() => {
    if (step === "record" && videoRef.current && streamRef.current && !videoRef.current.srcObject) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  });

  // timer for the analysing screen
  useEffect(() => {
    if (step !== "analysing") return;
    const started = Date.now();
    setAnalysisSeconds(0);
    const id = setInterval(() => setAnalysisSeconds((Date.now() - started) / 1000), 500);
    return () => clearInterval(id);
  }, [step]);

  // ---------------------------------------------------------------- camera
  const openCamera = async () => {
    setCameraError("");
    setMode("record");
    setStep("record");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "environment" },
        audio: true,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
    } catch (err) {
      console.error(err);
      setCameraError(
        "We couldn't open the camera. Please allow camera access in your browser, or upload a video instead."
      );
    }
  };

  const currentPrompt = [...SCRIPT].reverse().find((p) => elapsed >= p.at) || SCRIPT[0];
  const promptIndex = SCRIPT.indexOf(currentPrompt);
  const nextPrompt = SCRIPT[promptIndex + 1];

  const startRecording = () => {
    if (!streamRef.current) return;
    chunksRef.current = [];
    callsRef.current = [];
    lastTapRef.current = -99;
    guideUsedRef.current = showGuide;
    setCallCount(0);
    const type = ["video/webm;codecs=vp8,opus", "video/webm", "video/mp4"].find(
      (t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)
    );
    const rec = new MediaRecorder(streamRef.current, type ? { mimeType: type } : undefined);
    rec.ondataavailable = (e) => e.data.size && chunksRef.current.push(e.data);
    rec.onstop = () => {
      const recordedSeconds = (Date.now() - startRef.current) / 1000;
      const mime = rec.mimeType || "video/webm";
      const ext = mime.includes("mp4") ? "mp4" : "webm";
      const blob = new Blob(chunksRef.current, { type: mime });
      const f = new File([blob], `recording.${ext}`, { type: mime });
      // Only the moments the parent confirmed with a tap are used (nothing is assumed from the guide).
      setNameCalls([...callsRef.current].sort((a, b) => a - b));
      setVideoDuration(recordedSeconds);
      setFile(f);
      setPreviewUrl(URL.createObjectURL(blob));
      stopStream();
      setStep("review");
    };
    rec.start(1000);
    recorderRef.current = rec;
    // eslint-disable-next-line react-hooks/purity -- runs in a click handler, not during render
    startRef.current = Date.now();
    setElapsed(0);
    setRecording(true);
    timerRef.current = setInterval(() => {
      const s = (Date.now() - startRef.current) / 1000;
      setElapsed(s);
      if (s >= MAX_SECONDS) stopRecording();
    }, 250);
  };

  const stopRecording = () => {
    clearInterval(timerRef.current);
    setRecording(false);
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  };

  const tapNameCalled = () => {
    const t = Math.round(((Date.now() - startRef.current) / 1000) * 10) / 10;
    if (t - lastTapRef.current < 3) return; // ignore double taps
    lastTapRef.current = t;
    callsRef.current.push(t);
    setCallCount(callsRef.current.length);
    setJustTapped(true);
    setTimeout(() => setJustTapped(false), 1500);
  };

  // ---------------------------------------------------------------- upload
  const onFile = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 200 * 1024 * 1024) {
      setError("The video is larger than 200 MB. Please choose a shorter video.");
      return;
    }
    setError("");
    setMode("upload");
    setFile(f);
    setVideoDuration(0);
    setPreviewUrl(URL.createObjectURL(f));
    setNameCalls([]);
    setStep("review");
  };

  // ---------------------------------------------------------------- analyse
  const submit = async () => {
    setStep("analysing");
    setProgress(0);
    setError("");
    const calls = mode === "upload" ? parseTimes(manualTimes) : nameCalls;
    try {
      const res = await analyzeVideo(file, calls, childAgeMonths, setProgress);
      res.recording_mode = mode === "upload" ? "upload" : guideUsedRef.current ? "guided" : "free";
      setResult(res);
      // rejected videos (e.g. an adult instead of a child) are not saved to the history
      if (res.relevant !== false) setHistory(saveVideoResult(childId, res));
      setStep("result");
    } catch (err) {
      setError(err.message);
      setStep("review");
    }
  };

  const restart = () => {
    setFile(null);
    setPreviewUrl("");
    setResult(null);
    setNameCalls([]);
    setManualTimes("");
    setElapsed(0);
    setVideoDuration(0);
    setStep("intro");
  };

  const back =
    step === "intro" ? (
      <BackLink onClick={() => navigate(`/screening/${childId}`)}>Back to questionnaire</BackLink>
    ) : step === "analysing" ? null : (
      <BackLink onClick={restart}>Start again</BackLink>
    );

  // ================================================================ INTRO
  if (step === "intro") {
    return (
      <section className="mx-auto max-w-6xl px-5 py-10 lg:px-8 lg:py-14">
        {back}
        <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
          <Card>
            <Eyebrow>Step 2 of 2 · Play video</Eyebrow>
            <h1 className={`${DISPLAY} mt-2 text-3xl font-bold tracking-tight text-ink sm:text-4xl`}>
              Record a short play video
            </h1>
            <p className="mt-3 max-w-2xl text-[15px] leading-7 text-muted">
              SPARK looks at how your child looks at you, responds to their name, shows expressions and
              moves while playing. Just play together as you normally would for 2–3 minutes.
            </p>

            <ul className="mt-6 grid gap-2.5 sm:grid-cols-2">
              {TIPS.map((t) => (
                <li key={t} className="flex gap-2.5 rounded-lg bg-paper p-3.5 text-sm text-ink">
                  <Check size={16} className="mt-0.5 shrink-0 text-ok" />
                  {t}
                </li>
              ))}
            </ul>

            <GuideToggle on={showGuide} onChange={setShowGuide} className="mt-6" />

            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <Button size="lg" onClick={openCamera}>
                <Camera size={18} /> Start recording
              </Button>
              <label className="inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-[10px] border-2 border-line bg-surface px-6 text-[15px] font-semibold text-ink transition hover:border-ink">
                <Upload size={18} /> Upload a video
                <input type="file" accept="video/*" className="hidden" onChange={onFile} />
              </label>
            </div>
            <Notice className="mt-4">{error}</Notice>
            <p className="mt-5 text-xs text-muted">
              Your video is analysed and then deleted straight away. It is not stored.
            </p>
          </Card>

          {/* Script */}
          <Card className="!p-5">
            <h2 className="text-sm font-semibold text-ink">The play guide (optional)</h2>
            <p className="mt-1 text-xs text-muted">
              Some ideas if you're not sure what to do. If you turn it on, each step appears on screen
              while you record. You can also play your own way.
            </p>
            <ol className="mt-4 space-y-1.5">
              {SCRIPT.map((p) => (
                <li
                  key={p.at}
                  className={`grid grid-cols-[40px_1fr] gap-2 rounded-md px-2.5 py-2 text-xs ${
                    p.type === "call" ? "bg-marigold/20" : ""
                  }`}
                >
                  <span className="font-semibold tabular-nums text-muted">{fmt(p.at)}</span>
                  <span>
                    <b className="text-ink">{p.title}</b>
                    <span className="block text-muted">“{fill(p.say)}”</span>
                  </span>
                </li>
              ))}
            </ol>
            <p className="mt-3 flex items-center gap-2 text-xs text-muted">
              <span className="h-3 w-3 rounded-sm bg-marigold/40" /> Highlighted steps: call your child's
              name
            </p>
          </Card>
        </div>

        {history.length > 0 && <VideoHistory history={history} />}
      </section>
    );
  }

  // ================================================================ RECORD
  if (step === "record") {
    const isCall = showGuide && currentPrompt.type === "call" && recording;
    const tapButton = (
      <Button
        variant="call"
        size="lg"
        className={`mt-4 w-full border-2 ${isCall ? "border-ink" : "border-transparent"}`}
        onClick={tapNameCalled}
      >
        {justTapped ? (
          <>
            <Check size={18} /> Saved
          </>
        ) : (
          <>
            <Megaphone size={18} /> I called the name
          </>
        )}
      </Button>
    );
    return (
      <section className="mx-auto max-w-6xl px-5 py-10 lg:px-8">
        {back}
        {cameraError ? (
          <Card className="mx-auto max-w-xl text-center">
            <Notice>{cameraError}</Notice>
            <label className="mt-6 inline-flex h-11 cursor-pointer items-center gap-2 rounded-[10px] bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-dark">
              <Upload size={17} /> Upload a video instead
              <input type="file" accept="video/*" className="hidden" onChange={onFile} />
            </label>
          </Card>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[1fr_400px]">
            {/* Camera */}
            <div>
              <div className="relative overflow-hidden rounded-xl border-2 border-ink bg-brand-dark">
                <video ref={videoRef} muted playsInline className="aspect-video w-full object-cover" />
                {recording && (
                  <span className="absolute left-3 top-3 flex items-center gap-2 rounded-md bg-black/60 px-2.5 py-1.5 text-xs font-semibold tabular-nums text-white">
                    <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-danger" />
                    REC {fmt(elapsed)} / {fmt(MAX_SECONDS)}
                  </span>
                )}
              </div>
              {recording && showGuide && (
                <div className="mt-3">
                  <Bar value={(elapsed / SCRIPT[SCRIPT.length - 1].at) * 100} height="h-1.5" />
                </div>
              )}
              <div className="mt-4">
                {!recording ? (
                  <Button variant="danger" size="lg" className="w-full" onClick={startRecording}>
                    <span className="h-3 w-3 rounded-full bg-white" /> Start recording
                  </Button>
                ) : (
                  <Button size="lg" className="w-full" onClick={stopRecording}>
                    <Square size={15} /> Stop recording
                  </Button>
                )}
              </div>
            </div>

            {/* Prompt */}
            <div
              className={`rounded-xl border-2 p-6 transition ${
                isCall ? "border-ink bg-marigold/25" : "border-line bg-surface"
              }`}
            >
              {recording && !showGuide ? (
                <>
                  <Eyebrow>Recording · {fmt(elapsed)}</Eyebrow>
                  <h2 className={`${DISPLAY} mt-2 text-2xl font-bold text-ink`}>Just play together</h2>
                  <ul className="mt-3 space-y-2 text-sm leading-6 text-ink">
                    {FREE_IDEAS.map((t) => (
                      <li key={t} className="flex gap-2">
                        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-ink" />
                        {t}
                      </li>
                    ))}
                  </ul>
                  {tapButton}
                  <p className="mt-2 text-xs text-muted">
                    Name calls saved: {callCount}. Stop whenever you like (at least 1 minute is best).
                  </p>
                  <button
                    onClick={() => setShowGuide(true)}
                    className="mt-4 text-xs font-semibold text-ink underline decoration-2 underline-offset-4"
                  >
                    Need some ideas? Show the play guide
                  </button>
                </>
              ) : recording ? (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <Eyebrow>
                      Step {promptIndex + 1} of {SCRIPT.length}
                    </Eyebrow>
                    <span className="rounded-md bg-paper px-2 py-1 text-[11px] font-semibold text-muted">
                      {currentPrompt.check}
                    </span>
                  </div>
                  <h2 className={`${DISPLAY} mt-2 flex items-center gap-2 text-2xl font-bold text-ink`}>
                    {isCall && <Megaphone size={22} className="shrink-0" />}
                    {currentPrompt.title}
                  </h2>
                  <p className="mt-3 text-sm leading-6 text-ink">{currentPrompt.do}</p>
                  <div className="mt-4 rounded-lg bg-brand p-4 text-white">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/60">Say</p>
                    <p className={`${DISPLAY} mt-1 text-2xl font-bold`}>“{fill(currentPrompt.say)}”</p>
                  </div>
                  {tapButton}
                  <p className="mt-2 text-xs text-muted">Name calls saved: {callCount}</p>
                  {nextPrompt && (
                    <p className="mt-4 text-xs text-muted">
                      Next in {Math.max(0, Math.ceil(nextPrompt.at - elapsed))} s: {nextPrompt.title}
                    </p>
                  )}
                  <button
                    onClick={() => setShowGuide(false)}
                    className="mt-3 text-xs font-semibold text-muted underline decoration-2 underline-offset-4 hover:text-ink"
                  >
                    Hide the guide and play my own way
                  </button>
                </>
              ) : (
                <>
                  <Video size={26} className="text-ink" />
                  <h2 className={`${DISPLAY} mt-3 text-2xl font-bold text-ink`}>Ready when you are</h2>
                  <p className="mt-2 text-sm leading-6 text-muted">
                    Check that your child's face and upper body are in the picture, then press Start. Each
                    time you call your child's name, tap the yellow button so SPARK knows when it happened.
                  </p>
                  <GuideToggle on={showGuide} onChange={setShowGuide} className="mt-5" />
                </>
              )}
            </div>
          </div>
        )}
      </section>
    );
  }

  // ================================================================ REVIEW + ANALYSING
  if (step === "review" || step === "analysing") {
    const estimate = Math.max(30, (videoDuration || 60) * SECONDS_PER_VIDEO_SECOND);
    const uploading = progress < 100;
    const fraction = uploading ? 0 : Math.min(0.97, analysisSeconds / estimate);
    const stageIndex = STAGES.findIndex((s) => fraction < s.until);
    const overdue = !uploading && analysisSeconds > estimate;

    return (
      <section className="mx-auto max-w-5xl px-5 py-10 lg:px-8">
        {back}
        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <Card className="!p-5">
            {previewUrl && (
              <video
                src={previewUrl}
                controls
                onLoadedMetadata={(e) => Number.isFinite(e.target.duration) && setVideoDuration(e.target.duration)}
                className="aspect-video w-full rounded-lg bg-black"
              />
            )}
            {mode === "record" && (
              <p className="mt-3 text-xs text-muted">
                Name called at: {nameCalls.length ? nameCalls.map(fmt).join(", ") : "not recorded"}
              </p>
            )}
          </Card>

          {step === "review" ? (
            <Card>
              <h1 className={`${DISPLAY} text-2xl font-bold text-ink`}>Check your video</h1>
              <p className="mt-2 text-sm leading-6 text-muted">
                Make sure your child is visible for most of the video. Then start the analysis.
              </p>

              {mode === "upload" && (
                <label className="mt-5 block">
                  <span className="text-sm font-semibold text-ink">
                    When did you call your child's name? <span className="font-normal text-muted">(optional)</span>
                  </span>
                  <input
                    value={manualTimes}
                    onChange={(e) => setManualTimes(e.target.value)}
                    placeholder="0:15, 0:45, 1:20"
                    className="mt-1.5 h-11 w-full rounded-[10px] border-2 border-line px-3.5 text-sm outline-none focus:border-brand"
                  />
                  <span className="mt-1 block text-xs text-muted">Leave empty to skip the response-to-name check.</span>
                </label>
              )}

              <div className="mt-6 space-y-2.5">
                <Button size="lg" className="w-full" onClick={submit}>
                  Analyse video
                </Button>
                <Button variant="secondary" className="w-full" onClick={restart}>
                  <RotateCcw size={15} /> Record again
                </Button>
              </div>
              <Notice className="mt-4">{error}</Notice>
            </Card>
          ) : (
            <Card>
              <div className="flex items-center gap-3">
                <Loader2 size={22} className="animate-spin text-ink" />
                <h1 className={`${DISPLAY} text-2xl font-bold text-ink`}>
                  {uploading ? "Uploading video" : "Analysing video"}
                </h1>
              </div>

              <div className="mt-5">
                <Bar value={uploading ? progress : fraction * 100} height="h-2.5" />
                <div className="mt-2 flex justify-between text-xs tabular-nums text-muted">
                  <span>{uploading ? `${progress}% uploaded` : `${fmt(analysisSeconds)} elapsed`}</span>
                  {!uploading && <span>about {Math.ceil(estimate / 60)} min in total</span>}
                </div>
              </div>

              <ol className="mt-6 space-y-3">
                <li className="flex items-center gap-3 text-sm">
                  <StageDot state={uploading ? "active" : "done"} /> Uploading the video
                </li>
                {STAGES.map((s, i) => (
                  <li key={s.label} className="flex items-center gap-3 text-sm">
                    <StageDot state={uploading || i > stageIndex ? "todo" : i === stageIndex ? "active" : "done"} />
                    <span className={uploading || i > stageIndex ? "text-muted" : "text-ink"}>{s.label}</span>
                  </li>
                ))}
              </ol>

              <Notice type="info" className="mt-6 !text-xs leading-5">
                {overdue
                  ? "This is taking a little longer than usual. Please keep this page open."
                  : "Please keep this page open. On a laptop this takes about 2–3 times the length of the video. The steps are estimated from the video's length. If the video isn't suitable, you'll be told within about a minute."}
              </Notice>
            </Card>
          )}
        </div>
      </section>
    );
  }

  // ================================================================ RESULTS
  const r = result;

  if (r.relevant === false) {
    return (
      <section className="mx-auto max-w-6xl px-5 py-10 lg:px-8 lg:py-14">
        <Card className="mx-auto max-w-xl">
          <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-warn-soft text-warn">
            <AlertTriangle size={22} />
          </span>
          <h1 className={`${DISPLAY} mt-4 text-3xl font-bold tracking-tight text-ink`}>
            We couldn't use this video
          </h1>
          <p className="mt-3 text-[15px] leading-7 text-ink">
            {r.relevance?.message || "This video can't be analysed. Please record your child again."}
          </p>
          <p className="mt-3 text-sm text-muted">No results were saved for this video.</p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Button className="flex-1" onClick={restart}>
              <RotateCcw size={15} /> Record again
            </Button>
            <Button variant="secondary" className="flex-1" onClick={() => navigate("/dashboard")}>
              Back to dashboard
            </Button>
          </div>
        </Card>
      </section>
    );
  }

  const t = tone(r.summary.color);
  const eye = r.eye_contact;
  const name = r.name_response;
  const ex = r.expressions;
  const st = r.repetitive_movements;

  return (
    <section className="mx-auto max-w-6xl px-5 py-10 lg:px-8 lg:py-14">
      <BackLink onClick={() => navigate("/dashboard")}>Back to dashboard</BackLink>

      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <Eyebrow>Video observations</Eyebrow>
            <h1 className={`${DISPLAY} mt-2 text-4xl font-extrabold tracking-tight ${t.text}`}>{r.summary.level}</h1>
          </div>
          <p className="text-xs text-muted sm:text-right">
            {r.recording_mode === "guided"
              ? "Recorded with the play guide"
              : r.recording_mode === "free"
              ? "Recorded without the play guide"
              : "Uploaded video"}
            <br />
            Analysed {r.quality.duration_seconds} s of video in {r.quality.processing_seconds} s
          </p>
        </div>

        {r.summary.flags.length > 0 && (
          <ul className="mt-5 space-y-2">
            {r.summary.flags.map((f) => (
              <li key={f.area} className={`rounded-lg border-2 px-4 py-3 text-sm ${t.border} ${t.soft} text-ink`}>
                {f.text}
              </li>
            ))}
          </ul>
        )}

        {r.quality.notes.length > 0 && (
          <Notice type="warning" className="mt-4 flex gap-2 !text-xs leading-5">
            <AlertTriangle size={15} className="shrink-0" />
            <div>
              {r.quality.notes.map((n) => (
                <p key={n}>{n}</p>
              ))}
            </div>
          </Notice>
        )}

        <div className="mt-7 grid gap-4 md:grid-cols-2">
          <MetricCard icon={Eye} title="Eye contact">
            <p className={`${DISPLAY} mt-3 text-4xl font-bold text-ink`}>{eye.percent}%</p>
            <p className="text-xs text-muted">of the time looking towards you</p>
            <div className="mt-3">
              <Bar value={eye.percent} />
            </div>
            <p className="mt-3 text-xs text-muted">
              {eye.looks_per_minute} looks per minute · longest look {eye.longest_look_seconds} s
            </p>
          </MetricCard>

          <MetricCard icon={Megaphone} title="Response to name">
            {name.tested ? (
              <>
                <p className={`${DISPLAY} mt-3 text-4xl font-bold text-ink`}>
                  {name.responded}
                  <span className="text-xl text-muted"> / {name.tested_calls}</span>
                </p>
                <p className="text-xs text-muted">times your child turned to their name</p>
                <ul className="mt-3 space-y-1 text-xs text-ink">
                  {name.calls.map((cl) => (
                    <li key={cl.time} className="flex gap-2">
                      <span className="w-9 tabular-nums text-muted">{fmt(cl.time)}</span>
                      {cl.result === "responded"
                        ? `turned after ${cl.latency_seconds} s`
                        : cl.result === "already_looking"
                        ? "was already looking at you"
                        : cl.result === "not_visible"
                        ? "your child was not in the picture"
                        : "did not turn within 5 s"}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="mt-3 text-sm text-muted">{name.note}</p>
            )}
          </MetricCard>

          <MetricCard icon={Smile} title="Facial expressions">
            {ex.measured ? (
              <>
                <p className="mt-3 text-sm text-ink">
                  <b className={`${DISPLAY} text-2xl`}>{ex.smiles}</b> smiles · {ex.variety} different expressions
                </p>
                <div className="mt-3 space-y-1.5">
                  {Object.entries(ex.distribution_percent)
                    .filter(([, v]) => v > 0)
                    .sort((a, b) => b[1] - a[1])
                    .map(([k, v]) => (
                      <div key={k} className="flex items-center gap-2 text-xs text-muted">
                        <span className="w-20">{EMOTION_LABELS[k] || k}</span>
                        <div className="flex-1">
                          <Bar value={v} className="bg-mint" />
                        </div>
                        <span className="w-10 text-right tabular-nums">{v}%</span>
                      </div>
                    ))}
                </div>
              </>
            ) : (
              <p className="mt-3 text-sm text-muted">{ex.note}</p>
            )}
          </MetricCard>

          <MetricCard icon={Waves} title="Repetitive movements">
            {!st.measured ? (
              <p className="mt-3 text-sm text-muted">{st.note}</p>
            ) : st.episodes.length === 0 ? (
              <p className="mt-3 flex items-center gap-2 text-sm text-ink">
                <Check size={16} className="text-ok" /> No repetitive movements were detected.
              </p>
            ) : (
              <ul className="mt-3 space-y-1.5 text-xs">
                {st.episodes.map((e) => (
                  <li key={e.start} className="flex items-center justify-between rounded-md bg-paper px-3 py-2">
                    <span>
                      <b className="text-ink">{e.label}</b>
                      <span className="text-muted">
                        {" "}
                        at {fmt(e.start)}–{fmt(e.end)}
                      </span>
                    </span>
                    <span className="text-muted">{Math.round(e.confidence * 100)}% sure</span>
                  </li>
                ))}
              </ul>
            )}
          </MetricCard>
        </div>

        {r.speech && <SpeechCard speech={r.speech} />}

        {questionnaire && (
          <div className="mt-6 flex flex-wrap items-center gap-2 rounded-lg bg-paper p-4 text-sm text-ink">
            <b>Questionnaire result:</b>
            <Badge color={questionnaire.color}>
              {questionnaire.category} · {questionnaire.severity_score}/100
            </Badge>
            <span className="text-muted">Take both results to your doctor if either one shows concerns.</span>
          </div>
        )}

        <p className="mt-6 border-t-2 border-line pt-5 text-xs leading-5 text-muted">{r.disclaimer}</p>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Button variant="secondary" className="flex-1" onClick={restart}>
            <RotateCcw size={15} /> New video
          </Button>
          <Button className="flex-1" onClick={() => navigate("/dashboard")}>
            Back to dashboard
          </Button>
        </div>
      </Card>

      {history.length > 1 && <VideoHistory history={history} />}
    </section>
  );
}

// Friendly on/off switch for the optional play guide
function GuideToggle({ on, onChange, className = "" }) {
  return (
    <label
      className={`flex cursor-pointer items-start gap-4 rounded-lg border-2 p-4 transition ${
        on ? "border-ink bg-marigold/15" : "border-line bg-paper hover:border-muted"
      } ${className}`}
    >
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span
        aria-hidden="true"
        className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand ${
          on ? "bg-brand" : "bg-line"
        }`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`}
        />
      </span>
      <span>
        <span className="block text-sm font-semibold text-ink">Not sure what to do? Show me a play guide</span>
        <span className="mt-0.5 block text-xs leading-5 text-muted">
          Simple step-by-step ideas appear on screen while you record. Totally optional: you can also
          just play your own way.
        </span>
      </span>
    </label>
  );
}

// Module 4: speech and language (from the sound track of the same video)
function SpeechCard({ speech: s }) {
  if (!s.measured) {
    return (
      <div className="mt-4 rounded-lg border-2 border-line p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
          <MessageSquareText size={16} /> Speech and sounds
        </h2>
        <p className="mt-3 text-sm text-muted">{s.note}</p>
      </div>
    );
  }
  const v = s.child_speech;
  const w = s.words;
  const a = s.acoustics;
  return (
    <div className="mt-4 rounded-lg border-2 border-line p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
          <MessageSquareText size={16} /> Speech and sounds
        </h2>
        {s.flags.length === 0 ? (
          <Badge color="green">Nothing unusual heard</Badge>
        ) : (
          <Badge color={s.flags.length > 1 ? "red" : "yellow"}>{s.flags.length} observation(s)</Badge>
        )}
      </div>

      {s.flags.length > 0 && (
        <ul className="mt-3 space-y-2">
          {s.flags.map((f) => (
            <li key={f.area} className="rounded-lg border-2 border-warn/25 bg-warn-soft px-4 py-2.5 text-sm text-ink">
              {f.text}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <div>
          <p className="text-xs text-muted">Child's sounds and words</p>
          <p className={`${DISPLAY} mt-1 text-3xl font-bold text-ink`}>{v.vocalisations}</p>
          <p className="text-xs text-muted">
            {v.speaking_seconds} s of speaking · {v.vocalisations_per_minute} per minute
          </p>
        </div>
        <div>
          <p className="text-xs text-muted">Different words heard</p>
          <p className={`${DISPLAY} mt-1 text-3xl font-bold text-ink`}>{w.vocabulary}</p>
          <p className="text-xs text-muted">{w.total} words in total</p>
        </div>
        <div>
          <p className="text-xs text-muted">Words per phrase</p>
          <p className={`${DISPLAY} mt-1 text-3xl font-bold text-ink`}>{w.mlu}</p>
          <p className="text-xs text-muted">{w.two_word_utterances} phrases of 2+ words</p>
        </div>
      </div>

      {w.unique_words.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {w.unique_words.map((word) => (
            <span key={word} className="rounded-md bg-paper px-2 py-1 text-xs font-semibold text-ink">
              {word}
            </span>
          ))}
        </div>
      )}

      <p className="mt-4 text-xs leading-5 text-muted">
        {a.pitch_median_hz && (
          <>
            Voice pitch {a.pitch_min_hz}–{a.pitch_max_hz} Hz ({a.pitch_range_semitones} semitones)
            {a.speech_rate_wpm ? ` · about ${a.speech_rate_wpm} words per minute` : ""}
            {a.volume_variability_db != null ? ` · volume variation ${a.volume_variability_db} dB` : ""}
            {" · "}
          </>
        )}
        {s.age_expectation}
      </p>

      {s.transcript.length > 0 && (
        <details className="mt-3 text-xs">
          <summary className="cursor-pointer font-semibold text-ink">What SPARK heard ({s.transcript.length} lines)</summary>
          <ul className="mt-2 space-y-1">
            {s.transcript.map((t) => (
              <li key={`${t.start}-${t.text}`} className="flex gap-2">
                <span className="w-9 shrink-0 tabular-nums text-muted">{fmt(t.start)}</span>
                <span
                  className={`w-12 shrink-0 font-semibold ${
                    t.speaker === "child" ? "text-ink" : "text-muted"
                  }`}
                >
                  {t.speaker === "child" ? "Child" : t.speaker === "parent" ? "Parent" : "?"}
                </span>
                <span className="text-ink">{t.text}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-muted">
            Child and parent are told apart by voice pitch, so a few lines may be assigned to the wrong
            person.
          </p>
        </details>
      )}

      {s.quality?.notes?.length > 0 && (
        <p className="mt-3 text-xs text-warn">{s.quality.notes.join(" ")}</p>
      )}
    </div>
  );
}

function StageDot({ state }) {
  if (state === "done") {
    return (
      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-ok text-white">
        <Check size={12} strokeWidth={3} />
      </span>
    );
  }
  if (state === "active") {
    return <span className="h-5 w-5 animate-pulse rounded-full border-[5px] border-ink" />;
  }
  return <span className="h-5 w-5 rounded-full border-2 border-line" />;
}

function VideoHistory({ history }) {
  return (
    <Card className="mt-6 !p-5">
      <h2 className="text-sm font-semibold text-ink">Previous videos ({history.length})</h2>
      <ul className="mt-3 divide-y-2 divide-line rounded-lg border-2 border-line">
        {history.map((h) => (
          <li key={h.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
            <span className="text-muted">
              {formatDateTime(h.completed_at)} · eye contact {h.result.eye_contact.percent}%
            </span>
            <Badge color={h.result.summary.color}>{h.result.summary.level}</Badge>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default VideoScreening;