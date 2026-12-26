import { supabase } from "../services/supabaseClient";

const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

function parseOptions(options) {
  if (Array.isArray(options)) return options;
  if (typeof options === "string") {
    try {
      const parsed = JSON.parse(options);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

export async function getScreeningQuestions() {
  const { data, error } = await supabase
    .from("screening_questions")
    .select("*")
    .eq("is_active", true)
    .order("question_number", { ascending: true });

  if (error) {
    console.error("Error fetching screening questions:", error);
    throw error;
  }

  return (data || []).map((q) => ({ ...q, options: parseOptions(q.options) }));
}

/**
 * answers: { [feature_key]: score 0-4 }  (score = index of the chosen option)
 */
export async function predictQuestionnaire(answers, childAgeMonths = null) {
  const response = await fetch(`${API_URL}/predict/questionnaire`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ answers, child_age_months: childAgeMonths }),
  });

  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    console.error("Prediction failed:", detail);
    throw new Error("Unable to analyse the questionnaire right now.");
  }

  return await response.json();
}


/** Questions straight from the backend (same file the model uses) – no Supabase needed. */
export async function getModelQuestions() {
  const response = await fetch(`${API_URL}/questionnaire/questions`);
  if (!response.ok) throw new Error("Unable to load questions from the SPARK server.");
  return await response.json();
}

/**
 * attempts: [{ name, answers: { [feature_key]: 0-4 } }, ...]
 * returns:  [{ name, answers, ...prediction }]  (or { name, error } for an invalid attempt)
 */
export async function predictQuestionnaireBatch(attempts) {
  const response = await fetch(`${API_URL}/predict/questionnaire/batch`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ attempts }),
  });
  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    console.error("Batch prediction failed:", detail);
    throw new Error("Unable to run the attempts right now.");
  }
  return (await response.json()).results;
}

// ---------------------------------------------------------------------------
// Screening history (one entry per completed questionnaire, per child).
// Stored in the browser for now; can be moved to a Supabase table later.
// ---------------------------------------------------------------------------
const historyKey = (childId) => `spark_screening_history_${childId}`;

export function getScreeningHistory(childId) {
  try {
    return JSON.parse(localStorage.getItem(historyKey(childId))) || [];
  } catch {
    return [];
  }
}

export function saveScreeningToHistory(childId, answers, result) {
  const entry = {
    id: `${Date.now()}`,
    completed_at: new Date().toISOString(),
    answers,
    result,
  };
  const history = [entry, ...getScreeningHistory(childId)].slice(0, 50);
  try {
    localStorage.setItem(historyKey(childId), JSON.stringify(history));
  } catch {
    /* storage unavailable – ignore */
  }
  return history;
}

export function clearScreeningHistory(childId) {
  try {
    localStorage.removeItem(historyKey(childId));
  } catch {
    /* ignore */
  }
}
