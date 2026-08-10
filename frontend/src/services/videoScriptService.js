// TEMPORARY: Placeholder parent script.
//
// These will later be replaced with the professionally reviewed
// script content — most likely served from a Supabase table
// (e.g. "video_script_prompts"), the same way questionService.js
// serves screening_questions. getParentScript() is already async
// and returns the same {id, order, prompt} shape a real query
// would, so VideoScript.jsx will not need to change when this is
// wired up — only this function's implementation will.

const SAMPLE_SCRIPT = [
  {
    id: 1,
    order: 1,
    prompt: "Sample Question 1",
  },
  {
    id: 2,
    order: 2,
    prompt: "Sample Question 2",
  },
  {
    id: 3,
    order: 3,
    prompt: "Sample Question 3",
  },
];

export async function getParentScript() {
  // Simulates an async data fetch so the caller behaves the same
  // way it will once this reads from Supabase.
  return Promise.resolve(SAMPLE_SCRIPT);
}
