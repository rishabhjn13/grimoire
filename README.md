# Grimoire

**Grimoire** is a multi-modal, document-based AI chat application that lets you upload **PDF, DOCX, Markdown, and TXT** files, ask questions via **text or voice**, and get grounded, streaming answers with page citations and expandable sources—plus automatic spoken replies when you ask by voice.

Designed with a sleek, Apple-inspired interface (dark by default with light mode), and built to work reliably across browsers and cloud environments (including **GitHub Codespaces** and Linux) by handling both Speech-to-Text (STT) and Text-to-Speech (TTS) on the backend via Groq.

---

## Screenshots

### Dark Mode (Desktop)

![Grimoire Dark Mode Desktop](public/screenshots/dark-desktop.png) <!-- Replace with your screenshot path or URL -->

### Light Mode (Desktop)

![Grimoire Light Mode Desktop](public/screenshots/light-desktop.png) <!-- Replace with your screenshot path or URL -->

### Document Preview & Citations

![Grimoire Document Preview and Citations](public/screenshots/preview-citations-1.png) <!-- Replace with your screenshot path or URL -->
![Grimoire Document Preview and Citations](public/screenshots/preview-citations-2.png) <!-- Replace with your screenshot path or URL -->



### Mobile View

| Chat & Input Bar | Slide-in Sidebar | Document Bottom Sheet |
| :---: | :---: | :---: |
| ![Mobile Chat](public/screenshots/mobile-chat.png) | ![Mobile Sidebar](public/screenshots/mobile-sidebar.png) | ![Mobile Bottom Sheet](public/screenshots/mobile-sheet.png) |

---

## Key Features

* **Multi-Format Document RAG:** Upload **PDF**, **DOCX**, **Markdown**, and **TXT** files, generate embeddings with **Gemini**, and store/retrieve relevant chunks from **Supabase** so every answer stays anchored to your documents.
* **Streaming Chat with Citations:** Real-time streamed responses from **Groq LLM** rendered with page citation chips and expandable source previews via `x-sources` headers.
* **Cross-Browser Voice Input (STT):** Captures microphone audio via `MediaRecorder` and transcribes it through `/api/transcribe` using Groq's **`whisper-large-v3-turbo`**.
* **Backend Text-to-Speech (TTS):** Synthesizes natural spoken audio via `/api/tts` using Groq's **`canopylabs/orpheus-v1-english`** (`wav` format, `troy` voice), avoiding empty browser `speechSynthesis` voice lists on Linux/Codespaces.
* **Smart Auto-Speak:** Replies are automatically read aloud **only** when the question is asked via voice (`fromVoice: true`). Typed questions stay silent.
* **Clean Speech Formatting & TPM Safety:** Strips markdown syntax and inline citations before synthesis and trims long responses cleanly at sentence boundaries (up to 800 characters) to stay within Groq's free-tier 1,200 TPM limit.
* **Apple-Inspired UI & Accessibility:**
  * Dark mode by default with an iOS-style switch for light mode, powered by CSS variables in `apple-theme.css`.
  * Frosted, blurred sticky header and rounded input bar with pill/circular controls and smooth 300ms transitions.
  * Color-coded `react-icons` (PDF red, DOCX blue, Markdown purple, TXT orange).
  * Collapsible sidebar on desktop (`Ctrl`/`Cmd` + `B`) and slide-in drawer on mobile.
  * Per-document three-dot menu (Preview, Open in new tab, Delete) as a dropdown on desktop and bottom sheet on mobile.
  * Export chat, Clear Chat, keyboard accessibility, visible focus rings, and `aria-labels`.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | Next.js (App Router), React, TypeScript |
| **Styling & State** | Tailwind CSS, Zustand, `react-icons`, `apple-theme.css` |
| **Vector & Document Storage** | Supabase |
| **Embeddings & RAG** | Google Gemini |
| **LLM Inference** | Groq |
| **Speech-to-Text (STT)** | Groq `whisper-large-v3-turbo` |
| **Text-to-Speech (TTS)** | Groq `canopylabs/orpheus-v1-english` |

---

## Project Structure

```text
src/
├── app/
│   ├── api/
│   │   ├── chat/route.ts         # Streaming RAG chat endpoint with x-sources header
│   │   ├── transcribe/route.ts   # Groq Whisper STT endpoint (audio -> text)
│   │   └── tts/route.ts          # Groq Orpheus TTS endpoint (text -> wav audio)
│   ├── apple-theme.css           # Light/dark theme CSS variables & tokens
│   └── page.tsx                  # Main chat UI, streaming handler, mic & stop-speaking controls
├── components/
│   ├── ui.tsx                    # Shared Apple-inspired UI primitives
│   ├── Menu.tsx                  # Dropdown (desktop) / bottom sheet (mobile) menu
│   ├── DocumentPreview.tsx       # In-app document preview modal/drawer
│   └── AssistantMessage.tsx      # Assistant response with citation chips & expandable sources
├── lib/
│   └── voice.ts                  # MediaRecorder capture, speech cleanup, & audio playback helpers
└── utils/
    └── model.config.ts           # Shared Groq client configuration
```

