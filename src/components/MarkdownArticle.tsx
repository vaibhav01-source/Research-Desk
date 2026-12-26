import type { ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { headingId } from '../utils/format';

function extractText(children: ReactNode): string {
  if (typeof children === 'string') return children;
  if (typeof children === 'number') return String(children);
  if (Array.isArray(children)) return children.map(extractText).join('');
  if (children && typeof children === 'object' && 'props' in children) {
    const props = (children as { props?: { children?: ReactNode } }).props;
    return extractText(props?.children);
  }
  return '';
}

interface MarkdownArticleProps {
  content: string;
  fontSize?: 'sm' | 'md' | 'lg';
}

export function MarkdownArticle({
  content,
  fontSize = 'md',
}: MarkdownArticleProps) {
  const sizeClass =
    fontSize === 'sm'
      ? 'text-[15.5px]'
      : fontSize === 'lg'
        ? 'text-[18.5px]'
        : 'text-[17px]';

  return (
    <article className={`editorial-prose ${sizeClass}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children, ...props }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              {...props}
            >
              {children}
            </a>
          ),
          h2: ({ children, ...props }) => {
            const id = headingId(extractText(children));
            return (
              <h2 id={id} {...props}>
                {children}
              </h2>
            );
          },
          h3: ({ children, ...props }) => {
            const id = headingId(extractText(children));
            return (
              <h3 id={id} {...props}>
                {children}
              </h3>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </article>
  );
}
