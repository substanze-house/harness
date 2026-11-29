import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark } from "react-syntax-highlighter/dist/esm/styles/prism";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";

interface Props {
  content: string;
  isStreaming?: boolean;
}

/**
 * Markdown real (CommonMark + GFM) con resaltado de sintaxis y un caret de
 * streaming. Sustituye al renderizador mínimo anterior.
 */
export function ChatMessageBubble({ content, isStreaming }: Props) {
  return (
    <div className="text-sm leading-relaxed">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          code({ className, children, ...props }) {
            const match = /language-(\w+)/.exec(className || "");
            if (!match) {
              return (
                <code
                  className="px-1.5 py-0.5 rounded bg-black/30 text-[12px] font-mono border border-white/10"
                  {...props}
                >
                  {children}
                </code>
              );
            }
            return <CodeBlock lang={match[1]} code={String(children).replace(/\n$/, "")} />;
          },
          a({ href, children }) {
            return (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-brand-400 underline underline-offset-2 hover:text-brand-300"
              >
                {children}
              </a>
            );
          },
          table({ children }) {
            return (
              <div className="overflow-x-auto my-2">
                <table className="min-w-full border-collapse text-xs">{children}</table>
              </div>
            );
          },
          th({ children }) {
            return (
              <th className="border border-white/10 px-2 py-1 text-left font-semibold bg-white/5">
                {children}
              </th>
            );
          },
          td({ children }) {
            return <td className="border border-white/10 px-2 py-1">{children}</td>;
          },
        }}
      >
        {content}
      </ReactMarkdown>
      {isStreaming && <span className="ui-caret" aria-hidden="true" />}
    </div>
  );
}

function CodeBlock({ code, lang }: { code: string; lang: string }) {
  const [copied, setCopied] = useState(false);
  const onCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className="rounded-lg overflow-hidden border border-white/10 bg-zinc-950 my-2">
      <div className="flex items-center justify-between px-3 py-1.5 bg-zinc-900/60 border-b border-white/5">
        <span className="text-[10px] font-mono text-zinc-400 uppercase tracking-wider">{lang || "code"}</span>
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6 text-zinc-400 hover:text-zinc-100"
          onClick={onCopy}
          aria-label="Copiar código"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
        </Button>
      </div>
      <SyntaxHighlighter
        language={lang}
        style={oneDark}
        customStyle={{ margin: 0, background: "transparent", fontSize: 12, lineHeight: 1.6 }}
      >
        {code}
      </SyntaxHighlighter>
    </div>
  );
}
