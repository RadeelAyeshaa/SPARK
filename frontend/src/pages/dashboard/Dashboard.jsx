import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ClipboardList, Plus, Video } from "lucide-react";

import { supabase } from "../../services/supabaseClient";
import { getScreeningHistory } from "../../services/questionService";
import { getVideoHistory } from "../../services/videoService";
import { calculateAgeInMonths } from "../../utilis/ageUtils";
import { Badge, Button, Card, DISPLAY, Loading, Notice, PageHeader } from "../../components/ui";

const AVATAR_COLOURS = ["bg-coral", "bg-marigold", "bg-mint", "bg-sky"];

const STEPS = [
  { n: "1", title: "Questionnaire", text: "10 short questions about everyday behaviour. About 5 minutes." },
  { n: "2", title: "Play video", text: "Record 2–3 minutes of play while the app guides you step by step." },
  { n: "3", title: "Results", text: "A clear summary you can take to your child's doctor." },
];

const formatDate = (date) =>
  new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

function ChildCard({ child, index }) {
  const navigate = useNavigate();
  const months = calculateAgeInMonths(child.date_of_birth);
  const lastQuestionnaire = getScreeningHistory(child.child_id)[0];
  const lastVideo = getVideoHistory(child.child_id)[0];

  return (
    <Card className="flex flex-col !p-6">
      <div className="flex items-center gap-4">
        <div
          className={`flex h-12 w-12 shrink-0 -rotate-3 items-center justify-center rounded-lg border-2 border-ink ${
            AVATAR_COLOURS[index % AVATAR_COLOURS.length]
          } ${DISPLAY} text-xl font-extrabold text-ink`}
        >
          {child.name?.[0]?.toUpperCase() || "?"}
        </div>
        <div className="min-w-0">
          <h3 className={`${DISPLAY} truncate text-xl font-bold text-ink`}>{child.name}</h3>
          <p className="text-sm text-muted">
            {months} months · born {formatDate(child.date_of_birth)}
          </p>
        </div>
      </div>

      <dl className="mt-5 divide-y-2 divide-line rounded-lg border-2 border-line text-sm">
        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
          <dt className="flex items-center gap-2 text-muted">
            <ClipboardList size={15} /> Questionnaire
          </dt>
          <dd>
            {lastQuestionnaire ? (
              <Badge color={lastQuestionnaire.result.color}>{lastQuestionnaire.result.category}</Badge>
            ) : (
              <span className="text-muted">Not done yet</span>
            )}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
          <dt className="flex items-center gap-2 text-muted">
            <Video size={15} /> Play video
          </dt>
          <dd>
            {lastVideo ? (
              <Badge color={lastVideo.result.summary.color}>{lastVideo.result.summary.level}</Badge>
            ) : (
              <span className="text-muted">Not done yet</span>
            )}
          </dd>
        </div>
      </dl>

      <div className="mt-5 grid grid-cols-2 gap-2">
        <Button onClick={() => navigate(`/screening/${child.child_id}`)}>
          {lastQuestionnaire ? "Questionnaire" : "Start screening"}
        </Button>
        <Button variant="secondary" onClick={() => navigate(`/screening/${child.child_id}/video-intro`)}>
          Play video
        </Button>
      </div>
    </Card>
  );
}

function Dashboard() {
  const navigate = useNavigate();
  const [children, setChildren] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const fetchChildren = async () => {
      setLoading(true);
      setError("");
      try {
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();
        if (userError) throw userError;
        if (!user) {
          navigate("/");
          return;
        }

        const { data, error: childrenError } = await supabase
          .from("children")
          .select("*")
          .eq("user_id", user.id)
          .order("date_of_birth", { ascending: false });
        if (childrenError) throw childrenError;

        setChildren(data || []);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchChildren();
  }, [navigate]);

  return (
    <section className="mx-auto max-w-6xl px-5 py-10 lg:px-8 lg:py-14">
      <PageHeader
        eyebrow="Dashboard"
        title="Your children"
        description="Pick a child to continue their screening, or add a new profile."
        action={
          <Button onClick={() => navigate("/children/add")}>
            <Plus size={17} /> Add child
          </Button>
        }
      />

      {loading && <Loading label="Loading child profiles..." />}

      {!loading && error && <Notice>{error}</Notice>}

      {!loading && !error && children.length > 0 && (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {children.map((child, i) => (
            <ChildCard key={child.child_id} child={child} index={i} />
          ))}
        </div>
      )}

      {!loading && !error && children.length === 0 && (
        <Card className="flex flex-col items-center py-14 text-center">
          <div className="flex gap-1.5">
            {AVATAR_COLOURS.map((c, i) => (
              <span
                key={c}
                className={`h-8 w-8 rounded-md border-2 border-ink ${c}`}
                style={{ transform: `rotate(${[-6, 4, -3, 6][i]}deg)` }}
              />
            ))}
          </div>
          <h2 className={`${DISPLAY} mt-6 text-2xl font-bold text-ink`}>No child profiles yet</h2>
          <p className="mt-2 max-w-md text-sm leading-6 text-muted">
            Add your child's name and date of birth to start. SPARK is made for children aged 12 to 36
            months.
          </p>
          <Button className="mt-6" onClick={() => navigate("/children/add")}>
            <Plus size={17} /> Add your first child
          </Button>
        </Card>
      )}

      {/* How it works */}
      <div className="mt-14">
        <h2 className={`${DISPLAY} text-xl font-bold text-ink`}>How a screening works</h2>
        <ol className="mt-5 grid gap-4 md:grid-cols-3">
          {STEPS.map((s) => (
            <li key={s.n} className="flex gap-4 rounded-xl border-2 border-line bg-surface p-5">
              <span
                className={`${DISPLAY} flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand text-lg font-bold text-white`}
              >
                {s.n}
              </span>
              <div>
                <h3 className="font-semibold text-ink">{s.title}</h3>
                <p className="mt-1 text-sm leading-6 text-muted">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export default Dashboard;
