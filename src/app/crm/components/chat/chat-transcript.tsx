// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
'use client';

import type { MouseEvent, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import ReactMarkdown, { type Components, type ExtraProps } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Bot, CircleAlert, Database, Globe, Image as ImageIcon, MapPin } from 'lucide-react';
import { BRAND } from '@/brand';
import { TOOL_LABELS, type Part } from '@/lib/agent/display';
import { Alert, AlertIcon, AlertTitle } from '@/components/ui/alert';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import type { ChatState } from '@/app/crm/lib/chat-state';

const LINK = 'font-medium text-primary hover:underline underline-offset-4';

/** "/crm/leads/4" is in the app; "//host" and "/\host" are other sites to a browser. */
const inApp = (href: string | undefined): href is string => !!href && /^\/(?![/\\])/.test(href);

/** A plain left click, which the app handles itself; a modified one opens a tab as usual. */
const plainClick = (e: MouseEvent) => !e.defaultPrevented && e.button === 0 && !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey);

type MdNode = NonNullable<ExtraProps['node']>;

/** The image a link wraps, as in [![alt](src)](href). */
const linkedImage = (node: MdNode | undefined) =>
  node?.children.find((c): c is MdNode => c.type === 'element' && c.tagName === 'img');

/** Where an answer has an image: its alt text (else its address) after an image icon. Never the image itself. */
function ImageLabel({ text }: { text: string }) {
  return (
    <>
      <ImageIcon aria-hidden className="me-1 inline size-3.5 align-[-0.125em]" />
      {text}
    </>
  );
}

function Markdown({ text, onNavigate }: { text: string; onNavigate?(): void }) {
  const router = useRouter();
  const components: Components = {
    p: ({ children }) => <p className="leading-relaxed">{children}</p>,
    h1: ({ children }) => <h3 className="text-[15px] font-semibold text-mono">{children}</h3>,
    h2: ({ children }) => <h3 className="text-[15px] font-semibold text-mono">{children}</h3>,
    h3: ({ children }) => <h3 className="text-[15px] font-semibold text-mono">{children}</h3>,
    h4: ({ children }) => <h4 className="font-semibold text-mono">{children}</h4>,
    h5: ({ children }) => <h5 className="font-semibold text-mono">{children}</h5>,
    h6: ({ children }) => <h6 className="font-semibold text-mono">{children}</h6>,
    ul: ({ children }) => <ul className="list-disc space-y-1.5 ps-5 marker:text-muted-foreground">{children}</ul>,
    ol: ({ children }) => <ol className="list-decimal space-y-1.5 ps-5 marker:text-muted-foreground">{children}</ol>,
    li: ({ children }) => <li className="ps-1 [&>ol]:mt-1.5 [&>ul]:mt-1.5">{children}</li>,
    strong: ({ children }) => <strong className="font-semibold text-mono">{children}</strong>,
    blockquote: ({ children }) => (
      <blockquote className="space-y-2 border-s-2 border-border ps-3 text-muted-foreground">{children}</blockquote>
    ),
    hr: () => <hr className="border-border" />,
    pre: ({ children }) => (
      <pre className="overflow-x-auto rounded-md bg-muted p-3 font-mono text-xs [&>code]:bg-transparent [&>code]:p-0">
        {children}
      </pre>
    ),
    code: ({ children }) => <code className="rounded-sm bg-muted px-1 py-0.5 font-mono text-[0.85em]">{children}</code>,
    table: ({ children }) => (
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs">{children}</table>
      </div>
    ),
    th: ({ children }) => <th className="border border-border bg-muted px-2 py-1 text-start font-semibold">{children}</th>,
    td: ({ children }) => <td className="border border-border px-2 py-1 align-top">{children}</td>,
    // An image is only ever a link: loading it by itself would let any address in an answer (a page the
    // assistant read can plant one) receive whatever the answer put in it, without a click.
    img: ({ src, alt }) =>
      typeof src === 'string' && src ? (
        <a href={src} target="_blank" rel="noreferrer" className={LINK}>
          <ImageLabel text={alt || src} />
        </a>
      ) : null,
    a: ({ node, href, children }) => {
      // A linked image is that one link, labelled like the image, rather than a link inside a link.
      const image = linkedImage(node);
      const label = image ? <ImageLabel text={String(image.properties.alt || href || '')} /> : children;
      return inApp(href) ? (
        <a
          href={href}
          className={LINK}
          onClick={(e) => {
            if (!plainClick(e)) return;
            e.preventDefault();
            router.push(href);
            onNavigate?.();
          }}
        >
          {label}
        </a>
      ) : (
        <a href={href} target="_blank" rel="noreferrer" className={LINK}>
          {label}
        </a>
      );
    },
  };

  return (
    <div data-chat-part="text" className="min-w-0 space-y-2.5 break-words">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {text}
      </ReactMarkdown>
    </div>
  );
}

