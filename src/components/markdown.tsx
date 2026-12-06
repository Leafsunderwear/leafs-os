import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/components/ui/primitives";

/**
 * Renders wiki and brief text. Markdown only: raw HTML is never rendered, links open in a new tab.
 */
export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn("md text-[15px] leading-relaxed text-ink-body", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children }) => <a href={href} target="_blank" rel="noreferrer noopener" className="text-brand underline underline-offset-2">{children}</a>,
          input: ({ checked }) => <input type="checkbox" checked={!!checked} readOnly className="mr-2 translate-y-[1px] accent-brand" />,
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
