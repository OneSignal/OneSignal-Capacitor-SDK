import { describe, test, expect, beforeEach } from 'vite-plus/test';

import { createMockPlugin } from '../mocks/capacitor';
import { APP_ID } from '../mocks/constants';
import { OneSignalPlugin } from './OneSignalPlugin';

describe('OneSignalPlugin', () => {
  let mockPlugin: ReturnType<typeof createMockPlugin>;
  let plugin: OneSignalPlugin;

  beforeEach(() => {
    mockPlugin = createMockPlugin();
    plugin = new OneSignalPlugin(mockPlugin);
  });

  test('should instantiate OneSignalPlugin', () => {
    expect(plugin).toBeInstanceOf(OneSignalPlugin);
  });

  test('should have all required namespaces', () => {
    expect(plugin.User).toBeDefined();
    expect(plugin.Debug).toBeDefined();
    expect(plugin.Session).toBeDefined();
    expect(plugin.Location).toBeDefined();
    expect(plugin.InAppMessages).toBeDefined();
    expect(plugin.Notifications).toBeDefined();
    expect(plugin.LiveActivities).toBeDefined();
  });

  test('should initialize with appId', async () => {
    await plugin.initialize(APP_ID);

    expect(mockPlugin.initialize).toHaveBeenCalledWith({ appId: APP_ID });
  });

  test('should forward an empty appId to the native bridge', async () => {
    await plugin.initialize('');

    expect(mockPlugin.initialize).toHaveBeenCalledWith({ appId: '' });
  });

  test('should forward a null appId to the native bridge', async () => {
    await plugin.initialize(null as unknown as string);

    expect(mockPlugin.initialize).toHaveBeenCalledWith({ appId: null });
  });

  test('should call plugin for login', async () => {
    const externalId = 'test-user-123';
    await plugin.login(externalId);

    expect(mockPlugin.login).toHaveBeenCalledWith({ externalId });
  });

  test('should forward an empty externalId to the native bridge', async () => {
    await plugin.login('');

    expect(mockPlugin.login).toHaveBeenCalledWith({ externalId: '' });
  });

  test('should forward a null externalId to the native bridge', async () => {
    await plugin.login(null as unknown as string);

    expect(mockPlugin.login).toHaveBeenCalledWith({ externalId: null });
  });

  test('should pass the JWT to native login when provided', async () => {
    await plugin.login('test-user-123', 'test-jwt');

    expect(mockPlugin.login).toHaveBeenCalledWith({ externalId: 'test-user-123', jwt: 'test-jwt' });
  });

  test('should forward a JWT containing a NUL for native to handle', async () => {
    await plugin.login('test-user-123', 'a\u0000b');

    expect(mockPlugin.login).toHaveBeenCalledWith({ externalId: 'test-user-123', jwt: 'a\u0000b' });
  });

  test('should omit an empty JWT from native login', async () => {
    await plugin.login('test-user-123', '');

    expect(mockPlugin.login).toHaveBeenCalledWith({ externalId: 'test-user-123' });
  });

  test('should call plugin for updateUserJwt', async () => {
    await plugin.updateUserJwt('test-user-123', 'test-jwt');

    expect(mockPlugin.updateUserJwt).toHaveBeenCalledWith({
      externalId: 'test-user-123',
      token: 'test-jwt',
    });
  });

  test('should forward blank updateUserJwt arguments to native', async () => {
    await plugin.updateUserJwt('', null as unknown as string);

    expect(mockPlugin.updateUserJwt).toHaveBeenCalledWith({ externalId: '', token: null });
  });

  test('should call plugin for logout', async () => {
    await plugin.logout();

    expect(mockPlugin.logout).toHaveBeenCalled();
  });

  test('should call plugin for setConsentRequired', () => {
    plugin.setConsentRequired(true);

    expect(mockPlugin.setConsentRequired).toHaveBeenCalledWith({
      required: true,
    });
  });

  test('should call plugin for setConsentGiven', () => {
    plugin.setConsentGiven(true);

    expect(mockPlugin.setConsentGiven).toHaveBeenCalledWith({ granted: true });
  });
});
