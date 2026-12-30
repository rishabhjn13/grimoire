export type VoiceSettings = {
    autoSpeak: boolean;
    voice: string;
    speed: number;
};

export const VOICE_SETTINGS_KEY = "grimoire-voice-settings";

export const DEFAULT_VOICE_SETTINGS: VoiceSettings = {
    autoSpeak: true,
    voice: "troy",
    speed: 1.0,
};

export function getVoiceSettings(): VoiceSettings {
    if (typeof window === "undefined") return DEFAULT_VOICE_SETTINGS;
    try {
        const raw = localStorage.getItem(VOICE_SETTINGS_KEY);
        if (!raw) return DEFAULT_VOICE_SETTINGS;
        return { ...DEFAULT_VOICE_SETTINGS, ...JSON.parse(raw) };
    } catch {
        return DEFAULT_VOICE_SETTINGS;
    }
}

export function saveVoiceSettings(settings: VoiceSettings): void {
    if (typeof window === "undefined") return;
    localStorage.setItem(VOICE_SETTINGS_KEY, JSON.stringify(settings));
}


export function cleanTextForSpeech(rawText: string): string {
    return rawText
        .replace(/\[Pages?\s+\d+(?:\s*,\s*(?:Page\s+)?\d+)*\]/gi, "")
        .replace(/[#*_`~>-]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

function splitIntoSpeechChunks(text: string, maxChars = 350): string[] {
    const cleaned = text.trim();
    if (!cleaned) return [];

    // Split by sentence endings while keeping punctuation
    const sentences = cleaned.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [cleaned];
    const chunks: string[] = [];
    let current = "";

    for (const raw of sentences) {
        const sentence = raw.trim();
        if (!sentence) continue;

        if ((current + " " + sentence).trim().length <= maxChars) {
            current = current ? `${current} ${sentence}` : sentence;
        } else {
            if (current) chunks.push(current);
            // If a single sentence itself is huge, split it by spaces
            if (sentence.length > maxChars) {
                const words = sentence.split(/\s+/);
                let part = "";
                for (const word of words) {
                    if ((part + " " + word).trim().length <= maxChars) {
                        part = part ? `${part} ${word}` : word;
                    } else {
                        if (part) chunks.push(part);
                        part = word;
                    }
                }
                current = part;
            } else {
                current = sentence;
            }
        }
    }

    if (current) chunks.push(current);
    return chunks;
}

let activeAudio: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;
let ttsAbortController: AbortController | null = null;
let activeRunId = 0;

export function stopSpeaking(): void {
    activeRunId++;

    if (ttsAbortController) {
        ttsAbortController.abort();
        ttsAbortController = null;
    }

    if (activeAudio) {
        activeAudio.pause();
        activeAudio.currentTime = 0;
        activeAudio = null;
    }

    if (activeAudioUrl) {
        URL.revokeObjectURL(activeAudioUrl);
        activeAudioUrl = null;
    }

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
    }
}

export async function speakText(
    rawText: string,
    options?: {
        onStart?: () => void;
        onEnd?: () => void;
    }
): Promise<void> {
    if (typeof window === "undefined") return;

    const cleanText = cleanTextForSpeech(rawText);
    if (!cleanText) return;

    stopSpeaking();

    const runId = activeRunId;
    const chunks = splitIntoSpeechChunks(cleanText, 350);
    if (chunks.length === 0) {
        options?.onEnd?.();
        return;
    }

    const controller = new AbortController();
    ttsAbortController = controller;
    let started = false;

    try {
        for (let i = 0; i < chunks.length; i++) {
            if (controller.signal.aborted || runId !== activeRunId) break;

            const { voice, speed } = getVoiceSettings();

            const res = await fetch("/api/tts", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    text: chunks[i],
                    voice,
                }),
                signal: controller.signal,
            });
            if (!res.ok) {
                // Retry once after a short pause if rate-limited (429)
                if (res.status === 429 && !controller.signal.aborted && runId === activeRunId) {
                    await new Promise((r) => setTimeout(r, 2500));
                    i--;
                    continue;
                }
                const errData = (await res.json().catch(() => ({}))) as { error?: string };
                throw new Error(errData.error || `TTS failed (${res.status})`);
            }

            const blob = await res.blob();
            if (controller.signal.aborted || runId !== activeRunId) break;

            const url = URL.createObjectURL(blob);
            activeAudioUrl = url;

            await new Promise<void>((resolve) => {
                const audio = new Audio(url);
                audio.playbackRate = speed;
                activeAudio = audio;

                const cleanup = () => {
                    if (activeAudio === audio) activeAudio = null;
                    if (activeAudioUrl === url) {
                        URL.revokeObjectURL(url);
                        activeAudioUrl = null;
                    }
                    resolve();
                };

                audio.onplay = () => {
                    if (!started) {
                        started = true;
                        options?.onStart?.();
                    }
                };
                audio.onended = cleanup;
                audio.onerror = cleanup;
                audio.play().catch(cleanup);
            });
        }
    } catch (err) {
        if (controller.signal.aborted || runId !== activeRunId) return;
        console.warn("TTS playback error:", err);
    } finally {
        if (runId === activeRunId) {
            if (ttsAbortController === controller) {
                ttsAbortController = null;
            }
            options?.onEnd?.();
        }
    }
}