---

## Voice Pipeline Architecture

Instead of relying on the browser's `Web Speech API` (which frequently fails with `network` errors in Brave, Linux Chromium, and Codespaces preview environments, and often has an empty `speechSynthesis.getVoices()` array), all audio processing is routed through the Next.js backend:

1. **Tap Mic** → `startListening()` in `src/lib/voice.ts` records audio using `MediaRecorder` (`audio/webm;codecs=opus` fallback to `audio/webm`).
2. **Stop Recording** → Audio blob is sent as `FormData` to `POST /api/transcribe` → Groq Whisper returns the transcript.
3. **Ask Question** → `onResult(transcript)` triggers `askQuestion(transcript, true)` against `POST /api/chat`.
4. **Stream & Speak** → The answer streams into the UI. Once complete, if `fromVoice` is `true`, `speakText()` cleans citations/markdown and calls `POST /api/tts`.
5. **Playback & Interrupt** → Returned `audio/wav` plays via `HTMLAudioElement`. Clicking **Stop speaking**, clearing chat, or asking a new question immediately aborts pending requests and stops audio via `stopSpeaking()`.

---

## Getting Started

### 1. Prerequisites

* **Node.js** 18+
* A **Groq API Key**
* A **Google Gemini API Key**
* A **Supabase** project URL and key

> **Important (Groq TTS Setup):**\
> Before using `/api/tts` for the first time, open the [Groq Playground for `canopylabs/orpheus-v1-english`](https://console.groq.com/playground?model=canopylabs%2Forpheus-v1-english) with the account tied to your API key and accept the one-time model terms. Otherwise, Groq will return a `400 model_terms_required` error.

### 2. Clone & Install

```bash
git clone git@github.com:rishabhjn13/grimoire.git
cd grimoire
npm install
```

### 3. Environment Variables

Create a `.env.local` file in the project root with your credentials:

```env
# Supabase
NEXT_SUPABASE_URL=your_supabase_project_url
NEXT_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
NEXT_SUPABASE_SECRET_KEY=your_supabase_secret_key

# Groq (LLM, Whisper STT, Orpheus TTS)
GROQ_API_KEY=your_groq_api_key

# Google Gemini (Embeddings & RAG)
GEMINI_API_KEY=your_gemini_api_key
```

*(Adjust variable names if your `src/utils/model.config.ts` or Supabase helper uses different keys.)*

### 4. Run Locally

```bash
npm run dev
```

Open `http://localhost:3000` (or your forwarded `https://*.app.github.dev` URL in **GitHub Codespaces**).\
Make sure to allow **Microphone** permission in your browser's site settings when prompted.

---

## API Routes Overview

### `POST /api/transcribe`

Accepts `multipart/form-data` with an `audio` file field and returns the transcribed text.

* **Model:** `whisper-large-v3-turbo`
* **Response:** `{ "text": "transcribed question" }`

### `POST /api/tts`

Accepts JSON `{ "text": "..." }` and returns synthesized speech audio.

* **Model:** `canopylabs/orpheus-v1-english`
* **Voice:** `troy` *(also supports `autumn`, `diana`, `hannah`, `austin`, `daniel`)*
* **Format:** `audio/wav` (`Cache-Control: no-store`)
* **Safety Limit:** Truncates at the last complete sentence under 800 characters to respect free-tier TPM limits.

### `POST /api/chat`

Accepts `{ question, fileName, history }`, retrieves matching document chunks via Supabase/Gemini embeddings, and streams the LLM response with an `x-sources` header containing referenced source chunks.

---

## Troubleshooting

| Issue | Cause & Fix |
| :--- | :--- |
| **`400 model_terms_required` on `/api/tts`** | Accept the Orpheus model terms once in the [Groq Console](https://console.groq.com/playground?model=canopylabs%2Forpheus-v1-english). |
| **`413 rate_limit_exceeded` on `/api/tts`** | Message exceeded the 1,200 TPM free-tier limit. Lower `maxLen` in `src/app/api/tts/route.ts` (currently `800`). |
| **`400 model_decommissioned` (`playai-tts`)** | `playai-tts` has been retired on Groq—ensure `/api/tts/route.ts` uses `canopylabs/orpheus-v1-english` with `response_format: "wav"`. |
| **Mic blocked in Codespaces** | Open the forwarded HTTPS port in a full browser tab (not the embedded VS Code preview pane) and allow Microphone permissions. |

---

## Future Ideas

* \[ \] Add voice selector dropdown (`troy`, `diana`, `hannah`, `austin`, `daniel`, `autumn`)
* \[ \] Add language toggle / auto-detection in Whisper for English, Hindi, and Hinglish
* \[ \] Chunk long responses sequentially for full-length audio playback without truncation
* \[ \] Add a replay/speaker button on individual assistant messages