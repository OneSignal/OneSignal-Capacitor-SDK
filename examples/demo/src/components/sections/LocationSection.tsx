import type { FC } from 'react';

import ActionButton from '../ActionButton';
import ButtonGrid from '../ButtonGrid';
import SectionCard from '../SectionCard';
import { useSnackbar } from '../ToastProvider';
import ToggleRow from '../ToggleRow';

interface LocationSectionProps {
  locationShared: boolean;
  onInfoTap: () => void;
  onToggleLocationShared: (checked: boolean) => void;
  onPromptLocation: () => void;
  onCheckLocationShared: () => Promise<boolean>;
}

const LocationSection: FC<LocationSectionProps> = ({
  locationShared,
  onInfoTap,
  onToggleLocationShared,
  onPromptLocation,
  onCheckLocationShared,
}) => {
  const showSnackbar = useSnackbar();

  const handleCheckLocation = async (): Promise<void> => {
    const shared = await onCheckLocationShared();
    showSnackbar(`Location shared: ${shared}`);
  };

  return (
    <SectionCard title="Location" onInfoTap={onInfoTap} sectionKey="location">
      <ToggleRow
        label="Location Shared"
        description="Share device location with OneSignal"
        checked={locationShared}
        onToggle={onToggleLocationShared}
        testId="location_shared_toggle"
      />
      <ButtonGrid>
        <ActionButton type="button" onClick={onPromptLocation} data-testid="prompt_location_button">
          Prompt Location
        </ActionButton>
        <ActionButton
          variant="secondary"
          type="button"
          onClick={() => void handleCheckLocation()}
          data-testid="check_location_button"
        >
          Check Location
        </ActionButton>
      </ButtonGrid>
    </SectionCard>
  );
};

export default LocationSection;
