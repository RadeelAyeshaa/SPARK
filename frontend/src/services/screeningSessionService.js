import { supabase } from "./supabaseClient";

const VIDEO_BUCKET = "screening-videos";

// --------------------------------------------
// Read the current screening session for a child.
// Returns null if the child hasn't started either activity yet.
// --------------------------------------------
export async function getScreeningSession(childId) {
  const { data, error } = await supabase
    .from("screening_progress")
    .select("*")
    .eq("child_id", childId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data;
}

// --------------------------------------------
// Save the parent's questionnaire answers.
// answers is a { [questionId]: answer } object.
// --------------------------------------------
export async function saveQuestionnaireAnswers(childId, answers) {
  const { data, error } = await supabase
    .from("screening_progress")
    .upsert(
      {
        child_id: childId,
        questionnaire_answers: answers,
        questionnaire_completed_at: new Date().toISOString(),
      },
      { onConflict: "child_id" }
    )
    .select()
    .single();

  if (error) {
    throw error;
  }

  return data;
}

// --------------------------------------------
// Upload the recorded video to storage and link it to the session.
// --------------------------------------------
export async function uploadScreeningVideo(childId, videoBlob) {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) {
    throw userError;
  }

  if (!user) {
    throw new Error("You must be signed in to submit a video.");
  }

  const filePath = `${user.id}/${childId}/${Date.now()}.webm`;

  const { error: uploadError } = await supabase.storage
    .from(VIDEO_BUCKET)
    .upload(filePath, videoBlob, {
      contentType: "video/webm",
      upsert: false,
    });

  if (uploadError) {
    throw uploadError;
  }

  const { data, error: sessionError } = await supabase
    .from("screening_progress")
    .upsert(
      {
        child_id: childId,
        video_path: filePath,
        video_completed_at: new Date().toISOString(),
      },
      { onConflict: "child_id" }
    )
    .select()
    .single();

  if (sessionError) {
    throw sessionError;
  }

  return data;
}