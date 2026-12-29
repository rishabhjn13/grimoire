export function cleanTextForSpeech(rawText: string): string {
    return rawText
        .replace(/\[Pages?\s+\d+(?:\s*,\s*(?:Page\s+)?\d+)*\]/gi, "")
        .replace(/[#*_`~>-]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

let activeAudio: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;
let ttsAbortController: AbortController | null = null;

export function stopSpeaking(): void {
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

    const controller = new AbortController();
    ttsAbortController = controller;

    try {
        const res = await fetch("/api/tts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: cleanText }),
            signal: controller.signal,
        });


        if (!res.ok) {
            const errData = (await res.json().catch(() => ({}))) as { error?: string };
            throw new Error(errData.error || `TTS failed (${res.status})`);
        }

        const blob = await res.blob();
        if (controller.signal.aborted) return;

        const url = URL.createObjectURL(blob);
        activeAudioUrl = url;

        const audio = new Audio(url);
        activeAudio = audio;

        audio.onplay = () => options?.onStart?.();
        audio.onended = () => {
            stopSpeaking();
            options?.onEnd?.();
        };
        audio.onerror = () => {
            stopSpeaking();
            options?.onEnd?.();
        };

        await audio.play();
    } catch (err) {
        if (controller.signal.aborted) return;
        console.warn("TTS playback error:", err);
        options?.onEnd?.();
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
