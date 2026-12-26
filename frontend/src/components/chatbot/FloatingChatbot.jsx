import { useEffect, useRef, useState } from "react";
import { MessageCircle, X, Send, Loader2 } from "lucide-react";
import { sendMessage } from "../../services/chatbotService";

function FloatingChatbot() {
  const [isOpen, setIsOpen] = useState(false);

  const [messages, setMessages] = useState([
    {
      id: 1,
      sender: "bot",
      text: "Hi! I'm SPARK's assistant. I can help you with questions about child development, autism screening, and using SPARK.",
    },
  ]);

  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  // Keep the newest message in view
  const messagesEndRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ block: "end" });
  }, [messages, loading, isOpen]);

  const handleSend = async () => {
    const trimmedMessage = input.trim();

    if (!trimmedMessage || loading) return;

    const userMessage = {
      id: Date.now(),
      sender: "user",
      text: trimmedMessage,
    };

    setMessages((prev) => [...prev, userMessage]);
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

      const botMessage = {
        id: Date.now() + 1,
        sender: "bot",
        text: result.response,
        sources: result.sources,
      };

      setMessages((prev) => [...prev, botMessage]);
    } catch {
      const errorMessage = {
        id: Date.now() + 1,
        sender: "bot",
        isError: true,
        text: "I'm having a little trouble connecting right now. Please try again in a moment.",
      };

      setMessages((prev) => [...prev, errorMessage]);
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
      {/* Floating Chat Window */}
      {isOpen && (
        <div className="fixed bottom-8 right-6 z-50 flex h-[560px] w-[370px] flex-col overflow-hidden rounded-[28px] border border-[#E6EDF5] bg-white shadow-[0_25px_70px_rgba(36,59,103,0.18)]">

          {/* Header */}
          <div className="flex items-center justify-between bg-gradient-to-r from-[#EEF6FF] to-[#F8FBFF] px-5 py-4">

            <div className="flex items-center gap-3">

              {/* SPARK logo */}
              <div className="grid h-11 w-11 grid-cols-2 gap-1 rounded-xl bg-white p-2 shadow-sm">

                <div className="rounded-md bg-[#9C83D8]" />
                <div className="rounded-md bg-[#F6C95B]" />
                <div className="rounded-md bg-[#70B7E8]" />
                <div className="rounded-md bg-[#7FC88A]" />

              </div>

              <div>
                <h3 className="font-[Poppins] text-sm font-bold text-[#243B67]">
                  SPARK Assistant
                </h3>

                <p className="text-[11px] text-[#8190A7]">
                  Here to help you
                </p>
              </div>

            </div>

            <button
              onClick={() => setIsOpen(false)}
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#8190A7] transition hover:bg-white hover:text-[#243B67]"
            >
              <X size={18} />
            </button>

          </div>


          {/* Messages */}
          <div className="flex-1 overflow-y-auto bg-[#FCFDFF] px-4 py-5">

            <div className="space-y-4">

              {messages.map((message) => (

                <div
                  key={message.id}
                  className={`flex ${
                    message.sender === "user"
                      ? "justify-end"
                      : "justify-start"
                  }`}
                >

                  <div
                    className={`max-w-[82%] whitespace-pre-line break-words rounded-[20px] px-4 py-3 text-sm leading-6 ${
                      message.sender === "user"
                        ? "rounded-br-md bg-[#4E8DE3] text-white"
                        : "rounded-bl-md border border-[#E8EEF5] bg-white text-[#4A5D78] shadow-sm"
                    }`}
                  >
                    {message.text}

                    {message.sources?.length > 0 && (
                      <div className="mt-2 border-t border-[#EDF1F6] pt-2 text-[11px] leading-4 text-[#8190A7]">
                        Source:{" "}
                        {message.sources.map((source, index) => (
                          <span key={source.url}>
                            {index > 0 && ", "}
                            <a
                              href={source.url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[#397CCF] underline"
                            >
                              {source.name}
                            </a>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                </div>

              ))}


              {/* Loading */}
              {loading && (

                <div className="flex justify-start">

                  <div className="flex items-center gap-2 rounded-[20px] rounded-bl-md border border-[#E8EEF5] bg-white px-4 py-3 shadow-sm">

                    <Loader2
                      size={16}
                      className="animate-spin text-[#6E9BE5]"
                    />

                    <span className="text-sm text-[#8190A7]">
                      SPARK is thinking...
                    </span>

                  </div>

                </div>

              )}

              <div ref={messagesEndRef} />

            </div>

          </div>


          {/* Input */}
          <div className="border-t border-[#EDF1F6] bg-white p-4">

            <div className="flex items-center gap-2 rounded-[20px] border border-[#DDE7F2] bg-[#FAFCFF] px-3 py-2 transition focus-within:border-[#8BB5E8] focus-within:ring-4 focus-within:ring-[#EAF3FC]">

              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask SPARK something..."
                maxLength={1000}
                disabled={loading}
                className="min-w-0 flex-1 bg-transparent px-2 py-2 text-sm text-[#344C72] outline-none placeholder:text-[#A0ACBC]"
              />

              <button
                onClick={handleSend}
                disabled={!input.trim() || loading}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#4E8DE3] text-white transition hover:bg-[#397CCF] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Send size={16} />
              </button>

            </div>

            <p className="mt-2 text-center text-[10px] text-[#A0ACBC]">
              SPARK provides general information and screening support.
            </p>

          </div>

        </div>
      )}


      {/* Floating Button */}
      {!isOpen && (

        <button
          onClick={() => setIsOpen(true)}
          aria-label="Open SPARK Assistant"
          className="fixed bottom-6 right-6 z-50 flex h-16 w-16 items-center justify-center rounded-full bg-[#4E8DE3] shadow-[0_12px_30px_rgba(78,141,227,0.35)] transition duration-300 hover:-translate-y-1 hover:bg-[#397CCF] hover:shadow-[0_16px_35px_rgba(78,141,227,0.40)]"
        >

          <MessageCircle
            size={27}
            strokeWidth={2}
            className="text-white"
          />

        </button>

      )}

    </>
  );
}

export default FloatingChatbot;