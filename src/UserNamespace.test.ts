import { describe, test, expect, vi, beforeEach } from 'vite-plus/test';

import { createMockPlugin } from '../mocks/capacitor';
import PushSubscription from './PushSubscriptionNamespace';
import User, { type UserChangedState, type UserJwtInvalidatedEvent } from './UserNamespace';

const USER_CHANGED_STATE: UserChangedState = {
  current: { onesignalId: 'test-onesignal-id', externalId: 'test-external-id' },
};

const LABEL = 'user_id';
const EMAIL = 'test@example.com';
const SMS_NUMBER = '+1234567890';
const ONESIGNAL_ID = 'test-onesignal-id';
const EXTERNAL_ID = 'test-external-id';

describe('User', () => {
  let mockPlugin: ReturnType<typeof createMockPlugin>;
  let user: User;

  beforeEach(() => {
    mockPlugin = createMockPlugin();
    user = new User(mockPlugin);
  });

  test('should instantiate User class', () => {
    expect(user).toBeInstanceOf(User);
  });

  test('should have pushSubscription property', () => {
    expect(user.pushSubscription).toBeInstanceOf(PushSubscription);
  });

  describe('setLanguage', () => {
    test('should call plugin with correct parameters', async () => {
      const language = 'en';
      await user.setLanguage(language);

      expect(mockPlugin.setLanguage).toHaveBeenCalledWith({ language });
    });
  });

  describe('addAlias', () => {
    test('should call plugin with correct parameters', async () => {
      const id = '12345';
      await user.addAlias(LABEL, id);

      expect(mockPlugin.addAliases).toHaveBeenCalledWith({
        aliases: { [LABEL]: id },
      });
    });

    test('should not add an alias with an empty label', async () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      await user.addAlias('', '12345');

      expect(consoleSpy).toHaveBeenCalledWith('[OneSignal] addAliases: key is required');
      expect(mockPlugin.addAliases).not.toHaveBeenCalled();

      consoleSpy.mockRestore();
    });

    test('should not add an alias with an empty id', async () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      await user.addAlias(LABEL, '');

      expect(consoleSpy).toHaveBeenCalledWith('[OneSignal] addAliases: value is required');
      expect(mockPlugin.addAliases).not.toHaveBeenCalled();

      consoleSpy.mockRestore();
    });
  });

  describe('addAliases', () => {
    test('should call plugin with correct parameters', async () => {
      const aliases = { [LABEL]: '12345', custom_id: 'abc-123' };
      await user.addAliases(aliases);

      expect(mockPlugin.addAliases).toHaveBeenCalledWith({ aliases });
    });

    test('should handle empty aliases object', async () => {
      const aliases = {};
      await user.addAliases(aliases);

      expect(mockPlugin.addAliases).toHaveBeenCalledWith({ aliases });
    });
  });

  describe('removeAlias', () => {
    test('should call plugin with correct parameters', async () => {
      await user.removeAlias(LABEL);

      expect(mockPlugin.removeAliases).toHaveBeenCalledWith({
        labels: [LABEL],
      });
    });
  });

  describe('removeAliases', () => {
    test('should call plugin with correct parameters', async () => {
      const labels = [LABEL, 'custom_id', 'external_id'];
      await user.removeAliases(labels);

      expect(mockPlugin.removeAliases).toHaveBeenCalledWith({ labels });
    });

    test('should handle empty array', async () => {
      const labels: string[] = [];
      await user.removeAliases(labels);

      expect(mockPlugin.removeAliases).toHaveBeenCalledWith({ labels });
    });
  });

  describe('addEmail', () => {
    test('should call plugin with correct parameters', async () => {
      await user.addEmail(EMAIL);

      expect(mockPlugin.addEmail).toHaveBeenCalledWith({ email: EMAIL });
    });
  });

  describe('removeEmail', () => {
    test('should call plugin with correct parameters', async () => {
      await user.removeEmail(EMAIL);

      expect(mockPlugin.removeEmail).toHaveBeenCalledWith({ email: EMAIL });
    });
  });

  describe('addSms', () => {
    test('should call plugin with correct parameters', async () => {
      await user.addSms(SMS_NUMBER);

      expect(mockPlugin.addSms).toHaveBeenCalledWith({
        smsNumber: SMS_NUMBER,
      });
    });
  });

  describe('removeSms', () => {
    test('should call plugin with correct parameters', async () => {
      await user.removeSms(SMS_NUMBER);

      expect(mockPlugin.removeSms).toHaveBeenCalledWith({
        smsNumber: SMS_NUMBER,
      });
    });
  });

  describe('addTag', () => {
    test('should call plugin with correct parameters', async () => {
      const key = 'level';
      const value = 'premium';
      await user.addTag(key, value);

      expect(mockPlugin.addTags).toHaveBeenCalledWith({
        tags: { [key]: value },
      });
    });

    test('should not add a tag with an empty key', async () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      await user.addTag('', 'premium');

      expect(consoleSpy).toHaveBeenCalledWith('[OneSignal] addTags: key is required');
      expect(mockPlugin.addTags).not.toHaveBeenCalled();

      consoleSpy.mockRestore();
    });
  });

  describe('addTags', () => {
    test('should call plugin with correct parameters', async () => {
      const tags = { level: 'premium', status: 'active' };
      await user.addTags(tags);

      expect(mockPlugin.addTags).toHaveBeenCalledWith({ tags });
    });

    test('should convert non-string values to JSON strings', async () => {
      const tags = { count: 42, active: true, data: { nested: 'value' } };
      await user.addTags(tags);

      expect(mockPlugin.addTags).toHaveBeenCalledWith({
        tags: { count: '42', active: 'true', data: '{"nested":"value"}' },
      });
    });
  });

  describe('removeTag', () => {
    test('should call plugin with correct parameters', async () => {
      const key = 'level';
      await user.removeTag(key);

      expect(mockPlugin.removeTags).toHaveBeenCalledWith({ keys: [key] });
    });

    test('should not remove a tag with an empty key', async () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      await user.removeTag('');

      expect(consoleSpy).toHaveBeenCalledWith('[OneSignal] removeTags: key is required');
      expect(mockPlugin.removeTags).not.toHaveBeenCalled();

      consoleSpy.mockRestore();
    });
  });

  describe('removeTags', () => {
    test('should call plugin with correct parameters', async () => {
      const keys = ['level', 'status', 'premium'];
      await user.removeTags(keys);

      expect(mockPlugin.removeTags).toHaveBeenCalledWith({ keys });
    });

    test('should handle empty array', async () => {
      const keys: string[] = [];
      await user.removeTags(keys);

      expect(mockPlugin.removeTags).toHaveBeenCalledWith({ keys });
    });
  });

  describe('getTags', () => {
    test('should return a Promise', () => {
      const promise = user.getTags();
      expect(promise).toBeInstanceOf(Promise);
    });

    test('should resolve with tags object', async () => {
      const testTags = { level: 'premium', status: 'active', count: '5' };
      mockPlugin.getTags.mockResolvedValue({ tags: testTags });

      const result = await user.getTags();
      expect(result).toEqual(testTags);
    });

    test('should reject Promise when plugin fails', async () => {
      mockPlugin.getTags.mockRejectedValue(new Error('Failed to get tags'));

      await expect(user.getTags()).rejects.toThrow('Failed to get tags');
    });
  });

  describe('addEventListener', () => {
    test('should add listener and call addListener', () => {
      const mockListener = vi.fn();
      user.addEventListener('change', mockListener);

      expect(mockPlugin.addListener).toHaveBeenCalledWith('userStateChange', expect.any(Function));
    });

    test('should call all listeners when user state changes', () => {
      const mockListener1 = vi.fn();
      const mockListener2 = vi.fn();
      const mockListener3 = vi.fn();

      user.addEventListener('change', mockListener1);
      user.addEventListener('change', mockListener2);
      user.addEventListener('change', mockListener3);

      const callback = mockPlugin.addListener.mock.calls[0][1];
      callback(USER_CHANGED_STATE);

      expect(mockListener1).toHaveBeenCalledWith(USER_CHANGED_STATE);
      expect(mockListener2).toHaveBeenCalledWith(USER_CHANGED_STATE);
      expect(mockListener3).toHaveBeenCalledWith(USER_CHANGED_STATE);
    });

    test('should register the bridge change listener only once across multiple subscriptions', () => {
      user.addEventListener('change', vi.fn());
      user.addEventListener('change', vi.fn());
      user.addEventListener('change', vi.fn());

      expect(mockPlugin.addListener).toHaveBeenCalledTimes(1);
    });
  });

  describe('userJwtInvalidated', () => {
    const JWT_INVALIDATED_EVENT: UserJwtInvalidatedEvent = { externalId: 'test-external-id' };

    test('should subscribe before telling native a listener exists', async () => {
      user.addEventListener('userJwtInvalidated', vi.fn());
      user.addEventListener('userJwtInvalidated', vi.fn());

      expect(mockPlugin.addListener).toHaveBeenCalledTimes(1);
      expect(mockPlugin.addListener).toHaveBeenCalledWith(
        'userJwtInvalidated',
        expect.any(Function),
      );
      await vi.waitFor(() => {
        expect(mockPlugin.addUserJwtInvalidatedListener).toHaveBeenCalledTimes(1);
      });
      expect(mockPlugin.addListener.mock.invocationCallOrder[0]).toBeLessThan(
        mockPlugin.addUserJwtInvalidatedListener.mock.invocationCallOrder[0],
      );
    });

    test('should log and keep the bridge listener when native registration fails', async () => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const error = new Error('not initialized');
      const remove = vi.fn();
      mockPlugin.addListener.mockResolvedValueOnce({ remove });
      mockPlugin.addUserJwtInvalidatedListener.mockRejectedValueOnce(error);
      const listener = vi.fn();

      user.addEventListener('userJwtInvalidated', listener);

      await vi.waitFor(() => {
        expect(errorSpy).toHaveBeenCalledWith(
          '[OneSignal] userJwtInvalidated: native listener registration failed',
          error,
        );
      });
      expect(remove).not.toHaveBeenCalled();
      user.addEventListener('userJwtInvalidated', vi.fn());
      expect(mockPlugin.addListener).toHaveBeenCalledTimes(1);
      mockPlugin.addListener.mock.calls[0][1](JWT_INVALIDATED_EVENT);
      expect(listener).toHaveBeenCalledWith(JWT_INVALIDATED_EVENT);
      errorSpy.mockRestore();
    });

    test('should deliver to every listener', () => {
      const listener1 = vi.fn();
      const listener2 = vi.fn();
      user.addEventListener('userJwtInvalidated', listener1);
      user.addEventListener('userJwtInvalidated', listener2);

      mockPlugin.addListener.mock.calls[0][1](JWT_INVALIDATED_EVENT);

      expect(listener1).toHaveBeenCalledWith(JWT_INVALIDATED_EVENT);
      expect(listener2).toHaveBeenCalledWith(JWT_INVALIDATED_EVENT);
    });

    test('should keep its own bridge channel separate from change', () => {
      const changeListener = vi.fn();
      const jwtListener = vi.fn();
      user.addEventListener('change', changeListener);
      user.addEventListener('userJwtInvalidated', jwtListener);

      expect(mockPlugin.addListener).toHaveBeenCalledTimes(2);
      mockPlugin.addListener.mock.calls[1][1](JWT_INVALIDATED_EVENT);

      expect(jwtListener).toHaveBeenCalledWith(JWT_INVALIDATED_EVENT);
      expect(changeListener).not.toHaveBeenCalled();
    });

    test('should stop delivering to a removed listener', () => {
      const removed = vi.fn();
      const kept = vi.fn();
      user.addEventListener('userJwtInvalidated', removed);
      user.addEventListener('userJwtInvalidated', kept);
      user.removeEventListener('userJwtInvalidated', removed);

      mockPlugin.addListener.mock.calls[0][1](JWT_INVALIDATED_EVENT);

      expect(removed).not.toHaveBeenCalled();
      expect(kept).toHaveBeenCalledWith(JWT_INVALIDATED_EVENT);
    });

    test('should release the bridge on last removal and register again on the next add', async () => {
      const remove = vi.fn();
      mockPlugin.addListener.mockResolvedValueOnce({ remove });
      const first = vi.fn();
      user.addEventListener('userJwtInvalidated', first);
      await vi.waitFor(() => {
        expect(mockPlugin.addUserJwtInvalidatedListener).toHaveBeenCalledTimes(1);
      });

      user.removeEventListener('userJwtInvalidated', first);
      await vi.waitFor(() => {
        expect(remove).toHaveBeenCalledTimes(1);
      });

      const second = vi.fn();
      user.addEventListener('userJwtInvalidated', second);
      expect(mockPlugin.addListener).toHaveBeenCalledTimes(2);
      await vi.waitFor(() => {
        expect(mockPlugin.addUserJwtInvalidatedListener).toHaveBeenCalledTimes(2);
      });
      mockPlugin.addListener.mock.calls[1][1](JWT_INVALIDATED_EVENT);
      expect(second).toHaveBeenCalledWith(JWT_INVALIDATED_EVENT);
      expect(first).not.toHaveBeenCalled();
    });

    test('should not tell native when the last listener is removed before subscribing', async () => {
      const remove = vi.fn();
      mockPlugin.addListener.mockResolvedValueOnce({ remove });
      const listener = vi.fn();
      user.addEventListener('userJwtInvalidated', listener);
      user.removeEventListener('userJwtInvalidated', listener);

      await vi.waitFor(() => {
        expect(remove).toHaveBeenCalledTimes(1);
      });
      expect(mockPlugin.addUserJwtInvalidatedListener).not.toHaveBeenCalled();
    });

    test('should ignore a failed bridge listener when the last listener is removed', async () => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      let reject!: (error: Error) => void;
      mockPlugin.addListener.mockReturnValueOnce(
        new Promise((_, r) => {
          reject = r;
        }),
      );
      const listener = vi.fn();
      user.addEventListener('userJwtInvalidated', listener);
      user.removeEventListener('userJwtInvalidated', listener);

      reject(new Error('bridge failed'));
      await vi.waitFor(() => {
        expect(errorSpy).toHaveBeenCalledWith(
          '[OneSignal] userJwtInvalidated: bridge listener failed',
          expect.any(Error),
        );
      });
      expect(mockPlugin.addUserJwtInvalidatedListener).not.toHaveBeenCalled();
      errorSpy.mockRestore();
    });

    test('should subscribe again after the bridge listener fails', async () => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const error = new Error('bridge failed');
      mockPlugin.addListener.mockRejectedValueOnce(error);

      user.addEventListener('userJwtInvalidated', vi.fn());
      await vi.waitFor(() => {
        expect(errorSpy).toHaveBeenCalledWith(
          '[OneSignal] userJwtInvalidated: bridge listener failed',
          error,
        );
      });
      expect(mockPlugin.addUserJwtInvalidatedListener).not.toHaveBeenCalled();

      user.addEventListener('userJwtInvalidated', vi.fn());
      expect(mockPlugin.addListener).toHaveBeenCalledTimes(2);
      await vi.waitFor(() => {
        expect(mockPlugin.addUserJwtInvalidatedListener).toHaveBeenCalledTimes(1);
      });
      errorSpy.mockRestore();
    });
  });

  describe('dispatch', () => {
    test('should call every change listener when one removes itself', () => {
      const calls: string[] = [];
      const a = () => {
        calls.push('a');
        user.removeEventListener('change', a);
      };
      user.addEventListener('change', a);
      user.addEventListener('change', () => calls.push('b'));
      user.addEventListener('change', () => calls.push('c'));

      const callback = mockPlugin.addListener.mock.calls[0][1];
      callback(USER_CHANGED_STATE);

      expect(calls).toEqual(['a', 'b', 'c']);
    });

    test('should call every change listener when one throws', () => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});
      const after = vi.fn();
      user.addEventListener('change', () => {
        throw new Error('boom');
      });
      user.addEventListener('change', after);

      const callback = mockPlugin.addListener.mock.calls[0][1];
      callback(USER_CHANGED_STATE);

      expect(after).toHaveBeenCalledWith(USER_CHANGED_STATE);
      expect(error).toHaveBeenCalled();
      error.mockRestore();
    });
  });

  describe('removeEventListener', () => {
    test('should remove listener from observer list', () => {
      const mockListener = vi.fn();

      user.addEventListener('change', mockListener);
      user.removeEventListener('change', mockListener);

      const callback = mockPlugin.addListener.mock.calls[0][1];
      callback(USER_CHANGED_STATE);
      expect(mockListener).not.toHaveBeenCalled();
    });

    test('should only remove the specified listener', () => {
      const mockListener1 = vi.fn();
      const mockListener2 = vi.fn();

      user.addEventListener('change', mockListener1);
      user.addEventListener('change', mockListener2);
      user.removeEventListener('change', mockListener1);

      const callback = mockPlugin.addListener.mock.calls[0][1];
      callback(USER_CHANGED_STATE);
      expect(mockListener1).not.toHaveBeenCalled();
      expect(mockListener2).toHaveBeenCalledWith(USER_CHANGED_STATE);
    });
  });

  describe('getOnesignalId', () => {
    test('should return a Promise', () => {
      const promise = user.getOnesignalId();
      expect(promise).toBeInstanceOf(Promise);
    });

    test('should resolve with onesignal id', async () => {
      mockPlugin.getOnesignalId.mockResolvedValue({
        onesignalId: ONESIGNAL_ID,
      });

      const result = await user.getOnesignalId();
      expect(result).toBe(ONESIGNAL_ID);
    });

    test('should reject Promise when plugin fails', async () => {
      mockPlugin.getOnesignalId.mockRejectedValue(new Error('Failed to get onesignal id'));

      await expect(user.getOnesignalId()).rejects.toThrow('Failed to get onesignal id');
    });
  });

  describe('getExternalId', () => {
    test('should return a Promise', () => {
      const promise = user.getExternalId();
      expect(promise).toBeInstanceOf(Promise);
    });

    test('should resolve with external id', async () => {
      mockPlugin.getExternalId.mockResolvedValue({
        externalId: EXTERNAL_ID,
      });

      const result = await user.getExternalId();
      expect(result).toBe(EXTERNAL_ID);
    });

    test('should reject Promise when plugin fails', async () => {
      mockPlugin.getExternalId.mockRejectedValue(new Error('Failed to get external id'));

      await expect(user.getExternalId()).rejects.toThrow('Failed to get external id');
    });
  });

  describe('trackEvent', () => {
    test('should call plugin with only event name', async () => {
      const eventName = 'purchase';
      await user.trackEvent(eventName);

      expect(mockPlugin.trackEvent).toHaveBeenCalledWith({ name: eventName });
    });

    test('should call plugin with event name and properties', async () => {
      const eventName = 'purchase';
      const properties = { amount: 99.99, currency: 'USD' };
      await user.trackEvent(eventName, properties);

      expect(mockPlugin.trackEvent).toHaveBeenCalledWith({
        name: eventName,
        properties,
      });
    });

    test('should not call plugin when properties are not serializable', async () => {
      const eventName = 'purchase';
      const circularObj: Record<string, unknown> = { name: 'test' };
      circularObj.self = circularObj;
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      await user.trackEvent(eventName, circularObj);

      expect(consoleSpy).toHaveBeenCalledWith(
        '[OneSignal] trackEvent: properties must be a JSON-serializable object',
      );
      expect(mockPlugin.trackEvent).not.toHaveBeenCalled();
      consoleSpy.mockRestore();
    });

    test('should not call plugin when properties is an array', async () => {
      const eventName = 'purchase';
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      await user.trackEvent(eventName, ['item1', 'item2'] as unknown as object);

      expect(consoleSpy).toHaveBeenCalledWith(
        '[OneSignal] trackEvent: properties must be a JSON-serializable object',
      );
      expect(mockPlugin.trackEvent).not.toHaveBeenCalled();
      consoleSpy.mockRestore();
    });
  });

  describe('empty inputs', () => {
    test('does not call native for missing strings', async () => {
      await user.addAlias('', 'id');
      await user.addAlias('label', '');
      await user.addAliases({ '': 'id' });
      await user.addAliases({ label: '' });
      await user.removeAlias('');
      await user.removeAliases(['']);
      await user.addEmail('');
      await user.removeEmail('');
      await user.addSms('');
      await user.removeSms('');
      await user.addTag('', 'value');
      await user.addTag('key', null as unknown as string);
      await user.addTags({ '': 'value' });
      await user.addTags(null as unknown as object);
      await user.removeTag('');
      await user.removeTags(['']);
      await user.trackEvent('');

      expect(mockPlugin.addAliases).not.toHaveBeenCalled();
      expect(mockPlugin.removeAliases).not.toHaveBeenCalled();
      expect(mockPlugin.addEmail).not.toHaveBeenCalled();
      expect(mockPlugin.removeEmail).not.toHaveBeenCalled();
      expect(mockPlugin.addSms).not.toHaveBeenCalled();
      expect(mockPlugin.removeSms).not.toHaveBeenCalled();
      expect(mockPlugin.addTags).not.toHaveBeenCalled();
      expect(mockPlugin.removeTags).not.toHaveBeenCalled();
      expect(mockPlugin.trackEvent).not.toHaveBeenCalled();
    });

    test('does not call native for non-object maps', async () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      await user.addTags('abc' as unknown as object);
      await user.addTags(['a'] as unknown as object);
      await user.addAliases(['x'] as unknown as Record<string, string>);

      expect(consoleSpy).toHaveBeenCalledWith('[OneSignal] addTags: argument must be an object');
      expect(consoleSpy).toHaveBeenCalledWith('[OneSignal] addAliases: argument must be an object');
      expect(mockPlugin.addTags).not.toHaveBeenCalled();
      expect(mockPlugin.addAliases).not.toHaveBeenCalled();

      consoleSpy.mockRestore();
    });

    test('does not call native for non-array removals', async () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      await user.removeAliases(null as unknown as string[]);
      await user.removeTags('key' as unknown as string[]);

      expect(consoleSpy).toHaveBeenCalledWith(
        '[OneSignal] removeAliases: labels must be an array of strings',
      );
      expect(consoleSpy).toHaveBeenCalledWith(
        '[OneSignal] removeTags: keys must be an array of strings',
      );
      expect(mockPlugin.removeAliases).not.toHaveBeenCalled();
      expect(mockPlugin.removeTags).not.toHaveBeenCalled();

      consoleSpy.mockRestore();
    });

    test('allows an empty tag value', async () => {
      await user.addTags({ level: '' });

      expect(mockPlugin.addTags).toHaveBeenCalledWith({ tags: { level: '' } });
    });

    test('forwards an empty language so native can reset', async () => {
      await user.setLanguage('');

      expect(mockPlugin.setLanguage).toHaveBeenCalledWith({ language: '' });
    });
  });
});
