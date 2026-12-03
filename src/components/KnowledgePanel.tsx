import React, { useMemo } from 'react';
import { renderSafeMarkdown } from '../utils/markdown';

interface KnowledgePanelProps {
  title: string;
  subtitle?: string;
  markdown: string;
}

export const KnowledgePanel: React.FC<KnowledgePanelProps> = ({ title, subtitle, markdown }) => {
  const html = useMemo(() => renderSafeMarkdown(markdown), [markdown]);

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
