import { create } from "zustand";
import { persist } from "zustand/middleware";
import { UploadedDoc } from "@/interfaces/chat";

interface DocumentsState {
  documents: UploadedDoc[];
  hasLoaded: boolean;
  setDocuments: (docs: UploadedDoc[]) => void;
  addDocument: (doc: UploadedDoc) => void;
  removeDocument: (fileName: string) => void;
}

export const useDocumentsStore = create<DocumentsState>()(
  persist(
    (set) => ({
      documents: [],
      hasLoaded: false,
      setDocuments: (documents) => set({ documents, hasLoaded: true }),
      addDocument: (doc) =>
        set((state) => ({
          documents: [doc, ...state.documents.filter((d) => d.fileName !== doc.fileName)],
        })),
      removeDocument: (fileName) =>
        set((state) => ({
          documents: state.documents.filter((d) => d.fileName !== fileName),
        })),
    }),
    { name: "docchat-documents" }
  )
);
