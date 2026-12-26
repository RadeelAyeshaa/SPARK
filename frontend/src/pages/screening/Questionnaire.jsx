import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, ArrowRight, Loader2 } from "lucide-react";
import {
  clearScreeningHistory,
  getScreeningHistory,
  getScreeningQuestions,
  predictQuestionnaire,
  saveScreeningToHistory,
} from "../../services/questionService";
import {
  BackLink,
  Badge,
  Bar,
  Button,
  Card,
  DISPLAY,
  Eyebrow,
  formatDateTime,
  Loading,
  Notice,
  tone,
} from "../../components/ui";

const SUBSCORE_LABELS = {
  social: "Social interaction",
  communication: "Communication",
  behaviour: "Play & behaviour",
};

const LETTERS = ["A", "B", "C", "D", "E"];

// Each answer is stored as the option's position (0-4) = the score the model expects.
const answerKey = (q) => q.feature_key || q.question_id;

// Every completed questionnaire for this child, newest first.
function ScreeningHistory({ history, onClear }) {
  return (
    <div>
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-ink">Previous screenings ({history.length})</h2>
        <button onClick={onClear} className="text-xs font-semibold text-muted hover:text-danger">
          Clear history
        </button>
      </div>
      <ul className="mt-3 divide-y-2 divide-line rounded-lg border-2 border-line">
        {history.map((h, i) => (
          <li key={h.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
            <span className="text-muted">
              {i === 0 && <b className="mr-1.5 text-ink">Latest</b>}
              {formatDateTime(h.completed_at)}
              <span className="ml-2 hidden opacity-70 sm:inline">
                total {h.result.total_score}/{h.result.max_total_score}
              </span>
            </span>
            <Badge color={h.result.color} className="shrink-0">
              {h.result.category} · {h.result.severity_score}%
            </Badge>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Questionnaire() {
  const navigate = useNavigate();
  const { childId } = useParams();
  const storageKey = `spark_questionnaire_${childId}`;

  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [answers, setAnswers] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey)) || {};
    } catch {
      return {};
    }
  });

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState(() => getScreeningHistory(childId));

  useEffect(() => {
    async function loadQuestions() {
      try {
        setQuestions(await getScreeningQuestions());
      } catch (err) {
        setError("Unable to load screening questions.");
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    loadQuestions();
  }, []);

  // Save progress so parents can finish later (FE-6)
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(answers));
    } catch {
      /* storage unavailable – ignore */
    }
  }, [answers, storageKey]);

  const question = questions[currentQuestion];
  const selectedAnswer = question ? answers[answerKey(question)] : undefined;
  const hasAnswer = selectedAnswer !== undefined && selectedAnswer !== null;
  const isLast = currentQuestion === questions.length - 1;

  const selectAnswer = (score) => {
    if (!question) return;
    setAnswers((previous) => ({ ...previous, [answerKey(question)]: score }));
  };

  const goBack = () => {
    if (currentQuestion === 0) {
      navigate("/dashboard");
      return;
    }
    setCurrentQuestion((previous) => previous - 1);
  };

  const submit = async () => {
    setSubmitting(true);
    setSubmitError("");
    try {
      const payload = {};
      questions.forEach((q) => {
        payload[answerKey(q)] = answers[answerKey(q)];
      });
      const prediction = await predictQuestionnaire(payload);
      setResult(prediction);
      setHistory(saveScreeningToHistory(childId, payload, prediction));
      sessionStorage.setItem(`spark_questionnaire_result_${childId}`, JSON.stringify(prediction));
      localStorage.removeItem(storageKey);
    } catch (err) {
      console.error(err);
      setSubmitError(
        "We couldn't analyse the answers. Please make sure the SPARK server is running and try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const goNext = () => {
    if (!hasAnswer || submitting) return;
    if (!isLast) {
      setCurrentQuestion((previous) => previous + 1);
      return;
    }
    submit();
  };

  // Keyboard: 1–5 or A–E picks an answer, Enter goes on
  useEffect(() => {
    if (!question || result) return;
    const onKey = (e) => {
      if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
      const options = question.options || [];
      const byNumber = Number(e.key) - 1;
      const byLetter = LETTERS.indexOf(e.key.toUpperCase());
      const index = byNumber >= 0 && byNumber < 5 ? byNumber : byLetter;
      if (index >= 0 && index < options.length) selectAnswer(index);
      else if (e.key === "Enter") goNext();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const startOver = () => {
    setAnswers({});
    setCurrentQuestion(0);
    setResult(null);
    setSubmitError("");
  };

  const clearHistory = () => {
    clearScreeningHistory(childId);
    setHistory([]);
  };

  if (loading) return <Loading label="Loading questions..." />;

  if (error || questions.length === 0) {
    return (
      <section className="mx-auto max-w-md px-5 py-16">
        <Card className="text-center">
          <Notice>{error || "No screening questions are available at this time."}</Notice>
          <Button className="mt-6" onClick={() => navigate("/dashboard")}>
            Back to dashboard
          </Button>
        </Card>
      </section>
    );
  }

  // ============================================================ RESULT
  if (result) {
    const t = tone(result.color);

    return (
      <section className="mx-auto max-w-6xl px-5 py-10 lg:px-8 lg:py-14">
        <BackLink onClick={() => navigate("/dashboard")}>Back to dashboard</BackLink>

        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          {/* Main result */}
          <Card>
            <Eyebrow>Questionnaire result</Eyebrow>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <h1 className={`${DISPLAY} text-4xl font-extrabold tracking-tight ${t.text}`}>
                {result.category}
              </h1>
              <Badge color={result.color}>{result.severity_level} severity</Badge>
            </div>
            <p className="mt-4 max-w-2xl text-[15px] leading-7 text-ink">{result.recommendation}</p>

            <div className="mt-7 rounded-lg border-2 border-line p-4">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-semibold text-ink">Severity score</span>
                <span className={`${DISPLAY} text-2xl font-bold text-ink`}>
                  {result.severity_score}
                  <span className="text-sm font-medium text-muted"> / 100</span>
                </span>
              </div>
              <Bar value={Math.max(result.severity_score, 2)} className={t.bar} height="h-3" />
              <p className="mt-2 text-xs text-muted">Model confidence: {result.confidence}%</p>
            </div>

            {result.needs_followup && (
              <Notice type="warning" className="mt-4 flex gap-2">
                <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                The answers sit close to the decision boundary, so this result is uncertain. A
                follow-up with a professional is a good idea.
              </Notice>
            )}

            <h2 className="mt-8 text-sm font-semibold text-ink">What influenced this result most</h2>
            <ul className="mt-3 space-y-2">
              {result.top_factors.map((f) => (
                <li
                  key={f.feature_key}
                  className={`flex gap-3 rounded-lg border-2 px-4 py-3 text-sm ${
                    f.direction === "concern" ? "border-danger/20 bg-danger-soft" : "border-ok/20 bg-ok-soft"
                  }`}
                >
                  <span
                    className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${
                      f.direction === "concern" ? "bg-danger" : "bg-ok"
                    }`}
                  />
                  <span>
                    <span className="font-semibold text-ink">{f.factor}</span>
                    <span className="block text-xs text-muted">
                      Q{f.question_number}: you answered “{f.answer}”
                    </span>
                  </span>
                </li>
              ))}
            </ul>

            <h2 className="mt-8 text-sm font-semibold text-ink">Area scores</h2>
            <div className="mt-3 grid gap-4 sm:grid-cols-3">
              {Object.entries(result.subscores).map(([key, s]) => (
                <div key={key} className="rounded-lg border-2 border-line p-3.5">
                  <p className="text-xs text-muted">{SUBSCORE_LABELS[key] || key}</p>
                  <p className={`${DISPLAY} mt-1 text-2xl font-bold text-ink`}>{s.percent}%</p>
                  <div className="mt-2">
                    <Bar value={s.percent} />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted">Higher % = more concerns reported in that area.</p>

            <p className="mt-8 border-t-2 border-line pt-5 text-xs leading-5 text-muted">{result.disclaimer}</p>
          </Card>

          {/* Side column */}
          <div className="space-y-6">
            <div className="rounded-xl bg-brand p-6 text-white">
              <Eyebrow className="!text-white/60">Next step</Eyebrow>
              <h2 className={`${DISPLAY} mt-2 text-2xl font-bold`}>Record a play video</h2>
              <p className="mt-2 text-sm leading-6 text-white/75">
                The video checks eye contact, response to name, expressions and repetitive movements.
                It takes 2–3 minutes.
              </p>
              <button
                onClick={() => navigate(`/screening/${childId}/video-intro`)}
                className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-marigold text-sm font-semibold text-ink transition hover:brightness-95"
              >
                Continue to video <ArrowRight size={16} />
              </button>
            </div>

            <Card className="!p-5">
              {history.length > 1 ? (
                <ScreeningHistory history={history} onClear={clearHistory} />
              ) : (
                <p className="text-sm text-muted">This is the first screening for this child.</p>
              )}
              <Button variant="secondary" className="mt-4 w-full" onClick={startOver}>
                Answer the questions again
              </Button>
            </Card>
          </div>
        </div>
      </section>
    );
  }

  // ============================================================ QUESTION
  const options = question.options || [];

  return (
    <section className="mx-auto max-w-3xl px-5 py-10 lg:py-14">
      <BackLink onClick={goBack}>{currentQuestion === 0 ? "Back to dashboard" : "Previous question"}</BackLink>

      {/* Progress */}
      <div className="flex items-center justify-between text-sm">
        <Eyebrow>{(question.category || "Questionnaire").replaceAll("_", " ")}</Eyebrow>
        <span className="font-semibold text-ink">
          {currentQuestion + 1}
          <span className="font-normal text-muted"> / {questions.length}</span>
        </span>
      </div>
      <div className="mt-3 flex gap-1.5">
        {questions.map((q, i) => {
          const done = answers[answerKey(q)] !== undefined;
          return (
            <button
              key={answerKey(q)}
              onClick={() => (done || i <= currentQuestion ? setCurrentQuestion(i) : null)}
              aria-label={`Question ${i + 1}`}
              className={`h-1.5 flex-1 rounded-full transition ${
                i === currentQuestion ? "bg-ink" : done ? "bg-brand/40" : "bg-line"
              }`}
            />
          );
        })}
      </div>

      <Card className="mt-8">
        <h1 className={`${DISPLAY} text-2xl font-bold leading-snug tracking-tight text-ink md:text-3xl`}>
          {question.question_text}
        </h1>
        <p className="mt-2 text-sm text-muted">Choose the answer that best describes what you usually see.</p>

        <div className="mt-7 space-y-2.5" role="radiogroup">
          {options.map((option, index) => {
            const selected = selectedAnswer === index;
            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => selectAnswer(index)}
                className={`flex w-full items-center gap-4 rounded-[10px] border-2 px-4 py-3.5 text-left transition ${
                  selected ? "border-ink bg-brand-soft" : "border-line bg-surface hover:border-muted"
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-xs font-bold transition ${
                    selected ? "bg-brand text-white" : "bg-paper text-muted"
                  }`}
                >
                  {LETTERS[index]}
                </span>
                <span className={`text-[15px] ${selected ? "font-semibold text-ink" : "text-ink"}`}>{option}</span>
              </button>
            );
          })}
        </div>

        <Button size="lg" className="mt-7 w-full" onClick={goNext} disabled={!hasAnswer || submitting}>
          {submitting ? (
            <>
              <Loader2 size={18} className="animate-spin" /> Analysing answers...
            </>
          ) : (
            <>
              {isLast ? "See the result" : "Next question"} <ArrowRight size={17} />
            </>
          )}
        </Button>

        <p className="mt-3 text-center text-xs text-muted">
          {hasAnswer ? "Tip: press 1–5 to answer and Enter to continue." : "Select an answer to continue."}
        </p>
        <Notice className="mt-3">{submitError}</Notice>
      </Card>

      <p className="mx-auto mt-6 max-w-xl text-center text-xs leading-5 text-muted">
        There are no right or wrong answers. Your progress is saved automatically, so you can finish
        later.
      </p>

      {currentQuestion === 0 && history.length > 0 && (
        <Card className="mt-8 !p-5">
          <ScreeningHistory history={history} onClear={clearHistory} />
        </Card>
      )}
    </section>
  );
}

export default Questionnaire;
