
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import {
  Bot,
  X,
  Send,
  Sparkles,
  Minimize2,
  Maximize2,
  Plus,
  Loader2,
  AlertCircle,
  ShieldCheck,
  Trash2,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
} from "lucide-react";

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
};

type SpeechRecognitionResultLike = {
  isFinal: boolean;
  0: {
    transcript: string;
  };
};

type SpeechRecognitionEventLike = {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
};

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  }
}

const SUGGESTIONS = [
  {
    icon: "📍",
    label: "How do I report an issue?",
    prompt: "How do I report a civic issue on CivicOS?",
  },
  {
    icon: "🔎",
    label: "Track my complaints",
    prompt: "How can I track my complaints?",
  },
  {
    icon: "🏛️",
    label: "Find my MLA",
    prompt: "How can I find my MLA and constituency?",
  },
  {
    icon: "💡",
    label: "How does CivicOS work?",
    prompt: "Explain how CivicOS works and its main features.",
  },
];

export default function CivicAssistant() {
  const { data: session, status } = useSession();

  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [hasStarted, setHasStarted] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(
    null,
  );

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const isAuthenticated = Boolean(session?.user);
  const userName = session?.user?.name?.split(" ")[0] || "there";

  const stopSpeaking = useCallback(() => {
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }

    setSpeakingMessageId(null);
  }, []);

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setIsListening(false);
  }, []);

  useEffect(() => {
    if (isOpen) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
      inputRef.current?.focus();
    }
  }, [messages, isOpen]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      recognitionRef.current?.abort();

      if (typeof window !== "undefined" && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const resetChat = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;

    recognitionRef.current?.abort();
    recognitionRef.current = null;

    window.speechSynthesis?.cancel();

    setMessages([]);
    setInput("");
    setError("");
    setIsLoading(false);
    setHasStarted(false);
    setIsListening(false);
    setSpeakingMessageId(null);
  }, []);

  const sendMessage = useCallback(
    async (text?: string) => {
      const content = (text ?? input).trim();

      if (!content || isLoading) return;

      if (content.length > 2000) {
        setError("Please keep your message under 2,000 characters.");
        return;
      }

      stopSpeaking();
      setError("");
      setHasStarted(true);
      setInput("");

      const previousMessages = messages.slice(-10);

      const userMessage: Message = {
        id: crypto.randomUUID(),
        role: "user",
        content,
      };

      const assistantId = crypto.randomUUID();

      setMessages((current) => [
        ...current,
        userMessage,
        {
          id: assistantId,
          role: "assistant",
          content: "",
        },
      ]);

      setIsLoading(true);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const response = await fetch("/api/assistant/chat", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            message: content,
            history: previousMessages.map(({ role, content }) => ({
              role,
              content,
            })),
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          const data = await response.json().catch(() => null);

          throw new Error(
            data?.error || "Unable to contact the CivicOS assistant.",
          );
        }

        if (!response.body) {
          throw new Error("Your browser could not read the response.");
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();

        let buffer = "";
        let assistantText = "";
        let streamFinished = false;

        const processLine = (line: string) => {
          if (!line.startsWith("data:")) return;

          const payload = line.slice(5).trim();

          if (!payload || payload === "[DONE]") return;

          try {
            const parsed = JSON.parse(payload);
            const token = parsed.choices?.[0]?.delta?.content;

            if (typeof token === "string" && token) {
              assistantText += token;

              setMessages((current) =>
                current.map((message) =>
                  message.id === assistantId
                    ? { ...message, content: assistantText }
                    : message,
                ),
              );
            }
          } catch {
            // Ignore malformed individual streaming chunks.
          }
        };

        while (!streamFinished) {
          const { value, done } = await reader.read();

          if (done) {
            streamFinished = true;
            break;
          }

          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            processLine(line.trimEnd());
          }
        }

        buffer += decoder.decode();

        if (buffer.trim()) {
          processLine(buffer.trim());
        }

        if (!assistantText.trim()) {
          throw new Error("The assistant returned an empty response.");
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;

        const errorMessage =
          err instanceof Error
            ? err.message
            : "Something went wrong. Please try again.";

        setError(errorMessage);

        setMessages((current) =>
          current.filter(
            (item) => item.id !== assistantId || item.content.length > 0,
          ),
        );
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
          setIsLoading(false);
        }
      }
    },
    [input, isLoading, messages, stopSpeaking],
  );

  // VOICE INPUT
  const startListening = useCallback(() => {
    if (isLoading || isListening) return;

    if (typeof window === "undefined") return;

    const SpeechRecognitionAPI =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognitionAPI) {
      setError(
        "Voice input is not supported in this browser. Please use Chrome or another supported browser.",
      );
      return;
    }

    stopSpeaking();
    setError("");

    try {
      const recognition = new SpeechRecognitionAPI();

      recognition.lang = "en-IN";
      recognition.continuous = false;
      recognition.interimResults = false;

      recognitionRef.current = recognition;
      setIsListening(true);

      recognition.onresult = (event) => {
        let transcript = "";

        for (
          let index = event.resultIndex;
          index < event.results.length;
          index++
        ) {
          const result = event.results[index];

          if (result.isFinal) {
            transcript += result[0].transcript;
          }
        }

        const spokenText = transcript.trim();

        if (spokenText) {
          setInput(spokenText);
          void sendMessage(spokenText);
        }
      };

      recognition.onerror = (event) => {
        if (event.error !== "aborted" && event.error !== "no-speech") {
          setError(
            event.error === "not-allowed"
              ? "Microphone permission was denied. Please allow microphone access."
              : "Voice recognition failed. Please try again.",
          );
        }
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        setIsListening(false);
      };

      recognition.start();
    } catch {
      recognitionRef.current = null;
      setIsListening(false);
      setError("Could not start the microphone. Please try again.");
    }
  }, [isLoading, isListening, sendMessage, stopSpeaking]);

  // VOICE OUTPUT
  const speakMessage = useCallback(
    (message: Message) => {
      if (!message.content.trim()) return;

      if (!("speechSynthesis" in window)) {
        setError("Voice output is not supported in this browser.");
        return;
      }

      if (speakingMessageId === message.id) {
        stopSpeaking();
        return;
      }

      window.speechSynthesis.cancel();

      const utterance = new SpeechSynthesisUtterance(message.content);

      utterance.lang = "en-IN";
      utterance.rate = 0.95;
      utterance.pitch = 1;

      const voices = window.speechSynthesis.getVoices();

      const preferredVoice = voices.find(
        (voice) => voice.lang.toLowerCase() === "en-in",
      );

      if (preferredVoice) {
        utterance.voice = preferredVoice;
      }

      utterance.onstart = () => {
        setSpeakingMessageId(message.id);
      };

      utterance.onend = () => {
        setSpeakingMessageId(null);
      };

      utterance.onerror = () => {
        setSpeakingMessageId(null);
        setError("Could not play the voice response. Please try again.");
      };

      window.speechSynthesis.speak(utterance);
    },
    [speakingMessageId, stopSpeaking],
  );

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void sendMessage();
  };

  const handleKeyDown = (
    event: React.KeyboardEvent<HTMLTextAreaElement>,
  ) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendMessage();
    }
  };

  return (
    <>
      {/* Floating launcher */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Open CivicOS AI Assistant"
          className="fixed bottom-6 right-6 z-[9999] group flex items-center gap-3 rounded-full bg-[#16a34a] px-4 py-3.5 text-white shadow-[0_10px_35px_rgba(22,163,74,0.3)] transition-all duration-300 hover:-translate-y-1 hover:bg-[#15803d] hover:shadow-[0_14px_40px_rgba(22,163,74,0.4)] active:scale-95"
        >
          <span className="relative flex h-9 w-9 items-center justify-center rounded-full bg-white/15">
            <Bot size={23} />
            <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#16a34a] bg-emerald-200" />
          </span>

          <span className="text-left">
            <span className="block text-sm font-bold leading-tight">
              Ask CivicAI
            </span>
            <span className="block text-[10px] text-white/80">
              Your civic assistant
            </span>
          </span>

          <Sparkles size={16} className="ml-1 text-emerald-100" />
        </button>
      )}

      {/* Chat window */}
      {isOpen && (
        <section
          aria-label="CivicOS AI Assistant"
          className={`fixed z-[9999] flex flex-col overflow-hidden border border-[var(--border)] bg-[var(--surface)] shadow-[0_20px_80px_rgba(15,23,42,0.22)] transition-all duration-200
            ${
              isExpanded
                ? "inset-3 rounded-2xl sm:inset-6"
                : "bottom-4 right-3 h-[min(690px,calc(100dvh-32px))] w-[min(410px,calc(100vw-24px))] rounded-2xl sm:bottom-6 sm:right-6"
            }`}
        >
          {/* Header */}
          <header className="relative shrink-0 overflow-hidden bg-gradient-to-br from-[#15803d] via-[#16a34a] to-[#22c55e] px-5 pb-5 pt-5 text-white">
            <div className="pointer-events-none absolute -right-8 -top-12 h-40 w-40 rounded-full border-[25px] border-white/10" />
            <div className="pointer-events-none absolute -bottom-16 right-24 h-32 w-32 rounded-full bg-white/10 blur-xl" />

            <div className="relative flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/20 bg-white/15 shadow-inner">
                  <Bot size={26} />
                </div>

                <div>
                  <h2 className="text-base font-bold tracking-tight text-white">
                    CivicOS Assistant
                  </h2>
                  <div className="mt-1 flex items-center gap-1.5 text-[11px] text-white/85">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-200" />
                    AI civic companion
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={resetChat}
                    aria-label="Start new conversation"
                    title="New conversation"
                    className="rounded-lg p-2 text-white/85 transition hover:bg-white/15 hover:text-white"
                  >
                    <Plus size={18} />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsExpanded((value) => !value)}
                  aria-label={isExpanded ? "Minimize chat" : "Expand chat"}
                  className="hidden rounded-lg p-2 text-white/85 transition hover:bg-white/15 hover:text-white sm:block"
                >
                  {isExpanded ? (
                    <Minimize2 size={17} />
                  ) : (
                    <Maximize2 size={17} />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    stopListening();
                    stopSpeaking();
                    setIsOpen(false);
                  }}
                  aria-label="Close chat"
                  className="rounded-lg p-2 text-white/85 transition hover:bg-white/15 hover:text-white"
                >
                  <X size={19} />
                </button>
              </div>
            </div>

            <div className="relative mt-4 flex items-center justify-between gap-2">
              <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[10px] font-semibold tracking-wide text-white/95">
                {isAuthenticated ? "PERSONALIZED ASSISTANCE" : "GUEST ACCESS"}
              </span>

              {isAuthenticated && (
                <span className="flex items-center gap-1 text-[10px] text-white/85">
                  <ShieldCheck size={13} />
                  Signed in
                </span>
              )}
            </div>
          </header>

          {/* Messages */}
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-5 sm:px-5">
            {!hasStarted && (
              <div className="flex flex-1 flex-col">
                <div className="mb-5">
                  <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--surface-tint)] text-[var(--text-green)]">
                    <Sparkles size={23} />
                  </div>

                  <h3 className="text-xl font-bold tracking-tight text-[var(--text-heading)]">
                    {status === "loading"
                      ? "Welcome to CivicOS"
                      : isAuthenticated
                        ? `Hello, ${userName}!`
                        : "Hello, citizen!"}
                  </h3>

                  <p className="mt-2 text-sm leading-relaxed text-[var(--text-body)]">
                    I'm here to help you navigate civic services, understand
                    local issues and make your community better.
                  </p>
                </div>

                <div className="mb-3 flex items-center gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-[0.13em] text-[var(--text-muted)]">
                    Suggested questions
                  </span>
                  <span className="h-px flex-1 bg-[var(--border)]" />
                </div>

                <div className="space-y-2">
                  {SUGGESTIONS.map((suggestion) => (
                    <button
                      key={suggestion.label}
                      type="button"
                      onClick={() => void sendMessage(suggestion.prompt)}
                      disabled={isLoading}
                      className="group flex w-full items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3 text-left transition hover:border-green-300 hover:bg-[var(--surface-tint)] disabled:opacity-50"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-tint)] text-base">
                        {suggestion.icon}
                      </span>
                      <span className="flex-1 text-xs font-semibold text-[var(--text-primary)]">
                        {suggestion.label}
                      </span>
                      <span className="text-[var(--text-muted)] transition group-hover:translate-x-1 group-hover:text-green-600">
                        →
                      </span>
                    </button>
                  ))}
                </div>

                {!isAuthenticated && (
                  <p className="mt-auto pt-5 text-center text-[11px] leading-relaxed text-[var(--text-muted)]">
                    Sign in to access personalized complaint tracking and
                    account-related assistance.
                  </p>
                )}
              </div>
            )}

            {hasStarted && (
              <div className="space-y-5">
                {messages.map((message) => (
                  <div
                    key={message.id}
                    className={`flex gap-2.5 ${
                      message.role === "user"
                        ? "justify-end"
                        : "justify-start"
                    }`}
                  >
                    {message.role === "assistant" && (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-tint)] text-[var(--text-green)]">
                        <Bot size={18} />
                      </div>
                    )}

                    <div
                      className={`max-w-[84%] rounded-2xl px-3.5 py-3 text-[13px] leading-relaxed ${
                        message.role === "user"
                          ? "rounded-br-md bg-[#16a34a] text-white"
                          : "rounded-bl-md border border-[var(--border)] bg-[var(--surface-hover)] text-[var(--text-primary)]"
                      }`}
                    >
                      {message.content ? (
                        <>
                          <div className="whitespace-pre-wrap break-words">
                            {message.content}
                          </div>

                          {message.role === "assistant" && (
                            <button
                              type="button"
                              onClick={() => speakMessage(message)}
                              disabled={
                                isLoading &&
                                message.id === messages[messages.length - 1]?.id
                              }
                              aria-label={
                                speakingMessageId === message.id
                                  ? "Stop speaking"
                                  : "Read response aloud"
                              }
                              title={
                                speakingMessageId === message.id
                                  ? "Stop speaking"
                                  : "Read aloud"
                              }
                              className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-muted)] transition hover:border-green-400 hover:text-green-600 disabled:opacity-40"
                            >
                              {speakingMessageId === message.id ? (
                                <>
                                  <VolumeX size={14} />
                                  Stop
                                </>
                              ) : (
                                <>
                                  <Volume2 size={14} />
                                  Listen
                                </>
                              )}
                            </button>
                          )}
                        </>
                      ) : (
                        <span className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                          <Loader2 size={14} className="animate-spin" />
                          Thinking...
                        </span>
                      )}
                    </div>
                  </div>
                ))}

                <div ref={bottomRef} />
              </div>
            )}
          </div>

          {/* Error */}
          {error && (
            <div className="mx-4 mb-2 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
              <span className="flex-1">{error}</span>
              <button
                type="button"
                onClick={() => setError("")}
                aria-label="Dismiss error"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {/* Composer */}
          <div className="shrink-0 border-t border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4">
            {hasStarted && (
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[10px] text-[var(--text-muted)]">
                  {isAuthenticated
                    ? "Personalized CivicOS assistance"
                    : "General civic assistance"}
                </span>

                <button
                  type="button"
                  onClick={resetChat}
                  disabled={isLoading}
                  className="flex items-center gap-1 text-[10px] font-medium text-[var(--text-muted)] hover:text-red-500 disabled:opacity-40"
                >
                  <Trash2 size={11} />
                  Clear
                </button>
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              className="flex items-end gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2 transition focus-within:border-green-400 focus-within:ring-2 focus-within:ring-green-500/10"
            >
              <textarea
                ref={inputRef}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  isListening ? "Listening to your voice..." : "Ask anything about CivicOS..."
                }
                rows={1}
                maxLength={2000}
                aria-label="Message CivicOS Assistant"
                disabled={isLoading}
                className="max-h-28 min-h-[38px] flex-1 resize-none bg-transparent px-2 py-2 text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] disabled:opacity-50"
              />

              {/* Microphone */}
              <button
                type="button"
                onClick={isListening ? stopListening : startListening}
                disabled={isLoading}
                aria-label={isListening ? "Stop listening" : "Speak to CivicOS"}
                title={isListening ? "Stop listening" : "Speak to CivicOS"}
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition disabled:cursor-not-allowed disabled:opacity-40 ${
                  isListening
                    ? "animate-pulse bg-red-500 text-white hover:bg-red-600"
                    : "bg-[var(--surface-tint)] text-[var(--text-green)] hover:bg-green-100 dark:hover:bg-green-950"
                }`}
              >
                {isListening ? <MicOff size={18} /> : <Mic size={18} />}
              </button>

              {/* Send */}
              <button
                type="submit"
                disabled={!input.trim() || isLoading}
                aria-label="Send message"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#16a34a] text-white transition hover:bg-[#15803d] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {isLoading ? (
                  <Loader2 size={17} className="animate-spin" />
                ) : (
                  <Send size={17} />
                )}
              </button>
            </form>

            <div className="mt-2 flex items-center justify-center gap-1 text-[10px] text-[var(--text-muted)]">
              <ShieldCheck size={11} />
              AI-generated responses may need verification
            </div>
          </div>
        </section>
      )}
    </>
  );
}
