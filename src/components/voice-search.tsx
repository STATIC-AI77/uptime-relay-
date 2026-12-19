"use client";

import { useState } from "react";

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getRecognition(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const candidate = (
    window as unknown as {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    }
  );
  return candidate.SpeechRecognition ?? candidate.webkitSpeechRecognition ?? null;
}

export function VoiceSearch({
  query,
  onQuery,
  languages,
}: {
  query: string;
  onQuery: (value: string) => void;
  languages: Array<{ code: string; label: string }>;
}) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState("");

  function listen() {
    const Recognition = getRecognition();
    if (!Recognition) {
      setError("Voice input is unavailable in this browser.");
      return;
    }
    const language = languages.find((item) => query.startsWith(item.code)) ?? languages[0];
    const recognition = new Recognition();
    recognition.lang = language?.code ?? "en-IN";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript ?? "";
      onQuery(transcript.replace(language?.code ?? "", "").trim() || transcript);
      setError("");
    };
    recognition.onerror = () => {
      setError("Voice input failed. Try again or type the part name.");
      setListening(false);
    };
    recognition.onend = () => setListening(false);
    setListening(true);
    recognition.start();
  }

  return (
    <div>
      <div className="control flex items-stretch overflow-hidden">
        <span className="flex items-center px-3 text-lg text-forest-soft">⌕</span>
        <input
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          placeholder="Search part number or name — bearing, VFD, PLC..."
          className="min-w-0 flex-1 rounded-none border-0 bg-transparent py-3 text-sm text-ink outline-none placeholder:text-muted focus:shadow-none focus-visible:outline-none"
        />
        <button
          type="button"
          onClick={listen}
          aria-label="Start voice search"
          className={`flex min-w-[48px] shrink-0 items-center justify-center border-l border-edge px-4 text-lg transition ${
            listening
              ? "animate-pulse bg-accent text-paper-bright"
              : "text-forest-main hover:bg-forest-pale hover:text-purple-rich"
          }`}
        >
          ◉
        </button>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="label">Speech</span>
        {languages.map((language) => (
          <button
            key={language.code}
            type="button"
            onClick={() => onQuery(`${language.code} ${query.replace(/^(en-IN|hi-IN|mr-IN)\s*/, "")}`)}
            className={`chip transition hover:brightness-95 ${
              query.startsWith(language.code) ? "chip-active" : ""
            }`}
          >
            {language.label}
          </button>
        ))}
        {error ? <span className="chip border-danger bg-danger-soft text-danger">{error}</span> : null}
      </div>
    </div>
  );
}
