import OneSignal, { LogLevel } from '@onesignal/capacitor-plugin';
import { useCallback, useEffect, useState } from 'react';

const ONESIGNAL_APP_ID =
  import.meta.env.VITE_ONESIGNAL_APP_ID?.trim() || '1154c350-e715-4b71-a58b-1b84b6745baa';

const isPlaceholder = (value: string): boolean => value.toLowerCase().startsWith('your-');

export default function App() {
  const [permission, setPermission] = useState<boolean | null>(null);
  const [pushSubscriptionId, setPushSubscriptionId] = useState<string | null>(null);
  const [requestingPermission, setRequestingPermission] = useState(false);
  const [sending, setSending] = useState(false);
  const [iamTestResult, setIamTestResult] = useState('Not run');

  const refreshPushState = useCallback(() => {
    void OneSignal.Notifications.hasPermission()
      .then(setPermission)
      .catch(() => setPermission(null));

    void OneSignal.User.pushSubscription
      .getIdAsync()
      .then(setPushSubscriptionId)
      .catch(() => setPushSubscriptionId(null));
  }, []);

  useEffect(() => {
    OneSignal.Debug.setLogLevel(LogLevel.Verbose);
    void OneSignal.initialize(ONESIGNAL_APP_ID);
    refreshPushState();
  }, [refreshPushState]);

  const requestPermission = useCallback(async () => {
    setRequestingPermission(true);
    try {
      const granted = await OneSignal.Notifications.requestPermission(false);
      setPermission(granted);
      refreshPushState();
    } catch (error) {
      window.alert(`Permission Request Failed\n\n${String(error)}`);
    } finally {
      setRequestingPermission(false);
    }
  }, [refreshPushState]);

  const testInAppMessagesBridge = useCallback(async () => {
    setIamTestResult('Running...');
    try {
      await OneSignal.InAppMessages.addTrigger('demo_trigger', 'no_iam');
      await OneSignal.InAppMessages.removeTrigger('demo_trigger');
      await OneSignal.InAppMessages.clearTriggers();
      // Unpause first so only an excluded module reports true; a linked module would report false.
      OneSignal.InAppMessages.setPaused(false);
      const paused = await OneSignal.InAppMessages.getPaused();
      setIamTestResult(`InAppMessages.getPaused() resolved ${String(paused)}`);
    } catch (error) {
      setIamTestResult(`Unexpected JavaScript error: ${String(error)}`);
    }
  }, []);

  const sendTestNotification = useCallback(async () => {
    if (isPlaceholder(ONESIGNAL_APP_ID)) {
      window.alert(
        'Configure OneSignal\n\nSet VITE_ONESIGNAL_APP_ID in .env before sending a test push.',
      );
      return;
    }

    if (!permission) {
      window.alert(
        'Notifications Disabled\n\nRequest notification permission before sending a test push.',
      );
      return;
    }

    if (!pushSubscriptionId) {
      window.alert('No Push Subscription\n\nAllow notifications, then wait for a push ID.');
      return;
    }

    setSending(true);
    try {
      const response = await fetch('https://onesignal.com/api/v1/notifications', {
        method: 'POST',
        headers: {
          Accept: 'application/vnd.onesignal.v1+json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          app_id: ONESIGNAL_APP_ID,
          include_subscription_ids: [pushSubscriptionId],
          headings: { en: 'OneSignal No-IAM Demo' },
          contents: { en: 'This test push was sent without linking the in-app messages module.' },
          android_group: 'demo-group',
        }),
      });

      if (!response.ok) {
        const message = await response.text();
        window.alert(`Send Failed\n\n${message}`);
        return;
      }

      const data: unknown = await response.json();
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        window.alert('Send Failed\n\nInvalid notification response.');
      }
    } catch (error) {
      window.alert(`Send Failed\n\n${String(error)}`);
    } finally {
      setSending(false);
    }
  }, [permission, pushSubscriptionId]);

  return (
    <main className="app">
      <header className="appbar">
        <div className="appbar-content">
          <h1>OneSignal</h1>
          <p>No-IAM Demo</p>
        </div>
      </header>

      <div className="content">
        <section className="section">
          <h2>App</h2>
          <div className="card">
            <dl>
              <div>
                <dt>App ID</dt>
                <dd className={isPlaceholder(ONESIGNAL_APP_ID) ? 'warning' : undefined}>
                  {ONESIGNAL_APP_ID}
                </dd>
              </div>
            </dl>
          </div>
        </section>

        <section className="section">
          <h2>Push</h2>
          <div className="card">
            <dl>
              <div>
                <dt>Permission</dt>
                <dd>{permission == null ? 'Unknown' : permission ? 'Granted' : 'Not granted'}</dd>
              </div>
              <div>
                <dt>Push ID</dt>
                <dd>{pushSubscriptionId || '-'}</dd>
              </div>
            </dl>
            <button type="button" onClick={requestPermission} disabled={requestingPermission}>
              REQUEST PERMISSION
            </button>
            <div className="button-spacer" />
            <button type="button" onClick={sendTestNotification} disabled={sending}>
              SEND TEST NOTIFICATION
            </button>
          </div>
        </section>

        <section className="section">
          <h2>In-App Messages Module</h2>
          <div className="card">
            <p>
              This demo does not call <code>OneSignal.InAppMessages</code> during normal app flow.
              Native build flags exclude the in-app messages module. The test below calls the
              trigger and pause APIs; check Android Logcat or Xcode logs for native diagnostics.
            </p>
            <dl>
              <div>
                <dt>Test Result</dt>
                <dd>{iamTestResult}</dd>
              </div>
            </dl>
            <div className="test-button-wrap">
              <button type="button" className="secondary" onClick={testInAppMessagesBridge}>
                TEST IN-APP MESSAGES BRIDGE
              </button>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
