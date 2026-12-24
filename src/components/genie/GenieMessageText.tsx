"use client";

import type { ReactNode } from "react";
import { cn } from "@/components/ui";

export interface GenieMessageTextProps {
  text: string;
  isUser?: boolean;
}

const INLINE_TOKEN_RE =
  /(\*\*[^*\n]+\*\*|__[^_\n]+__|`[^`\n]+`|\*[^*\n]+\*|₹\s?\d[\d,]*(?:\.\d{1,2})?)/g;

function renderInline(line: string, isUser: boolean, keyPrefix: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let tokenIndex = 0;

  for (const match of line.matchAll(INLINE_TOKEN_RE)) {
    const start = match.index ?? 0;
    if (start > lastIndex) {
      parts.push(line.slice(lastIndex, start));
    }

    const token = match[0];
    const key = `${keyPrefix}-t-${tokenIndex++}`;

    if (
      (token.startsWith("**") && token.endsWith("**")) ||
      (token.startsWith("__") && token.endsWith("__"))
    ) {
      const inner = token.slice(2, -2);
      parts.push(
        <strong
          key={key}
          className={cn(
            "font-semibold",
            isUser ? "text-white" : "text-charcoal"
          )}
        >
          {renderInline(inner, isUser, key)}
        </strong>
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      const inner = token.slice(1, -1);
      parts.push(
        <span
          key={key}
          className={cn(
            "rounded-[6px] px-1.5 py-0.5 font-mono text-[12px]",
            isUser
              ? "bg-white/15 text-white"
              : "bg-subtle text-forest"
          )}
        >
          {inner}
        </span>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      const inner = token.slice(1, -1);
      parts.push(
        <em key={key} className="italic">
          {renderInline(inner, isUser, key)}
        </em>
      );
    } else if (token.startsWith("₹")) {
      parts.push(
        <span
          key={key}
          className={cn(
            "font-semibold tabular-nums whitespace-nowrap",
            isUser ? "text-lime" : "text-forest"
          )}
        >
          {token.replace(/\s+/g, "")}
        </span>
      );
    } else {
      parts.push(token);
    }

    lastIndex = start + token.length;
  }

  if (lastIndex < line.length) {
    parts.push(line.slice(lastIndex));
  }

  return parts;
}

export function GenieMessageText({
  text,
  isUser = false,
}: GenieMessageTextProps) {
  const normalized = text.replace(/\r\n/g, "\n").trim();
  if (!normalized) return null;

  const blocks = normalized.split(/\n{2,}/);

  return (
    <div className="space-y-2 text-sm leading-6 break-words">
      {blocks.map((block, blockIdx) => {
        const lines = block.split("\n").map((l) => l.trimEnd());
        const keyBase = `b-${blockIdx}`;

        // Unordered list block
        if (lines.every((l) => /^\s*[-*•]\s+/.test(l))) {
          return (
            <ul key={keyBase} className="list-disc space-y-1 pl-4">
              {lines.map((line, lineIdx) => (
                <li key={`${keyBase}-li-${lineIdx}`}>
                  {renderInline(
                    line.replace(/^\s*[-*•]\s+/, ""),
                    isUser,
                    `${keyBase}-li-${lineIdx}`
                  )}
                </li>
              ))}
            </ul>
          );
        }

        // Ordered list block
        if (lines.every((l) => /^\s*\d+[.)]\s+/.test(l))) {
          return (
            <ol key={keyBase} className="list-decimal space-y-1 pl-4">
              {lines.map((line, lineIdx) => (
                <li key={`${keyBase}-ol-${lineIdx}`}>
                  {renderInline(
                    line.replace(/^\s*\d+[.)]\s+/, ""),
                    isUser,
                    `${keyBase}-ol-${lineIdx}`
                  )}
                </li>
              ))}
            </ol>
          );
        }

        // Mixed heading + body lines
        return (
          <div key={keyBase} className="space-y-1">
            {lines.map((line, lineIdx) => {
              const trimmed = line.trim();
              if (!trimmed) return null;

              const headingMatch = trimmed.match(/^#{1,4}\s+(.*)$/);
              if (headingMatch) {
                return (
                  <p
                    key={`${keyBase}-h-${lineIdx}`}
                    className={cn(
                      "font-heading text-sm font-bold leading-5",
                      isUser ? "text-white" : "text-charcoal"
                    )}
                  >
                    {renderInline(
                      headingMatch[1],
                      isUser,
                      `${keyBase}-h-${lineIdx}`
                    )}
                  </p>
                );
              }

              const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
              if (bulletMatch) {
                return (
                  <p
                    key={`${keyBase}-bl-${lineIdx}`}
                    className="flex items-start gap-2"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full",
                        isUser ? "bg-lime" : "bg-forest"
                      )}
                    />
                    <span className="min-w-0">
                      {renderInline(
                        bulletMatch[1],
                        isUser,
                        `${keyBase}-bl-${lineIdx}`
                      )}
                    </span>
                  </p>
                );
              }

              return (
                <p key={`${keyBase}-p-${lineIdx}`}>
                  {renderInline(trimmed, isUser, `${keyBase}-p-${lineIdx}`)}
                </p>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