function ToolLine({ part }: { part: Extract<Part, { kind: 'tool' }> }) {
  const Icon = part.name.startsWith('web_') ? Globe : part.name.startsWith('intel_') ? MapPin : Database;
  return (
    <div data-chat-part="tool" className="flex min-w-0 items-center gap-1.5 text-xs">
      <Icon className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="shrink-0">{TOOL_LABELS[part.name] ?? part.name}</span>
      {part.detail ? <span className="truncate font-normal text-muted-foreground">{part.detail}</span> : null}
    </div>
  );
}

/** One assistant reply: its text as Markdown and its tool lines, in order. In-app links call `onNavigate`. */
export function ChatParts({ parts, onNavigate }: { parts: Part[]; onNavigate?(): void }) {
  return (
    <div className="flex min-w-0 flex-col gap-2.5">
      {parts.map((p, i) =>
        p.kind === 'text' ? <Markdown key={i} text={p.text} onNavigate={onNavigate} /> : <ToolLine key={i} part={p} />,
      )}
    </div>
  );
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');

function AgentMessage({ agent, children }: { agent: string; children: ReactNode }) {
  return (
    <div className="flex items-end gap-3 px-5">
      <Avatar className="size-9" title={agent}>
        <AvatarFallback className="bg-primary/10">
          <Bot className="size-4 text-primary" />
        </AvatarFallback>
      </Avatar>
      <div className="flex min-w-0 flex-col gap-1">
        <div className="bg-accent/50 text-secondary-foreground text-sm font-medium p-3 rounded-lg shadow-xs">
          <span className="sr-only">{agent}: </span>
          {children}
        </div>
      </div>
    </div>
  );
}

function UserMessage({ text }: { text: string }) {
  return (
    <div className="flex items-end justify-end gap-3 px-5">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="bg-primary text-primary-foreground text-sm font-medium p-3 rounded-lg shadow-xs whitespace-pre-wrap break-words">
          <span className="sr-only">{BRAND.owner}: </span>
          <span>{text}</span>
        </div>
      </div>
      <Avatar className="size-9" title={BRAND.owner}>
        <AvatarFallback>{initials(BRAND.owner)}</AvatarFallback>
      </Avatar>
    </div>
  );
}

/** The chat sheet's messages: the owner's on the right, the agent's replies on the left, then the reply streaming in. */
export function ChatTranscript({
  state,
  busy,
  agent,
  onNavigate,
}: {
  state: ChatState;
  busy: boolean;
  agent: string;
  onNavigate?(): void;
}) {
  const { items, live, error } = state;
  return (
    <>
      {!items.length && !live ? (
        <div className="flex h-full items-center justify-center px-5 text-base font-semibold text-mono">How can I help?</div>
      ) : null}
      {items.map((item, i) =>
        item.role === 'user' ? (
          <UserMessage key={i} text={item.text} />
        ) : (
          <AgentMessage key={i} agent={agent}>
            <ChatParts parts={item.parts} onNavigate={onNavigate} />
          </AgentMessage>
        ),
      )}
      {live ? (
        <AgentMessage agent={agent}>
          {live.length ? <ChatParts parts={live} onNavigate={onNavigate} /> : null}
          {busy ? (
            <span role="status" className={live.length ? 'mt-2.5 flex' : 'flex py-1'}>
              <span className="size-2 rounded-full bg-current animate-pulse" />
              <span className="sr-only">Working</span>
            </span>
          ) : null}
        </AgentMessage>
      ) : null}
      {error && !live ? (
        <div className="px-5">
          <Alert variant="destructive" appearance="light" size="sm">
            <AlertIcon>
              <CircleAlert />
            </AlertIcon>
            <AlertTitle className="min-w-0 [overflow-wrap:anywhere]">{error}</AlertTitle>
          </Alert>
        </div>
      ) : null}
    </>
  );
}
