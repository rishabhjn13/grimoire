export interface SourceChunk {
  id: number;
  content: string;
  page_number: number;
  file_name: string;
  similarity: number;
}

export interface ChatMessage {
  id: number;
  role: "user" | "assistant";
  content: string;
  sources?: SourceChunk[];
  isError?: boolean;
}

export interface UploadedDoc {
  fileName: string;
  totalPages: number;
  totalChunks: number;
}

export interface IngestResponse {
  msg?: string;
  totalPages?: number;
  totalChunks?: number;
  error?: string;
}

export interface ChatResponse {
  answer?: string;
  sources?: SourceChunk[];
  error?: string;
}

export type UploadFeedback = { type: "success" | "error"; text: string } | null;
