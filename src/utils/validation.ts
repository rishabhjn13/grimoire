export function stripMarkdown(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/```/g, "")) // remove code fences
    .replace(/`([^`]+)`/g, "$1") // inline code -> plain text
    .replace(/^#{1,6}\s+/gm, "") // headings
    .replace(/\*\*([^*]+)\*\*/g, "$1") // bold
    .replace(/\*([^*]+)\*/g, "$1") // italics
    .replace(/__([^_]+)__/g, "$1") // underscore bold
    .replace(/_([^_]+)_/g, "$1") // underscore italics
    .replace(/^\|[\s-:|]+\|$/gm, "") // markdown table separator lines
    .replace(/\|/g, " ") // leftover table pipes
    .replace(/^\s*[-*•]\s+/gm, "") // markdown bullets
    .replace(/\n{3,}/g, "\n\n") // collapse extra blank lines
    .trim();
}