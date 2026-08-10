import { supabase } from "../services/supabaseClient";

export async function getScreeningQuestions() {
  const { data, error } = await supabase
    .from("screening_questions")
    .select("*")
    .eq("is_active", true)
    .order("question_number", { ascending: true });

  if (error) {
    throw error;
  }

  return data;
}