interface RecognitionCallbacks {
    onStart?: () => void;
    onEnd?: () => void;
    onInterim?: (transcript: string) => void;
    onResult: (transcript: string) => void;
    onError?: (message: string) => void;
    onUnsupported?: () => void;
}

export function startListening({
    onStart,
    onEnd,
    onInterim,
    onResult,
    onError,
    onUnsupported,
}: RecognitionCallbacks): { stop: () => void; abort: () => void } | null {
    if (
        typeof window === "undefined" ||
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === "undefined"
    ) {
        onUnsupported?.();
        return null;
    }

    stopSpeaking();

    let mediaRecorder: MediaRecorder | null = null;
    let stream: MediaStream | null = null;
    let cancelled = false;
    let stopped = false;
    const chunks: Blob[] = [];

    const cleanupTracks = () => {
        stream?.getTracks().forEach((track) => track.stop());
        stream = null;
    };

    navigator.mediaDevices
        .getUserMedia({ audio: true })
        .then((micStream) => {
            if (cancelled) {
                micStream.getTracks().forEach((t) => t.stop());
                return;
            }

            stream = micStream;
            const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
                ? "audio/webm;codecs=opus"
                : MediaRecorder.isTypeSupported("audio/webm")
                    ? "audio/webm"
                    : "";

            mediaRecorder = mimeType
                ? new MediaRecorder(micStream, { mimeType })
                : new MediaRecorder(micStream);

            mediaRecorder.ondataavailable = (e) => {
                if (e.data.size > 0) chunks.push(e.data);
            };

            mediaRecorder.onstop = async () => {
                cleanupTracks();

                if (cancelled || chunks.length === 0) {
                    onEnd?.();
                    return;
                }

                const type = mediaRecorder?.mimeType || "audio/webm";
                const ext = type.includes("mp4") ? "mp4" : "webm";
                const blob = new Blob(chunks, { type });

                if (blob.size < 1000) {
                    onEnd?.();
                    onError?.("I didn't hear anything. Try again.");
                    return;
                }

                onInterim?.("Transcribing...");

                try {
                    const formData = new FormData();
                    formData.append("audio", new File([blob], `recording.${ext}`, { type }));

                    const res = await fetch("/api/transcribe", {
                        method: "POST",
                        body: formData,
                    });
                    const data = (await res.json().catch(() => ({}))) as {
                        text?: string;
                        error?: string;
                    };

                    if (!res.ok || data.error) {
                        throw new Error(data.error || "Transcription failed");
                    }

                    onEnd?.();
                    const transcript = data.text?.trim() ?? "";
                    if (transcript) {
                        onResult(transcript);
                    } else {
                        onError?.("I didn't hear anything. Try again.");
                    }
                } catch (err) {
                    onEnd?.();
                    onError?.(
                        err instanceof Error
                            ? err.message
                            : "Couldn't transcribe audio. Try again."
                    );
                }
            };

            mediaRecorder.start();
            onStart?.();

            if (stopped) mediaRecorder.stop();
        })
        .catch((err) => {
            cleanupTracks();
            onEnd?.();
            if (err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError") {
                onError?.("Microphone access is blocked. Allow it in your browser's site settings.");
            } else {
                onError?.("Could not access the microphone. Check if one is connected.");
            }
        });

    return {
        stop: () => {
            stopped = true;
            if (mediaRecorder && mediaRecorder.state !== "inactive") {
                mediaRecorder.stop();
            }
        },
        abort: () => {
            cancelled = true;
            cleanupTracks();
            if (mediaRecorder && mediaRecorder.state !== "inactive") {
                mediaRecorder.stop();
            }
        },
    };
}
