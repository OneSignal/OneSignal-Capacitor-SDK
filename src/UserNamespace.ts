import type { PluginListenerHandle } from '@capacitor/core';

import type { OneSignalUserAPI } from './api';
import type { OneSignalCapacitorPlugin } from './definitions';
import {
  isObjectSerializable,
  isMissing,
  hasMissingEntries,
  hasMissingItems,
  invokeListeners,
  removeListener,
} from './helpers';
import PushSubscription from './PushSubscriptionNamespace';

export interface UserState {
  onesignalId?: string;
  externalId?: string;
}

export interface UserChangedState {
  current: UserState;
}

export interface UserJwtInvalidatedEvent {
  externalId: string;
}

export type UserEventName = 'change' | 'userJwtInvalidated';

export type UserEventTypeMap = {
  change: UserChangedState;
  userJwtInvalidated: UserJwtInvalidatedEvent;
};

export default class User implements OneSignalUserAPI {
  pushSubscription: PushSubscription;

  private _plugin: OneSignalCapacitorPlugin;
  private _userStateObserverList: ((event: UserChangedState) => void)[] = [];
  private _hasRegisteredChangeListener = false;
  private _jwtInvalidatedListeners: ((event: UserJwtInvalidatedEvent) => void)[] = [];
  private _jwtInvalidatedListenerHandle?: Promise<PluginListenerHandle>;

  constructor(plugin: OneSignalCapacitorPlugin) {
    this._plugin = plugin;
    this.pushSubscription = new PushSubscription(plugin);
  }

  /**
   * Explicitly set a 2-character language code for the user.
   * @param  {string} language
   * @returns Promise<void>
   */
  setLanguage(language: string): Promise<void> {
    return this._plugin.setLanguage({ language });
  }

  /**
   * Set an alias for the current user. If this alias label already exists on this user, it will be overwritten with the new alias id.
   * @param  {string} label
   * @param  {string} id
   * @returns Promise<void>
   */
  addAlias(label: string, id: string): Promise<void> {
    return this.addAliases({ [label]: id });
  }

  /**
   * Set aliases for the current user. If any alias already exists, it will be overwritten to the new values.
   * @param {object} aliases
   * @returns Promise<void>
   */
  addAliases(aliases: Record<string, string>): Promise<void> {
    if (hasMissingEntries(aliases, 'addAliases')) return Promise.resolve();
    return this._plugin.addAliases({ aliases });
  }

  /**
   * Remove an alias from the current user.
   * @param  {string} label
   * @returns Promise<void>
   */
  removeAlias(label: string): Promise<void> {
    return this.removeAliases([label]);
  }

  /**
   * Remove aliases from the current user.
   * @param  {string[]} labels
   * @returns Promise<void>
   */
  removeAliases(labels: string[]): Promise<void> {
    if (hasMissingItems(labels, 'removeAliases', 'label')) return Promise.resolve();
    return this._plugin.removeAliases({ labels });
  }

  /**
   * Add a new email subscription to the current user.
   * @param  {string} email
   * @returns Promise<void>
   */
  addEmail(email: string): Promise<void> {
    if (isMissing(email, 'addEmail: email')) return Promise.resolve();
    return this._plugin.addEmail({ email });
  }

  /**
   * Remove an email subscription from the current user.
   * @param {string} email
   * @returns Promise<void>
   */
  removeEmail(email: string): Promise<void> {
    if (isMissing(email, 'removeEmail: email')) return Promise.resolve();
    return this._plugin.removeEmail({ email });
  }

  /**
   * Add a new SMS subscription to the current user.
   * @param  {string} smsNumber
   * @returns Promise<void>
   */
  addSms(smsNumber: string): Promise<void> {
    if (isMissing(smsNumber, 'addSms: smsNumber')) return Promise.resolve();
    return this._plugin.addSms({ smsNumber });
  }

  /**
   * Remove an SMS subscription from the current user.
   * @param {string} smsNumber
   * @returns Promise<void>
   */
  removeSms(smsNumber: string): Promise<void> {
    if (isMissing(smsNumber, 'removeSms: smsNumber')) return Promise.resolve();
    return this._plugin.removeSms({ smsNumber });
  }

  /**
   * Add a tag for the current user. Tags are key:value string pairs used as building blocks for targeting specific users and/or personalizing messages.
   * @param  {string} key
   * @param  {string} value
   * @returns Promise<void>
   */
  addTag(key: string, value: string): Promise<void> {
    return this.addTags({ [key]: value });
  }

  /**
   * Add multiple tags for the current user. Tags are key:value string pairs used as building blocks for targeting specific users and/or personalizing messages.
   * @param  {object} tags
   * @returns Promise<void>
   */
  addTags(tags: object): Promise<void> {
    const convertedTags = tags as { [key: string]: unknown };
    if (hasMissingEntries(convertedTags, 'addTags', true)) return Promise.resolve();
    Object.keys(tags).forEach(function (key) {
      if (typeof convertedTags[key] !== 'string') {
        convertedTags[key] = JSON.stringify(convertedTags[key]);
      }
    });
    return this._plugin.addTags({
      tags: convertedTags as Record<string, string>,
    });
  }

