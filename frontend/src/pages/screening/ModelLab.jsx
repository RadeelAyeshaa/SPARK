import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Loader2,
  Plus,
  Shuffle,
  Trash2,
} from "lucide-react";
import { getModelQuestions, predictQuestionnaireBatch } from "../../services/questionService";
import { Badge, Bar, Button, Card, DISPLAY, Loading, Notice, PageHeader } from "../../components/ui";

/*
  Model Test Lab
  --------------
  Build as many answer sets ("attempts") as you like and see the model's prediction for each
  one side by side. Every change re-runs the model automatically (POST /predict/questionnaire/batch).
  Attempts are kept in localStorage so they survive a page refresh.
*/

const STORAGE_KEY = "spark_model_lab_attempts";

const BAR = { green: "bg-ok", yellow: "bg-marigold", red: "bg-danger" };

const SUBSCORE_LABELS = {
  social: "Social",
  communication: "Communication",
  behaviour: "Play & behaviour",
};

let nextId = Date.now();
const newId = () => `a${nextId++}`;

const randomScore = () => Math.floor(Math.random() * 5);

function makeAnswers(features, fn) {
  const answers = {};
  features.forEach((f, i) => {
    answers[f] = fn(i);
  });
  return answers;
}

// Preset answer sets. Scores: 0 = typical answer ... 4 = most concerning answer.
const PRESETS = [
  { key: "typical", label: "Typical child", build: (features) => makeAnswers(features, (i) => (i % 4 === 3 ? 1 : 0)) },
  { key: "mild", label: "Mostly 2nd option", build: (features) => makeAnswers(features, () => 1) },
  { key: "mildconcerns", label: "Mild concerns", build: (features) => makeAnswers(features, (i) => (i % 2 === 0 ? 2 : 1)) },
  { key: "concerns", label: "Clear concerns", build: (features) => makeAnswers(features, (i) => (i % 3 === 0 ? 4 : 3)) },
  { key: "random", label: "Random", build: (features) => makeAnswers(features, randomScore) },
  { key: "blank", label: "Blank", build: () => ({}) },
];

function loadSaved() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved) ? saved : null;
  } catch {
    return null;
  }
}

