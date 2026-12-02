import type { FC } from 'react';

import SectionCard from '../SectionCard';
import ToggleRow from '../ToggleRow';

interface InAppSectionProps {
  inAppMessagesPaused: boolean;
  onInfoTap: () => void;
  onTogglePaused: (checked: boolean) => void;
}

const InAppSection: FC<InAppSectionProps> = ({
  inAppMessagesPaused,
  onInfoTap,
  onTogglePaused,
}) => (
  <SectionCard title="In-App Messaging" onInfoTap={onInfoTap} sectionKey="iam">
    <ToggleRow
      label="Pause In-App Messages"
      description="Toggle in-app message display"
      checked={inAppMessagesPaused}
      onToggle={onTogglePaused}
      testId="pause_iam_toggle"
    />
  </SectionCard>
);

export default InAppSection;
