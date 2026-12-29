import type { FC, ReactNode } from 'react';

import Icon from './Icon';

interface SectionCardProps {
  title: string;
  sectionKey?: string;
  onInfoTap?: () => void;
  children: ReactNode;
}

const SectionCard: FC<SectionCardProps> = ({ title, sectionKey, onInfoTap, children }) => (
  <section className="section" data-testid={sectionKey ? `${sectionKey}_section` : undefined}>
    <div className="section-head">
      <h2>{title}</h2>
      {onInfoTap ? (
        <button
          className="info-btn"
          type="button"
          onClick={onInfoTap}
          aria-label={`${title} info`}
          data-testid={sectionKey ? `${sectionKey}_info_icon` : undefined}
        >
          <Icon name="info-outline" />
        </button>
      ) : null}
    </div>
    {children}
  </section>
);

export default SectionCard;