  /**
   * Remove the data tag with the provided key from the current user.
   * @param  {string} key
   * @returns Promise<void>
   */
  removeTag(key: string): Promise<void> {
    return this.removeTags([key]);
  }

  /**
   * Remove multiple tags with the provided keys from the current user.
   * @param  {string[]} keys
   * @returns Promise<void>
   */
  removeTags(keys: string[]): Promise<void> {
    if (hasMissingItems(keys, 'removeTags', 'key')) return Promise.resolve();
    return this._plugin.removeTags({ keys });
  }

  /**
   * Returns the local tags for the current user.
   * @returns Promise<{ [key: string]: string }>
   */
  async getTags(): Promise<{ [key: string]: string }> {
    const result = await this._plugin.getTags();
    return result.tags;
  }

  /**
   * Add a callback for a User event.
   * - `change`: the OneSignal User state changed.
   * - `userJwtInvalidated`: the SDK needs a JWT for `externalId`, because the current one was rejected or expired, or on iOS because a login gave none. Fetch a fresh one from your backend and pass it to `OneSignal.updateUserJwt`.
   * Each event shares one bridge subscription per namespace instance; later subscribers append
   * to the local list to avoid orphaned bridge handlers across hot-reload cycles. For
   * `userJwtInvalidated` it is released when the last listener is removed or the bridge
   * subscription fails, and registered again on the next add.
   */
  addEventListener<K extends UserEventName>(
    event: K,
    listener: (event: UserEventTypeMap[K]) => void,
  ): void {
    if (event === 'change') {
      this._userStateObserverList.push(listener as (event: UserChangedState) => void);
      if (!this._hasRegisteredChangeListener) {
        this._hasRegisteredChangeListener = true;
        void this._plugin.addListener('userStateChange', (state: UserChangedState) => {
          invokeListeners(this._userStateObserverList, state);
        });
      }
    } else if (event === 'userJwtInvalidated') {
      this._jwtInvalidatedListeners.push(listener as (event: UserJwtInvalidatedEvent) => void);
      if (!this._jwtInvalidatedListenerHandle) {
        const handle = this._plugin.addListener(
          'userJwtInvalidated',
          (payload: UserJwtInvalidatedEvent) => {
            invokeListeners(this._jwtInvalidatedListeners, payload);
          },
        );
        this._jwtInvalidatedListenerHandle = handle;
        // Native delivers held invalidations once told a JS listener exists, so subscribe first.
        handle.then(
          () => {
            // Skip if the last listener was removed meanwhile, so native keeps holding events.
            if (this._jwtInvalidatedListenerHandle !== handle) return;
            // Keep the bridge listener on failure: native registers on initialize().
            this._plugin.addUserJwtInvalidatedListener().catch((error: unknown) => {
              console.error(
                '[OneSignal] userJwtInvalidated: native listener registration failed',
                error,
              );
            });
          },
          (error: unknown) => {
            console.error('[OneSignal] userJwtInvalidated: bridge listener failed', error);
            if (this._jwtInvalidatedListenerHandle === handle) {
              this._jwtInvalidatedListenerHandle = undefined;
            }
          },
        );
      }
    }
  }

  /**
   * Remove a User event listener that has been previously added.
   */
  removeEventListener<K extends UserEventName>(
    event: K,
    listener: (event: UserEventTypeMap[K]) => void,
  ): void {
    if (event === 'change') {
      removeListener(this._userStateObserverList, listener as (event: UserChangedState) => void);
    } else if (event === 'userJwtInvalidated') {
      removeListener(
        this._jwtInvalidatedListeners,
        listener as (event: UserJwtInvalidatedEvent) => void,
      );
      // Without a bridge listener, Android holds new events and iOS keeps asks pending; the next
      // add delivers them.
      if (this._jwtInvalidatedListeners.length === 0 && this._jwtInvalidatedListenerHandle) {
        const handle = this._jwtInvalidatedListenerHandle;
        this._jwtInvalidatedListenerHandle = undefined;
        void handle.then((h) => h.remove()).catch(() => {});
      }
    }
  }

  /**
   * Get the nullable OneSignal Id associated with the current user.
   * @returns {Promise<string | null>}
   */
  async getOnesignalId(): Promise<string | null> {
    const result = await this._plugin.getOnesignalId();
    return result.onesignalId;
  }

  /**
   * Get the nullable External Id associated with the current user.
   * @returns {Promise<string | null>}
   */
  async getExternalId(): Promise<string | null> {
    const result = await this._plugin.getExternalId();
    return result.externalId;
  }

  /**
   * Track a custom event with the provided name and optional properties.
   * @param  {string} name - The name of the custom event
   * @param  {object} [properties] - Optional properties to associate with the event
   * @returns Promise<void>
   */
  trackEvent(name: string, properties?: object): Promise<void> {
    if (isMissing(name, 'trackEvent: name')) return Promise.resolve();
    if (properties !== undefined && !isObjectSerializable(properties)) {
      console.error('[OneSignal] trackEvent: properties must be a JSON-serializable object');
      return Promise.resolve();
    }
    return this._plugin.trackEvent({
      name,
      properties: properties as Record<string, unknown> | undefined,
    });
  }
}
