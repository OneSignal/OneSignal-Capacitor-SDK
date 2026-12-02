import type { FC } from 'react';
import { useState } from 'react';

import ActionButton from '../ActionButton';
import ButtonGrid from '../ButtonGrid';
import SectionCard from '../SectionCard';

const ORDER_STATUSES = [
  { status: 'preparing', message: 'Your order is being prepared', estimatedTime: '15 min' },
  { status: 'on_the_way', message: 'Driver is heading your way', estimatedTime: '10 min' },
  { status: 'delivered', message: 'Order delivered!', estimatedTime: '' },
];

function titleCase(status: string): string {
  return status
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

interface LiveActivitySectionProps {
  onStart: (
    activityId: string,
    attributes: Record<string, unknown>,
    content: Record<string, unknown>,
  ) => void;
  onUpdate: (activityId: string, eventUpdates: Record<string, unknown>) => void | Promise<void>;
  onEnd: (activityId: string) => void | Promise<void>;
  hasApiKey: boolean;
  onInfoTap?: () => void;
}

const LiveActivitySection: FC<LiveActivitySectionProps> = ({
  onStart,
  onUpdate,
  onEnd,
  hasApiKey,
  onInfoTap,
}) => {
  const [activityId, setActivityId] = useState('order-1');
  const [orderNumber, setOrderNumber] = useState('ORD-1234');
  const [statusIndex, setStatusIndex] = useState(0);
  const [updating, setUpdating] = useState(false);

  const handleStart = () => {
    setStatusIndex(0);
    const first = ORDER_STATUSES[0];
    onStart(
      activityId,
      { orderNumber },
      {
        status: first.status,
        message: first.message,
        estimatedTime: first.estimatedTime,
      },
    );
  };

  const handleUpdate = async () => {
    const nextIndex = (statusIndex + 1) % ORDER_STATUSES.length;
    const next = ORDER_STATUSES[nextIndex];
    setUpdating(true);
    try {
      await onUpdate(activityId, {
        data: {
          status: next.status,
          message: next.message,
          estimatedTime: next.estimatedTime,
        },
      });
      setStatusIndex(nextIndex);
    } finally {
      setUpdating(false);
    }
  };

  const nextStatus = ORDER_STATUSES[(statusIndex + 1) % ORDER_STATUSES.length];

  return (
    <SectionCard title="Live Activities" onInfoTap={onInfoTap} sectionKey="live_activities">
      <div className="card">
        <div className="inline-input-row">
          <label className="inline-input-label" htmlFor="la-activity-id">
            Activity ID
          </label>
          <input
            value={activityId}
            onChange={(e) => setActivityId(e.target.value)}
            placeholder="Activity ID"
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            id="la-activity-id"
            className="inline-input-field"
            data-testid="live_activity_id_input"
          />
        </div>
        <div className="inline-input-row">
          <label className="inline-input-label" htmlFor="la-order-number">
            Order #
          </label>
          <input
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value)}
            placeholder="Order #"
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            id="la-order-number"
            className="inline-input-field"
            data-testid="live_activity_order_number"
          />
        </div>
      </div>
      <ButtonGrid>
        <ActionButton
          type="button"
          disabled={!activityId.trim()}
          onClick={handleStart}
          data-testid="start_live_activity_button"
        >
          Start Activity
        </ActionButton>
        <ActionButton
          type="button"
          disabled={!activityId.trim() || updating || !hasApiKey}
          onClick={handleUpdate}
          data-testid="update_live_activity_button"
        >
          {`Update → ${titleCase(nextStatus.status)}`}
        </ActionButton>
        <ActionButton
          variant="secondary"
          type="button"
          disabled={!activityId.trim() || !hasApiKey}
          onClick={() => onEnd(activityId)}
          data-testid="end_live_activity_button"
        >
          End Activity
        </ActionButton>
      </ButtonGrid>
      {!hasApiKey && (
        <p className="hint-text">Set VITE_ONESIGNAL_API_KEY in .env to enable update &amp; end</p>
      )}
    </SectionCard>
  );
};

export default LiveActivitySection;