function ScoreCell({ v }) {
  const cls =
    v === undefined
      ? "bg-paper text-muted/50"
      : v >= 3
      ? "bg-danger-soft text-danger"
      : v === 2
      ? "bg-warn-soft text-warn"
      : "bg-ok-soft text-ok";
  return (
    <span className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-xs font-bold ${cls}`}>
      {v ?? "–"}
    </span>
  );
}

function ModelLab() {
  const [questions, setQuestions] = useState([]);
  const [loadError, setLoadError] = useState("");
  const [attempts, setAttempts] = useState(() => loadSaved() || []);
  const [results, setResults] = useState({}); // id -> prediction
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState("");
  const [expanded, setExpanded] = useState({});
  const counter = useRef(attempts.length);

  const features = useMemo(() => questions.map((q) => q.feature_key), [questions]);

  // ------------------------------------------------------------ load questions
  useEffect(() => {
    getModelQuestions()
      .then(setQuestions)
      .catch((err) => {
        console.error(err);
        setLoadError("Couldn't reach the SPARK server. Start the backend (uvicorn main:app --reload) and refresh.");
      });
  }, []);

  // First visit: start with a few useful examples
  useEffect(() => {
    if (features.length && attempts.length === 0 && !loadSaved()?.length) {
      setAttempts(
        ["typical", "mild", "mildconcerns", "concerns", "random"].map((key) => {
          const p = PRESETS.find((x) => x.key === key);
          counter.current += 1;
          return { id: newId(), name: p.label, answers: p.build(features) };
        })
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [features]);

  // ------------------------------------------------------------ persist
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(attempts));
    } catch {
      /* ignore */
    }
  }, [attempts]);

  const isComplete = (a) => features.every((f) => a.answers[f] !== undefined);

  // ------------------------------------------------------------ auto-run model
  useEffect(() => {
    if (!features.length) return;
    const ready = attempts.filter(isComplete);
    if (ready.length === 0) return;
    const timer = setTimeout(async () => {
      setRunning(true);
      setRunError("");
      try {
        const out = await predictQuestionnaireBatch(ready.map((a) => ({ name: a.id, answers: a.answers })));
        const byId = {};
        out.forEach((r) => {
          byId[r.name] = r;
        });
        setResults(byId);
      } catch (err) {
        console.error(err);
        setRunError("The model couldn't be reached. Is the backend running?");
      } finally {
        setRunning(false);
      }
    }, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempts, features]);

  // ------------------------------------------------------------ actions
  const addAttempt = (preset, times = 1) => {
    const added = [];
    for (let i = 0; i < times; i++) {
      counter.current += 1;
      const name =
        preset.key === "random" || preset.key === "blank" ? `${preset.label} #${counter.current}` : preset.label;
      added.push({ id: newId(), name, answers: preset.build(features) });
    }
    setAttempts((prev) => [...prev, ...added]);
  };

  const updateAnswer = (id, feature, value) =>
    setAttempts((prev) => prev.map((a) => (a.id === id ? { ...a, answers: { ...a.answers, [feature]: value } } : a)));

  const rename = (id, name) => setAttempts((prev) => prev.map((a) => (a.id === id ? { ...a, name } : a)));

  const duplicate = (a) => {
    counter.current += 1;
    setAttempts((prev) => {
      const idx = prev.findIndex((x) => x.id === a.id);
      const copy = { id: newId(), name: `${a.name} (copy)`, answers: { ...a.answers } };
      return [...prev.slice(0, idx + 1), copy, ...prev.slice(idx + 1)];
    });
  };

  const remove = (id) => setAttempts((prev) => prev.filter((a) => a.id !== id));

  const clearAll = () => {
    setAttempts([]);
    setResults({});
  };

  const exportCsv = () => {
    const header = [
      "attempt",
      ...questions.map((q) => `Q${q.question_number}_${q.feature_key}`),
      "total_score",
      "asd_probability",
      "severity_score",
      "severity_level",
      "category",
      "confidence",
      "needs_followup",
      "top_factors",
    ];
    const rows = attempts.map((a) => {
      const r = results[a.id];
      return [
        `"${a.name.replaceAll('"', '""')}"`,
        ...features.map((f) => a.answers[f] ?? ""),
        r ? r.total_score : "",
        r ? r.asd_probability : "",
        r ? r.severity_score : "",
        r ? r.severity_level : "",
        r ? r.category : "",
        r ? r.confidence : "",
        r ? r.needs_followup : "",
        r ? `"${r.top_factors.map((t) => t.factor).join("; ")}"` : "",
      ].join(",");
    });
    const blob = new Blob([[header.join(","), ...rows].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "spark_model_lab_results.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  // ------------------------------------------------------------ summary counts
  const summary = useMemo(() => {
    const counts = { "Low Risk": 0, Monitor: 0, Refer: 0 };
    attempts.forEach((a) => {
      const r = results[a.id];
      if (r && isComplete(a) && counts[r.category] !== undefined) counts[r.category] += 1;
    });
    return counts;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [results, attempts]);

  // ------------------------------------------------------------ render
  if (loadError) {
    return (
      <section className="mx-auto max-w-xl px-5 py-16">
        <Notice>{loadError}</Notice>
      </section>
    );
  }

  if (!questions.length) return <Loading label="Loading the model's questions..." />;

  return (
    <section className="mx-auto max-w-7xl px-5 py-10 lg:px-8 lg:py-14">
      <PageHeader
        eyebrow="Model test lab · for testing, not shown to parents"
        title="Compare the model's predictions"
        description={
          <>
            Every attempt is sent to the questionnaire model as soon as all 10 answers are filled in. Scores:{" "}
            <b className="text-ink">0</b> = most typical answer … <b className="text-ink">4</b> = most
            concerning (for Q10 "stares at nothing", "Never" = 0). Typically developing toddlers in the
            training data averaged <b className="text-ink">0.7</b> per question and toddlers with ASD{" "}
            <b className="text-ink">2.0</b>, so random answers (average 2.0) look like the ASD group.
          </>
        }
      />

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        {PRESETS.map((p) => (
          <Button key={p.key} variant="secondary" size="sm" onClick={() => addAttempt(p)}>
            {p.key === "random" ? <Shuffle size={14} /> : <Plus size={14} />}
            {p.label}
          </Button>
        ))}
        <Button variant="secondary" size="sm" onClick={() => addAttempt(PRESETS.find((p) => p.key === "random"), 10)}>
          <Shuffle size={14} /> Random × 10
        </Button>

        <div className="ml-auto flex items-center gap-2">
          {running && <Loader2 size={16} className="animate-spin text-ink" />}
          <Button size="sm" onClick={exportCsv} disabled={!attempts.length}>
            <Download size={14} /> Export CSV
          </Button>
          <Button variant="ghost" size="sm" onClick={clearAll} disabled={!attempts.length}>
            Clear all
          </Button>
        </div>
      </div>

      <Notice className="mt-3">{runError}</Notice>

      {/* Comparison table */}
      {attempts.length > 0 && (
        <div className="mt-6 overflow-x-auto rounded-xl border-2 border-line bg-surface">
          <div className="flex flex-wrap gap-5 border-b-2 border-line px-5 py-3 text-xs font-semibold text-muted">
            <span className="text-ink">{attempts.length} attempts</span>
            <span className="text-ok">Low Risk: {summary["Low Risk"]}</span>
            <span className="text-warn">Monitor: {summary.Monitor}</span>
            <span className="text-danger">Refer: {summary.Refer}</span>
          </div>
          <table className="w-full min-w-[900px] text-left text-xs">
            <thead className="bg-paper text-muted">
              <tr>
                <th className="px-4 py-3 font-semibold">Attempt</th>
                {questions.map((q) => (
                  <th key={q.feature_key} className="px-1 py-3 text-center font-semibold" title={q.question_text}>
                    Q{q.question_number}
                  </th>
                ))}
                <th className="px-3 py-3 text-center font-semibold">Total</th>
                <th className="px-3 py-3 font-semibold">Probability</th>
                <th className="px-3 py-3 font-semibold">Result</th>
                <th className="px-3 py-3 text-center font-semibold">Conf.</th>
              </tr>
            </thead>
            <tbody>
              {attempts.map((a) => {
                const r = isComplete(a) ? results[a.id] : null;
                return (
                  <tr key={a.id} className="border-t-2 border-line">
                    <td className="max-w-[180px] truncate px-4 py-2.5 font-semibold text-ink">
                      <a href={`#${a.id}`} className="hover:underline">
                        {a.name}
                      </a>
                    </td>
                    {features.map((f) => (
                      <td key={f} className="px-1 py-2.5 text-center">
                        <ScoreCell v={a.answers[f]} />
                      </td>
                    ))}
                    <td className="px-3 py-2.5 text-center font-semibold text-ink">
                      {isComplete(a) ? features.reduce((s, f) => s + a.answers[f], 0) : "–"}
                      <span className="font-normal text-muted">/40</span>
                    </td>
                    <td className="px-3 py-2.5">
                      {r ? (
                        <div className="flex items-center gap-2">
                          <div className="w-20">
                            <Bar value={Math.max(r.severity_score, 2)} className={BAR[r.color] || BAR.yellow} />
                          </div>
                          <span className="font-semibold tabular-nums text-ink">{r.severity_score}%</span>
                        </div>
                      ) : (
                        <span className="text-muted">{isComplete(a) ? "…" : "incomplete"}</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      {r && (
                        <Badge color={r.color}>
                          {r.category}
                          {r.needs_followup && " · uncertain"}
                        </Badge>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-center tabular-nums text-muted">{r ? `${r.confidence}%` : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Attempt editors */}
      <div className="mt-8 grid gap-5 lg:grid-cols-2">
        {attempts.map((a) => {
          const r = isComplete(a) ? results[a.id] : null;
          const open = expanded[a.id];
          return (
            <Card key={a.id} id={a.id} className="scroll-mt-24 !p-5">
              <div className="flex items-center gap-2">
                <input
                  value={a.name}
                  onChange={(e) => rename(a.id, e.target.value)}
                  className={`${DISPLAY} min-w-0 flex-1 rounded-md border-2 border-transparent px-2 py-1 text-base font-bold text-ink hover:border-line focus:border-brand focus:outline-none`}
                />
                {r && (
                  <Badge color={r.color} className="shrink-0">
                    {r.category} · {r.severity_score}%
                  </Badge>
                )}
                <button
                  onClick={() => duplicate(a)}
                  title="Duplicate"
                  className="rounded-md p-2 text-muted hover:bg-brand-soft hover:text-ink"
                >
                  <Copy size={15} />
                </button>
                <button
                  onClick={() => remove(a.id)}
                  title="Delete"
                  className="rounded-md p-2 text-muted hover:bg-danger-soft hover:text-danger"
                >
                  <Trash2 size={15} />
                </button>
              </div>

              <div className="mt-3 space-y-1.5">
                {questions.map((q) => (
                  <label
                    key={q.feature_key}
                    className="grid grid-cols-[1fr_190px] items-center gap-3 text-xs"
                    title={q.question_text}
                  >
                    <span className="truncate text-muted">
                      <b className="text-ink">Q{q.question_number}</b> {q.question_text}
                    </span>
                    <select
                      value={a.answers[q.feature_key] ?? ""}
                      onChange={(e) =>
                        updateAnswer(a.id, q.feature_key, e.target.value === "" ? undefined : Number(e.target.value))
                      }
                      className="rounded-md border-2 border-line bg-surface px-2 py-1.5 text-xs font-semibold text-ink focus:border-brand focus:outline-none"
                    >
                      <option value="">— choose —</option>
                      {q.options.map((opt, i) => (
                        <option key={opt} value={i}>
                          {i} · {opt}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>

              {r && (
                <>
                  <button
                    onClick={() => setExpanded((e) => ({ ...e, [a.id]: !open }))}
                    className="mt-4 flex items-center gap-1 text-xs font-semibold text-ink hover:underline"
                  >
                    {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    {open ? "Hide" : "Show"} explanation
                  </button>

                  {open && (
                    <div className="mt-3 space-y-3 rounded-lg bg-paper p-4 text-xs">
                      <p className="text-ink">
                        <b>{r.prediction}</b> · probability {r.asd_probability} · severity {r.severity_level} ·
                        confidence {r.confidence}%
                      </p>
                      {r.needs_followup && (
                        <p className="flex items-center gap-1.5 font-semibold text-warn">
                          <AlertTriangle size={13} /> Close to the decision boundary (p 0.4–0.6)
                        </p>
                      )}
                      <div>
                        <p className="font-semibold text-ink">Top factors</p>
                        <ul className="mt-1 space-y-1">
                          {r.top_factors.map((t) => (
                            <li key={t.feature_key} className={t.direction === "concern" ? "text-danger" : "text-ok"}>
                              {t.direction === "concern" ? "▲" : "▼"} {t.factor} – Q{t.question_number} “{t.answer}” (
                              {t.contribution > 0 ? "+" : ""}
                              {t.contribution} log-odds)
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="flex flex-wrap gap-4 text-muted">
                        {Object.entries(r.subscores).map(([k, s]) => (
                          <span key={k}>
                            {SUBSCORE_LABELS[k] || k}: <b className="text-ink">{s.percent}%</b>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </Card>
          );
        })}
      </div>

      {attempts.length === 0 && (
        <p className="mt-10 text-center text-sm text-muted">Add an attempt with one of the buttons above.</p>
      )}
    </section>
  );
}

export default ModelLab;
