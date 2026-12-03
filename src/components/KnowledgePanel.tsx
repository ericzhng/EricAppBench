import React, { useMemo } from 'react';
import { marked } from 'marked';

interface KnowledgePanelProps {
  title: string;
  subtitle?: string;
  markdown: string;
}

export const KnowledgePanel: React.FC<KnowledgePanelProps> = ({ title, subtitle, markdown }) => {
  const html = useMemo(() => {
    return marked.parse(markdown || '', { async: false }) as string;
  }, [markdown]);

  return (
    <div>
      <div className="panel-header">
        <div>
          {subtitle && (
            <div style={{ fontSize: 11, color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: 0.6 }}>
              {subtitle}
            </div>
          )}
          <h2 className="panel-title">{title}</h2>
        </div>
      </div>
      <div className="markdown-body" dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
};
