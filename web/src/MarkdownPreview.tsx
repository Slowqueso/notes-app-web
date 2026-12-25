import Markdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";
import "highlight.js/styles/github.css";

const remarkPlugins = [remarkGfm];
const rehypePlugins = [rehypeHighlight];

/** Renders a Note body as GitHub-flavored markdown. Raw HTML is never rendered (no rehype-raw). */
export function MarkdownPreview({ source }: { source: string }) {
  return (
    <article aria-label="Preview" className="markdown-preview">
      <Markdown remarkPlugins={remarkPlugins} rehypePlugins={rehypePlugins}>
        {source}
      </Markdown>
    </article>
  );
}
