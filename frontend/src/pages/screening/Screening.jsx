
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, ClipboardList } from "lucide-react";
import { getScreeningQuestions } from "../../services/questionService";

function Questionnaire() {
  const navigate = useNavigate();
  const { childId } = useParams();

  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [answers, setAnswers] = useState({});
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    async function loadQuestions() {
      try {
        const data = await getScreeningQuestions();
        setQuestions(data || []);
      } catch (err) {
        setError("Unable to load screening questions.");
        console.error(err);
      } finally {
        setLoading(false);
      }
    }

    loadQuestions();
  }, []);

  const question = questions[currentQuestion];

  const selectedAnswer = question
    ? answers[question.question_id]
    : null;

  const progress =
    questions.length > 0
      ? ((currentQuestion + 1) / questions.length) * 100
      : 0;

  const selectAnswer = (answer) => {
    if (!question) return;

    setAnswers((previous) => ({
      ...previous,
      [question.question_id]: answer,
    }));
  };

  const goBack = () => {
    if (currentQuestion === 0) {
      navigate(`/screening/${childId}`);
      return;
    }

    setCurrentQuestion((previous) => previous - 1);
  };

  const goNext = () => {
    if (selectedAnswer === undefined || selectedAnswer === null) return;

    if (currentQuestion < questions.length - 1) {
      setCurrentQuestion((previous) => previous + 1);
      return;
    }

    setSaved(true);
  };

  const startOver = () => {
    setAnswers({});
    setCurrentQuestion(0);
    setSaved(false);
  };

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#FFFDF7]">
        <p className="font-semibold text-[#8190A7]">
          Loading questions...
        </p>
      </main>
    );
  }

  if (error || questions.length === 0) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#FFFDF7] px-6">
        <div className="w-full max-w-md rounded-[32px] border border-[#E8EEF5] bg-white p-8 text-center shadow-[0_20px_60px_rgba(55,80,120,0.07)]">
          <p className="text-sm font-bold text-red-500">
            {error || "No screening questions available at this time."}
          </p>

          <button
            onClick={() => navigate(`/screening/${childId}`)}
            className="mt-6 rounded-full bg-[#4E8DE3] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#397CCF]"
          >
            Back to screening
          </button>
        </div>
      </main>
    );
  }

  if (saved) {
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
              Questionnaire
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
              You have completed the questionnaire. You can now continue
              with the guided video activity.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <button
                onClick={() => navigate(`/screening/${childId}`)}
                className="flex flex-1 items-center justify-center rounded-full border border-[#DCE4EF] px-6 py-3 font-bold text-[#568FE0] transition hover:bg-[#F7FAFD]"
              >
                Back to screening
              </button>

              <button
                onClick={() => navigate(`/screening/${childId}/video-intro`)}
                className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[#4E8DE3] px-6 py-3 font-bold text-white transition hover:bg-[#397CCF]"
              >
                Continue to video
                <ArrowRight size={17} />
              </button>
            </div>

            <button
              onClick={startOver}
              className="mt-6 text-xs font-bold text-[#8A98AC] hover:text-[#568FE0]"
            >
              Start questionnaire again
            </button>
          </div>
        </section>
      </main>
    );
  }

  const options = question.options || [];

  return (
    <main className="min-h-screen bg-[#FFFDF7]">
      <header className="border-b border-[#EEF1F5] bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5 lg:px-10">
          <button
            onClick={() => navigate(`/screening/${childId}`)}
            className="font-[Quicksand] text-xl font-bold text-[#243B67]"
          >
            SPARK
          </button>

          <div className="flex items-center gap-2 text-sm font-semibold text-[#8190A7]">
            <ClipboardList size={16} />
            Questionnaire
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-3xl px-6 py-10 lg:py-14">
        <button
          onClick={goBack}
          className="mb-8 flex items-center gap-2 text-sm font-bold text-[#568FE0] transition hover:text-[#3D72B8]"
        >
          <ArrowLeft size={17} />
          Back
        </button>

        <div className="text-center">
          <p className="text-sm font-bold uppercase tracking-[0.12em] text-[#79A4E8]">
            {(question.category || "").replaceAll("_", " ")}
          </p>

          <p className="mt-2 text-xs font-semibold text-[#9AA6B7]">
            Question {currentQuestion + 1} of {questions.length}
          </p>
        </div>

        <div className="mt-5 h-2 overflow-hidden rounded-full bg-[#EAF0F6]">
          <div
            className="h-full rounded-full bg-[#79A4E8] transition-all duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="mt-8 rounded-[32px] border border-[#E8EEF5] bg-white p-7 shadow-[0_20px_60px_rgba(55,80,120,0.07)] md:p-10">
          <h1 className="font-[Quicksand] text-2xl font-bold leading-relaxed text-[#243B67] md:text-3xl">
            {question.question_text}
          </h1>

          <p className="mt-3 text-sm leading-6 text-[#8190A7]">
            Choose the answer that best describes what you usually observe.
          </p>

          <div className="mt-8 space-y-3">
            {options.map((option) => {
              const selected = selectedAnswer === option;

              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => selectAnswer(option)}
                  className={`flex w-full items-center gap-4 rounded-2xl border px-5 py-4 text-left transition ${
                    selected
                      ? "border-[#79A4E8] bg-[#F1F7FE] shadow-sm"
                      : "border-[#E4EAF1] bg-white hover:border-[#BFD3EB] hover:bg-[#FAFCFE]"
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition ${
                      selected
                        ? "border-[#568FE0] bg-[#568FE0]"
                        : "border-[#C8D3E0]"
                    }`}
                  >
                    {selected && (
                      <span className="h-2 w-2 rounded-full bg-white" />
                    )}
                  </span>

                  <span
                    className={`text-sm font-semibold ${
                      selected ? "text-[#344C72]" : "text-[#71809A]"
                    }`}
                  >
                    {option}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            onClick={goNext}
            disabled={selectedAnswer === undefined || selectedAnswer === null}
            className="mt-8 flex w-full items-center justify-center gap-2 rounded-full bg-[#4E8DE3] px-6 py-4 font-bold text-white transition hover:bg-[#397CCF] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {currentQuestion === questions.length - 1
              ? "Complete questionnaire"
              : "Next question"}
            <ArrowRight size={18} />
          </button>

          {(selectedAnswer === undefined || selectedAnswer === null) && (
            <p className="mt-3 text-center text-xs text-[#9AA6B7]">
              Select an answer to continue.
            </p>
          )}
        </div>

        <p className="mx-auto mt-6 max-w-xl text-center text-xs leading-5 text-[#98A4B5]">
          There are no right or wrong answers. Please choose the response
          that best reflects what you have observed.
        </p>
      </section>
    </main>
  );
}

export default Questionnaire;
