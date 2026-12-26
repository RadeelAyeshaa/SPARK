const CHATBOT_API = "http://127.0.0.1:8000";

export async function sendMessage(message, history = []) {
  const response = await fetch(`${CHATBOT_API}/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      message,
      history,
    }),
  });

  if (!response.ok) {
    throw new Error("Unable to connect to SPARK Assistant");
  }

  return await response.json();
}