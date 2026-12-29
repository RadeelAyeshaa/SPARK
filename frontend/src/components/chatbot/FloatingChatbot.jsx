import { useEffect, useRef, useState } from "react";
import { MessageCircle, X, Send, Loader2 } from "lucide-react";
import { sendMessage } from "../../services/chatbotService";

const SUGGESTIONS = [
  "What are early signs of autism?",
  "How does the video check work?",
  "What does 'Monitor' mean?",
];

// Shows **bold** and __bold__ as real bold text, and removes stray *, ` marks
function formatInline(text) {
  return text.split(/(\*\*.+?\*\*|__.+?__)/g).map((part, index) => {
    const bold = part.match(/^(?:\*\*(.+)\*\*|__(.+)__)$/);
    if (bold) return <strong key={index} className="font-semibold">{bold[1] || bold[2]}</strong>;
    return part
      .replace(/\*\*/g, "")
      .replace(/(^|[^\w*])\*([^*\s](?:[^*]*[^*\s])?)\*(?![\w*])/g, "$1$2")
      .replace(/`/g, "");
  });
}

// The AI sometimes answers with simple markdown: show it as steps, bullets and paragraphs
function BotText({ text }) {
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  return (
    <div className="space-y-1.5">
      {lines.map((line, index) => {
        const item = line.match(/^(\d+[.)]|[\u2022*-])\s+(.+)$/);
        if (item) {
          const marker = /^\d/.test(item[1]) ? item[1].replace(")", ".") : "\u2022";
          return (
            <div key={index} className="flex gap-2">
              <span className="shrink-0 font-semibold text-brand">{marker}</span>
              <span className="min-w-0">{formatInline(item[2])}</span>
            </div>
          );
        }
        const heading = line.match(/^#{1,6}\s+(.+)$/);
        if (heading) {
          return <p key={index} className="font-semibold">{formatInline(heading[1].replace(/\*\*/g, ""))}</p>;
        }
        return <p key={index}>{formatInline(line)}</p>;
      })}
    </div>
  );
}

function FloatingChatbot() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([
    {
      id: 1,
      sender: "bot",
      text: "Hi! I'm SPARK's assistant. Ask me about child development, autism screening, or how to use SPARK.",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading, isOpen]);

  const handleSend = async (text = input) => {
    const trimmedMessage = text.trim();
    if (!trimmedMessage || loading) return;

    setMessages((prev) => [...prev, { id: Date.now(), sender: "user", text: trimmedMessage }]);
    setInput("");
    setLoading(true);

    try {
      // Send the recent conversation so follow-ups like "yes" make sense
      const history = messages
        .filter((message) => !message.isError)
        .slice(-6)
        .map((message) => ({
          role: message.sender === "user" ? "user" : "assistant",
          content: message.text,
        }));

      const result = await sendMessage(trimmedMessage, history);

      setMessages((prev) => [
        ...prev,
        { id: Date.now() + 1, sender: "bot", text: result.response, sources: result.sources },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          sender: "bot",
          isError: true,
          text: "I'm having trouble connecting right now. Please check that the SPARK server is running and try again.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleSend();
    }
  };

  return (
    <>
      {isOpen && (
        <div className="fixed bottom-5 right-5 z-50 flex h-[min(560px,calc(100vh-40px))] w-[min(380px,calc(100vw-40px))] flex-col overflow-hidden rounded-xl border-2 border-ink bg-surface shadow-[6px_6px_0_0_var(--color-brand)]">
          {/* Header */}
          <div className="flex items-center justify-between bg-brand px-4 py-3.5 text-white">
            <div className="flex items-center gap-3">
              <span className="inline-block h-3.5 w-3.5 rotate-12 rounded-[3px] bg-marigold" />
              <div>
                <h3 className="text-sm font-semibold">SPARK assistant</h3>
                <p className="text-[11px] text-white/60">Answers from our autism knowledge base</p>
              </div>
            </div>
            <button
              onClick={() => setIsOpen(false)}
              aria-label="Close assistant"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-white/70 transition hover:bg-white/10 hover:text-white"
            >
              <X size={18} />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-paper px-4 py-4">
            {messages.map((message) => (
              <div key={message.id} className={`flex ${message.sender === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] whitespace-pre-line break-words rounded-xl px-3.5 py-2.5 text-sm leading-6 ${
                    message.sender === "user"
                      ? "rounded-br-sm bg-brand text-white"
                      : "rounded-bl-sm border-2 border-line bg-surface text-ink"
                  }`}
                >
                  {message.sender === "bot" ? <BotText text={message.text} /> : message.text}

                  {message.sources?.length > 0 && (
                    <p className="mt-2 border-t-2 border-line pt-2 text-[11px] leading-4 text-muted">
                      Source:{" "}
                      {message.sources.map((source, index) => (
                        <span key={source.url}>
                          {index > 0 && ", "}
                          <a
                            href={source.url}
                            target="_blank"
                            rel="noreferrer"
                            className="font-semibold text-ink underline underline-offset-2"
                          >
                            {source.name}
                          </a>
                        </span>
                      ))}
                    </p>
                  )}
                </div>
              </div>
            ))}

            {messages.length === 1 && !loading && (
              <div className="flex flex-wrap gap-2 pt-1">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => handleSend(s)}
                    className="rounded-lg border-2 border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink transition hover:border-ink"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}

            {loading && (
              <div className="flex items-center gap-2 text-sm text-muted">
                <Loader2 size={15} className="animate-spin" />
                Thinking...
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Input */}
          <div className="border-t-2 border-line bg-surface p-3">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Type your question..."
                maxLength={1000}
                disabled={loading}
                className="h-10 min-w-0 flex-1 rounded-[10px] border-2 border-line bg-surface px-3 text-sm text-ink outline-none transition placeholder:text-muted/70 focus:border-brand"
              />
              <button
                onClick={() => handleSend()}
                disabled={!input.trim() || loading}
                aria-label="Send"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-brand text-white transition hover:bg-brand-dark disabled:opacity-40"
              >
                <Send size={16} />
              </button>
            </div>
            <p className="mt-2 text-center text-[10px] text-muted">
              General information only. Not medical advice.
            </p>
          </div>
        </div>
      )}

      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          aria-label="Open SPARK assistant"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl bg-brand px-4 py-3.5 text-sm font-semibold text-white shadow-[4px_4px_0_0_var(--color-marigold)] transition hover:-translate-y-0.5 hover:bg-brand-dark"
        >
          <MessageCircle size={19} />
          <span className="hidden sm:inline">Ask SPARK</span>
        </button>
      )}
    </>
  );
}

export default FloatingChatbot;
