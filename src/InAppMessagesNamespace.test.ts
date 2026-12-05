import { describe, test, expect, vi, beforeEach } from 'vite-plus/test';

import { createMockPlugin } from '../mocks/capacitor';
import * as helpers from './helpers';
import InAppMessages from './InAppMessagesNamespace';
import type {
  InAppMessageClickEvent,
  InAppMessageDidDismissEvent,
  InAppMessageDidDisplayEvent,
  InAppMessageWillDisplayEvent,
} from './types/InAppMessage';

describe('InAppMessages', () => {
  let mockPlugin: ReturnType<typeof createMockPlugin>;
  let inAppMessages: InAppMessages;

  beforeEach(() => {
    mockPlugin = createMockPlugin();
    inAppMessages = new InAppMessages(mockPlugin);
  });

  test('should instantiate InAppMessages class', () => {
    expect(inAppMessages).toBeInstanceOf(InAppMessages);
  });

  describe('addEventListener', () => {
    const messageData = {
      click: {
        message: { messageId: 'test' },
        result: { closingMessage: true, actionId: 'test' },
      } satisfies InAppMessageClickEvent,
      willDisplay: {
        message: { messageId: 'test' },
      } satisfies InAppMessageWillDisplayEvent,
      didDisplay: {
        message: { messageId: 'test' },
      } satisfies InAppMessageDidDisplayEvent,
      willDismiss: {
        message: { messageId: 'test' },
      } satisfies InAppMessageDidDismissEvent,
      didDismiss: {
        message: { messageId: 'test' },
      } satisfies InAppMessageDidDismissEvent,
    };

    test.each([
      ['click', 'inAppMessageClick', messageData.click],
      ['willDisplay', 'inAppMessageWillDisplay', messageData.willDisplay],
      ['didDisplay', 'inAppMessageDidDisplay', messageData.didDisplay],
      ['willDismiss', 'inAppMessageWillDismiss', messageData.willDismiss],
      ['didDismiss', 'inAppMessageDidDismiss', messageData.didDismiss],
    ] as const)('should call addListener for %s event', (eventType, listenerName, data) => {
      const mockListener = vi.fn();
      inAppMessages.addEventListener(eventType, mockListener);

      expect(mockPlugin.addListener).toHaveBeenCalledWith(listenerName, expect.any(Function));

      const callback = mockPlugin.addListener.mock.calls[0][1];
      callback(data);
      expect(mockListener).toHaveBeenCalledWith(data);
    });

    test('should not add listener for unknown event type', () => {
      const mockListener = vi.fn();
      // @ts-expect-error - testing unknown event type
      inAppMessages.addEventListener('unknown', mockListener);

      expect(mockPlugin.addListener).not.toHaveBeenCalled();
    });

    test.each([
      ['click'],
      ['willDisplay'],
      ['didDisplay'],
      ['willDismiss'],
      ['didDismiss'],
    ] as const)(
      'should register the bridge %s listener only once across multiple subscriptions',
      (eventType) => {
        inAppMessages.addEventListener(eventType, vi.fn());
        inAppMessages.addEventListener(eventType, vi.fn());
        inAppMessages.addEventListener(eventType, vi.fn());

        expect(mockPlugin.addListener).toHaveBeenCalledTimes(1);
      },
    );

    test.each([
      ['click', 'inAppMessageClick', messageData.click],
      ['willDisplay', 'inAppMessageWillDisplay', messageData.willDisplay],
      ['didDisplay', 'inAppMessageDidDisplay', messageData.didDisplay],
      ['willDismiss', 'inAppMessageWillDismiss', messageData.willDismiss],
      ['didDismiss', 'inAppMessageDidDismiss', messageData.didDismiss],
    ] as const)(
      'should fan a single native %s event into all currently-subscribed listeners',
      (eventType, _listenerName, data) => {
        const listener1 = vi.fn();
        const listener2 = vi.fn();
        inAppMessages.addEventListener(eventType, listener1);
        inAppMessages.addEventListener(eventType, listener2);

        const callback = mockPlugin.addListener.mock.calls[0][1];
        callback(data);

        expect(listener1).toHaveBeenCalledTimes(1);
        expect(listener2).toHaveBeenCalledTimes(1);
      },
    );
  });

  describe('dispatch', () => {
    const data = { message: { messageId: 'test' } } as InAppMessageWillDisplayEvent;
    const eventTypes = [
      ['click'],
      ['willDisplay'],
      ['didDisplay'],
      ['willDismiss'],
      ['didDismiss'],
    ] as const;

    test.each(eventTypes)('should call every %s listener when one removes itself', (eventType) => {
      const calls: string[] = [];
      const a = () => {
        calls.push('a');
        inAppMessages.removeEventListener(eventType, a);
      };
      inAppMessages.addEventListener(eventType, a);
      inAppMessages.addEventListener(eventType, () => calls.push('b'));
      inAppMessages.addEventListener(eventType, () => calls.push('c'));

      const callback = mockPlugin.addListener.mock.calls[0][1];
      callback(data);

      expect(calls).toEqual(['a', 'b', 'c']);
    });

    test.each(eventTypes)('should call every %s listener when one throws', (eventType) => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});
      const after = vi.fn();
      inAppMessages.addEventListener(eventType, () => {
        throw new Error('boom');
      });
      inAppMessages.addEventListener(eventType, after);

      const callback = mockPlugin.addListener.mock.calls[0][1];
      callback(data);

      expect(after).toHaveBeenCalledTimes(1);
      expect(error).toHaveBeenCalled();
      error.mockRestore();
    });
  });

  describe('removeEventListener', () => {
    test.each([
      ['click'],
      ['willDisplay'],
      ['didDisplay'],
      ['willDismiss'],
      ['didDismiss'],
    ] as const)('should remove %s event listener', (eventType) => {
      const mockListener = vi.fn();
      inAppMessages.addEventListener(eventType, mockListener);
      inAppMessages.removeEventListener(eventType, mockListener);

      expect(mockPlugin.addListener).toHaveBeenCalledTimes(1);

      const callback = mockPlugin.addListener.mock.calls[0][1];
      callback('some-data');
      expect(mockListener).not.toHaveBeenCalled();
    });

    test('should not remove listener for unknown event type', () => {
      vi.spyOn(helpers, 'removeListener').mockImplementation(() => {});
      const mockListener = vi.fn();

      // @ts-expect-error - testing unknown event type
      inAppMessages.removeEventListener('unknown', mockListener);
      expect(helpers.removeListener).not.toHaveBeenCalled();
    });
  });

  describe('addTrigger', () => {
    test('should call plugin for addTrigger', async () => {
      await inAppMessages.addTrigger('key', 'value');

      expect(mockPlugin.addTriggers).toHaveBeenCalledWith({
        triggers: { key: 'value' },
      });
    });

    test('should not add a trigger with an empty key', async () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      await inAppMessages.addTrigger('', 'value');

      expect(consoleSpy).toHaveBeenCalledWith('[OneSignal] addTriggers: key is required');
      expect(mockPlugin.addTriggers).not.toHaveBeenCalled();

      consoleSpy.mockRestore();
    });

    test.each([null, undefined])('should not add a trigger with a %s value', async (value) => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      await inAppMessages.addTrigger('key', value as unknown as string);

      expect(consoleSpy).toHaveBeenCalledWith('[OneSignal] addTriggers: value is required');
      expect(mockPlugin.addTriggers).not.toHaveBeenCalled();

      consoleSpy.mockRestore();
    });

    test('should allow an empty value', async () => {
      await inAppMessages.addTrigger('key', '');

      expect(mockPlugin.addTriggers).toHaveBeenCalledWith({ triggers: { key: '' } });
    });
  });

  describe('addTriggers', () => {
    test('should call plugin for addTriggers with string values', async () => {
      const triggers = { key1: 'value1', key2: 'value2' };
      await inAppMessages.addTriggers(triggers);

      expect(mockPlugin.addTriggers).toHaveBeenCalledWith({ triggers });
    });

    test('should not add triggers with an empty key', async () => {
      await inAppMessages.addTriggers({ '': 'value' });

      expect(mockPlugin.addTriggers).not.toHaveBeenCalled();
    });
  });

  describe('removeTrigger', () => {
    test('should call plugin for removeTrigger', async () => {
      await inAppMessages.removeTrigger('key');

      expect(mockPlugin.removeTriggers).toHaveBeenCalledWith({
        keys: ['key'],
      });
    });

    test('should not remove a trigger with an empty key', async () => {
      await inAppMessages.removeTrigger('');

      expect(mockPlugin.removeTriggers).not.toHaveBeenCalled();
    });
  });

  describe('removeTriggers', () => {
    test('should call plugin for removeTriggers with valid array', async () => {
      const keys = ['key1', 'key2'];
      await inAppMessages.removeTriggers(keys);

      expect(mockPlugin.removeTriggers).toHaveBeenCalledWith({ keys });
    });

    test('should not remove triggers with an empty key', async () => {
      await inAppMessages.removeTriggers(['']);

      expect(mockPlugin.removeTriggers).not.toHaveBeenCalled();
    });

    test('should handle non-array input gracefully', async () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      await inAppMessages.removeTriggers('not-an-array' as any);

      expect(consoleSpy).toHaveBeenCalledWith(
        '[OneSignal] removeTriggers: keys must be an array of strings',
      );
      expect(mockPlugin.removeTriggers).not.toHaveBeenCalled();

      consoleSpy.mockRestore();
    });
  });

  describe('clearTriggers', () => {
    test('should call plugin for clearTriggers', async () => {
      await inAppMessages.clearTriggers();

      expect(mockPlugin.clearTriggers).toHaveBeenCalled();
    });
  });

  describe('setPaused', () => {
    test.each([[true], [false]])('should call plugin for setPaused with %s', (pauseValue) => {
      inAppMessages.setPaused(pauseValue);

      expect(mockPlugin.setPaused).toHaveBeenCalledWith({
        pause: pauseValue,
      });
    });
  });

  describe('getPaused', () => {
    test('should return a Promise', () => {
      const promise = inAppMessages.getPaused();
      expect(promise).toBeInstanceOf(Promise);
    });

    test('should resolve Promise when plugin succeeds', async () => {
      mockPlugin.isPaused.mockResolvedValue({ paused: true });

      const result = await inAppMessages.getPaused();
      expect(result).toBe(true);
    });

    test('should reject Promise when plugin fails', async () => {
      const mockError = new Error('Test error');
      mockPlugin.isPaused.mockRejectedValue(mockError);

      await expect(inAppMessages.getPaused()).rejects.toThrow('Test error');
    });
  });
});
