const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

/**
 * Upload a video for analysis.
 * nameCalls: seconds (from the start of the video) when the parent called the child's name.
 * onProgress(percent) is called while uploading.
 */
export function analyzeVideo(file, nameCalls = [], childAgeMonths = null, onProgress = () => {}) {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    const name = file.name || "recording.webm";
    form.append("video", file, name);
    form.append("name_calls", JSON.stringify(nameCalls));
    if (childAgeMonths !== null && childAgeMonths !== undefined) {
      form.append("child_age_months", String(childAgeMonths));
    }

    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_URL}/predict/video`);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((100 * e.loaded) / e.total));
    };
    xhr.onload = () => {
      let body = {};
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        /* not JSON */
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body);
      else reject(new Error(typeof body.detail === "string" ? body.detail : "The video could not be analysed."));
    };
    xhr.onerror = () =>
      reject(new Error("Couldn't reach the SPARK server. Please make sure it is running."));
    xhr.send(form);
  });
}

const historyKey = (childId) => `spark_video_history_${childId}`;

export function getVideoHistory(childId) {
  try {
    return JSON.parse(localStorage.getItem(historyKey(childId))) || [];
  } catch {
    return [];
  }
}

export function saveVideoResult(childId, result) {
  const entry = { id: `${Date.now()}`, completed_at: new Date().toISOString(), result };
  const history = [entry, ...getVideoHistory(childId)].slice(0, 20);
  try {
    localStorage.setItem(historyKey(childId), JSON.stringify(history));
  } catch {
    /* ignore */
  }
  return history;
}
