package com.onesignal.capacitor

import android.webkit.WebView
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.WebViewListener
import com.getcapacitor.annotation.CapacitorPlugin
import com.onesignal.IUserJwtInvalidatedListener
import com.onesignal.OneSignal
import com.onesignal.UserJwtInvalidatedEvent
import com.onesignal.common.OneSignalWrapper
import com.onesignal.debug.internal.logging.Logging
import com.onesignal.inAppMessages.IInAppMessageClickEvent
import com.onesignal.inAppMessages.IInAppMessageClickListener
import com.onesignal.inAppMessages.IInAppMessageDidDismissEvent
import com.onesignal.inAppMessages.IInAppMessageDidDisplayEvent
import com.onesignal.inAppMessages.IInAppMessageLifecycleListener
import com.onesignal.inAppMessages.IInAppMessageWillDismissEvent
import com.onesignal.inAppMessages.IInAppMessageWillDisplayEvent
import com.onesignal.notifications.INotification
import com.onesignal.notifications.INotificationClickEvent
import com.onesignal.notifications.INotificationClickListener
import com.onesignal.notifications.INotificationLifecycleListener
import com.onesignal.notifications.INotificationWillDisplayEvent
import com.onesignal.notifications.IPermissionObserver
import com.onesignal.user.state.IUserStateObserver
import com.onesignal.user.state.UserChangedState
import com.onesignal.user.subscriptions.IPushSubscriptionObserver
import com.onesignal.user.subscriptions.PushSubscriptionChangedState
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import java.util.concurrent.ConcurrentHashMap
import org.json.JSONArray
import org.json.JSONObject

@CapacitorPlugin(name = "OneSignalCapacitor")
class OneSignalCapacitorPlugin : Plugin(),
    INotificationLifecycleListener,
    INotificationClickListener,
    IInAppMessageLifecycleListener,
    IInAppMessageClickListener {

    companion object {
        // Mirror of iOS UNAuthorizationStatus values so the JS layer can use a
        // single permissionNative() return shape across platforms. Android only
        // distinguishes denied/authorized; the iOS-specific notDetermined (0),
        // provisional (3), and ephemeral (4) states do not apply here.
        private const val PERMISSION_DENIED = 1
        private const val PERMISSION_AUTHORIZED = 2

        // The SDK loads its modules by these class names, so they are stable and kept by R8.
        private fun moduleAvailable(className: String): Boolean = try {
            Class.forName(className, false, OneSignalCapacitorPlugin::class.java.classLoader)
            true
        } catch (e: ClassNotFoundException) {
            false
        }

        private val inAppMessagesAvailable: Boolean by lazy {
            moduleAvailable("com.onesignal.inAppMessages.InAppMessagesModule")
        }

        private val locationAvailable: Boolean by lazy {
            moduleAvailable("com.onesignal.location.LocationModule")
        }

        private val warnedExcludedModules = ConcurrentHashMap.newKeySet<String>()

        // Warns once per module so apps polling a getter don't flood logcat.
        private fun usable(available: Boolean, namespace: String, envFlag: String): Boolean {
            if (!available && warnedExcludedModules.add(namespace)) {
                Logging.warn("$namespace calls are ignored: the module is excluded from this build ($envFlag).")
            }
            return available
        }

        private fun inAppMessagesUsable() =
            usable(inAppMessagesAvailable, "OneSignal.InAppMessages", "ONESIGNAL_DISABLE_IN_APP_MESSAGES")

        private fun locationUsable() = usable(locationAvailable, "OneSignal.Location", "ONESIGNAL_DISABLE_LOCATION")

        // Process-wide: Android only delivers to listeners registered when the 401 lands and never
        // replays, so the listener and held events must outlive any one plugin instance. Holding the
        // latest event per user until JS subscribes matches the iOS SDK's replay.
        private val jwtInvalidatedLock = Any()
        private val pendingJwtInvalidated = LinkedHashSet<String>()
        private var jwtInvalidatedReceiver: OneSignalCapacitorPlugin? = null
        private var jwtInvalidatedListener: IUserJwtInvalidatedListener? = null

        private fun registerUserJwtInvalidatedListener() {
            synchronized(jwtInvalidatedLock) {
                if (jwtInvalidatedListener != null) return
                val listener = object : IUserJwtInvalidatedListener {
                    override fun onUserJwtInvalidated(event: UserJwtInvalidatedEvent) {
                        synchronized(jwtInvalidatedLock) {
                            // A page reload drops JS listeners but keeps this plugin instance.
                            val receiver = jwtInvalidatedReceiver
                            if (receiver == null || !receiver.hasJwtInvalidatedListeners()) {
                                pendingJwtInvalidated.add(event.externalId)
                                return
                            }
                            receiver.sendUserJwtInvalidated(event.externalId)
                        }
                    }
                }
                try {
                    OneSignal.addUserJwtInvalidatedListener(listener)
                } catch (e: IllegalStateException) {
                    // Native throws until init has started or after it failed; a later init or
                    // subscribe registers instead.
                    Logging.debug("userJwtInvalidated: listener registers once OneSignal is initialized")
                    return
                }
                jwtInvalidatedListener = listener
            }
        }

        // Native treats a NUL as missing and stores nothing.
        private fun isUnusable(value: String) = value.isEmpty() || '\u0000' in value

        private fun clearPendingJwtInvalidated(externalId: String) {
            synchronized(jwtInvalidatedLock) { pendingJwtInvalidated.remove(externalId) }
        }
    }

    private val notificationWillDisplayCache = mutableMapOf<String, INotificationWillDisplayEvent>()
    private val preventDefaultCache = mutableSetOf<String>()
    private var initialized = false
    private var listenersAdded = false

    // Class-scoped scope so launched permission/location coroutines are tied
    // to the plugin instance lifetime. Cancelled in handleOnDestroy so a
    // pending permission dialog that resolves after the activity dies cannot
    // call into the dead Capacitor bridge.
    private val pluginScope = MainScope()

    private val permissionObserver = object : IPermissionObserver {
        override fun onNotificationPermissionChange(permission: Boolean) {
            val ret = JSObject()
            ret.put("permission", permission)
            notifyListeners("permissionChange", ret)
        }
    }

    private val pushSubscriptionObserver = object : IPushSubscriptionObserver {
        override fun onPushSubscriptionChange(state: PushSubscriptionChangedState) {
            val ret = JSObject()
            val prev = JSObject()
            prev.put("id", state.previous.id.ifEmpty { JSONObject.NULL })
            prev.put("token", state.previous.token.ifEmpty { JSONObject.NULL })
            prev.put("optedIn", state.previous.optedIn)
            ret.put("previous", prev)

            val curr = JSObject()
            curr.put("id", state.current.id.ifEmpty { JSONObject.NULL })
            curr.put("token", state.current.token.ifEmpty { JSONObject.NULL })
            curr.put("optedIn", state.current.optedIn)
            ret.put("current", curr)

            notifyListeners("pushSubscriptionChange", ret)
        }
    }

    private val userStateObserver = object : IUserStateObserver {
        override fun onUserStateChange(state: UserChangedState) {
            val ret = JSObject()
            val curr = JSObject()
            curr.put("onesignalId", state.current.onesignalId.ifEmpty { JSONObject.NULL })
            curr.put("externalId", state.current.externalId.ifEmpty { JSONObject.NULL })
            ret.put("current", curr)
            notifyListeners("userStateChange", ret)
        }
    }

    // Capacitor before 7.3 keeps plugin listeners across a page reload, so hasListeners can't tell
    // that the new page hasn't subscribed yet. Park events until it does.
    private val pageListener = object : WebViewListener() {
        override fun onPageStarted(webView: WebView?) {
            synchronized(jwtInvalidatedLock) {
                if (jwtInvalidatedReceiver === this@OneSignalCapacitorPlugin) jwtInvalidatedReceiver = null
            }
        }
    }

    override fun load() {
        super.load()
        bridge.addWebViewListener(pageListener)
    }

    override fun handleOnDestroy() {
        // Detach this dead plugin instance so the next plugin instance can
        // receive events; otherwise the SDK keeps firing on this stale
        // instance and skips its unprocessed-click replay queue.
        runCatching {
            OneSignal.Notifications.removePermissionObserver(permissionObserver)
            OneSignal.Notifications.removeForegroundLifecycleListener(this)
            OneSignal.Notifications.removeClickListener(this)
            OneSignal.User.pushSubscription.removeObserver(pushSubscriptionObserver)
            OneSignal.User.removeObserver(userStateObserver)
            if (inAppMessagesAvailable) {
                OneSignal.InAppMessages.removeLifecycleListener(this)
                OneSignal.InAppMessages.removeClickListener(this)
            }
        }
        bridge.removeWebViewListener(pageListener)
        synchronized(jwtInvalidatedLock) {
            if (jwtInvalidatedReceiver === this) jwtInvalidatedReceiver = null
        }
        notificationWillDisplayCache.clear()
        preventDefaultCache.clear()
        pluginScope.cancel()
        super.handleOnDestroy()
    }

    @PluginMethod
    fun initialize(call: PluginCall) {
        // initialize() is idempotent: JS may call it multiple times per
        // activity (effect re-runs, hot reload). Listeners are detached in
        // handleOnDestroy and the next plugin instance starts fresh.
        if (initialized) {
            call.resolve()
            return
        }

        OneSignalWrapper.sdkType = "capacitor"
        OneSignalWrapper.sdkVersion = "010300"
        val appId = call.getString("appId")
        OneSignal.initWithContext(context, appId)
        registerUserJwtInvalidatedListener()

        // Latch only with a real id. A null or empty id can still resolve from the cache, but latching
        // would no-op a later real-id init. Re-runs call native again, which ignores them.
        if (!appId.isNullOrEmpty()) {
            initialized = true
        }

        if (!listenersAdded) {
            OneSignal.Notifications.addPermissionObserver(permissionObserver)
            OneSignal.Notifications.addForegroundLifecycleListener(this)
            OneSignal.Notifications.addClickListener(this)
            OneSignal.User.pushSubscription.addObserver(pushSubscriptionObserver)
            OneSignal.User.addObserver(userStateObserver)
            if (inAppMessagesAvailable) {
                OneSignal.InAppMessages.addLifecycleListener(this)
                OneSignal.InAppMessages.addClickListener(this)
            }
            // Set last: a throw on the first access leaves nothing added, so the next init retries.
            listenersAdded = true
        }

        call.resolve()
    }

    private fun buildClickEventJson(event: INotificationClickEvent): JSObject {
        val ret = JSObject()
        val clickResult = JSObject()
        clickResult.put("actionId", event.result.actionId)
        clickResult.put("url", event.result.url)
        ret.put("result", clickResult)
        ret.put("notification", serializeNotification(event.notification))
        return ret
    }

    @PluginMethod
    fun login(call: PluginCall) {
        val externalId = call.getString("externalId")
        val jwt = call.getString("jwt")
        OneSignal.login(externalId, jwt)
        if (externalId != null && !jwt.isNullOrEmpty()) clearPendingJwtInvalidated(externalId)
        call.resolve()
    }

    @PluginMethod
    fun updateUserJwt(call: PluginCall) {
        val externalId = call.getString("externalId")
        val token = call.getString("token")
        // Native ignores these, so keep any held invalidation for this user.
        if (externalId == null || token == null || isUnusable(externalId) || isUnusable(token)) {
            Logging.error("updateUserJwt: externalId and token must be non-empty with no NUL", null)
            call.resolve()
            return
        }
        try {
            OneSignal.updateUserJwt(externalId, token)
        } catch (e: IllegalStateException) {
            // Thrown before init has started or after it failed. Capacitor would rethrow it and crash.
            call.reject(e.message, e)
            return
        }
        clearPendingJwtInvalidated(externalId)
        call.resolve()
    }

    @PluginMethod
    fun addUserJwtInvalidatedListener(call: PluginCall) {
        // Covers apps that initialize natively and never call initialize() from JS.
        registerUserJwtInvalidatedListener()
        // Flushed under the lock so a concurrent invalidation can't overtake older held ones.
        synchronized(jwtInvalidatedLock) {
            jwtInvalidatedReceiver = this
            pendingJwtInvalidated.forEach(::sendUserJwtInvalidated)
            pendingJwtInvalidated.clear()
        }
        call.resolve()
    }

    private fun hasJwtInvalidatedListeners() = hasListeners("userJwtInvalidated")

    private fun sendUserJwtInvalidated(externalId: String) {
        val ret = JSObject()
        ret.put("externalId", externalId)
        notifyListeners("userJwtInvalidated", ret)
    }

    @PluginMethod
    fun logout(call: PluginCall) {
        OneSignal.logout()
        call.resolve()
    }

    @PluginMethod
    fun setConsentRequired(call: PluginCall) {
        val required = call.getBoolean("required") ?: false
        OneSignal.consentRequired = required
        call.resolve()
    }

    @PluginMethod
    fun setConsentGiven(call: PluginCall) {
        val granted = call.getBoolean("granted") ?: false
        OneSignal.consentGiven = granted
        call.resolve()
    }

    // region Debug

    @PluginMethod
    fun setLogLevel(call: PluginCall) {
        val level = call.getInt("logLevel") ?: 0
        OneSignal.Debug.logLevel = com.onesignal.debug.LogLevel.fromInt(level)
        call.resolve()
    }

    @PluginMethod
    fun setAlertLevel(call: PluginCall) {
        val level = call.getInt("logLevel") ?: 0
        OneSignal.Debug.alertLevel = com.onesignal.debug.LogLevel.fromInt(level)
        call.resolve()
    }

    // endregion

    // region User

    @PluginMethod
    fun setLanguage(call: PluginCall) {
        val language = call.getString("language")
        if (language == null) {
            call.reject("language is required")
            return
        }
        OneSignal.User.setLanguage(language)
        call.resolve()
    }

    @PluginMethod
    fun addAliases(call: PluginCall) {
        val aliasesObj = call.getObject("aliases") ?: run {
            call.reject("aliases is required")
            return
        }
        val aliases = mutableMapOf<String, String>()
        aliasesObj.keys().forEach { key -> aliasesObj.getString(key)?.let { aliases[key] = it } }
        OneSignal.User.addAliases(aliases)
        call.resolve()
    }

    @PluginMethod
    fun removeAliases(call: PluginCall) {
        val labels = call.getArray("labels") ?: run {
            call.reject("labels is required")
            return
        }
        val list = mutableListOf<String>()
        for (i in 0 until labels.length()) {
            list.add(labels.getString(i))
        }
        OneSignal.User.removeAliases(list)
        call.resolve()
    }

    @PluginMethod
    fun addEmail(call: PluginCall) {
        val email = call.getString("email")
        if (email == null) {
            call.reject("email is required")
            return
        }
        OneSignal.User.addEmail(email)
        call.resolve()
    }

    @PluginMethod
    fun removeEmail(call: PluginCall) {
        val email = call.getString("email")
        if (email == null) {
            call.reject("email is required")
            return
        }
        OneSignal.User.removeEmail(email)
        call.resolve()
    }

    @PluginMethod
    fun addSms(call: PluginCall) {
        val smsNumber = call.getString("smsNumber")
        if (smsNumber == null) {
            call.reject("smsNumber is required")
            return
        }
        OneSignal.User.addSms(smsNumber)
        call.resolve()
    }

    @PluginMethod
    fun removeSms(call: PluginCall) {
        val smsNumber = call.getString("smsNumber")
        if (smsNumber == null) {
            call.reject("smsNumber is required")
            return
        }
        OneSignal.User.removeSms(smsNumber)
        call.resolve()
    }

    @PluginMethod
    fun addTags(call: PluginCall) {
        val tagsObj = call.getObject("tags") ?: run {
            call.reject("tags is required")
            return
        }
        val tags = mutableMapOf<String, String>()
        tagsObj.keys().forEach { key -> tagsObj.getString(key)?.let { tags[key] = it } }
        OneSignal.User.addTags(tags)
        call.resolve()
    }

    @PluginMethod
    fun removeTags(call: PluginCall) {
        val keysArr = call.getArray("keys") ?: run {
            call.reject("keys is required")
            return
        }
        val keys = mutableListOf<String>()
        for (i in 0 until keysArr.length()) {
            keys.add(keysArr.getString(i))
        }
        OneSignal.User.removeTags(keys)
        call.resolve()
    }

    @PluginMethod
    fun getTags(call: PluginCall) {
        val tags = OneSignal.User.getTags()
        val tagsObj = JSObject()
        tags.forEach { (key, value) -> tagsObj.put(key, value) }
        val ret = JSObject()
        ret.put("tags", tagsObj)
        call.resolve(ret)
    }

    @PluginMethod
    fun getOnesignalId(call: PluginCall) {
        val ret = JSObject()
        ret.put("onesignalId", OneSignal.User.onesignalId.ifEmpty { JSONObject.NULL })
        call.resolve(ret)
    }

    @PluginMethod
    fun getExternalId(call: PluginCall) {
        val ret = JSObject()
        ret.put("externalId", OneSignal.User.externalId.ifEmpty { JSONObject.NULL })
        call.resolve(ret)
    }

    @PluginMethod
    fun trackEvent(call: PluginCall) {
        val name = call.getString("name")
        if (name == null) {
            call.reject("name is required")
            return
        }
        val propertiesObj = call.getObject("properties")
        val properties = propertiesObj?.let { jsonObjectToMap(it) }

        OneSignal.User.trackEvent(name, properties)
        call.resolve()
    }

    private fun jsonObjectToMap(jsonObject: JSONObject): Map<String, Any?> {
        val map = mutableMapOf<String, Any?>()
        jsonObject.keys().forEach { key ->
            map[key] = convertJsonValue(jsonObject.get(key))
        }
        return map
    }

    private fun jsonArrayToList(jsonArray: JSONArray): List<Any?> {
        val list = mutableListOf<Any?>()
        for (i in 0 until jsonArray.length()) {
            list.add(convertJsonValue(jsonArray.get(i)))
        }
        return list
    }

    private fun convertJsonValue(value: Any): Any? {
        return when {
            value == JSONObject.NULL -> null
            value is JSONObject -> jsonObjectToMap(value)
            value is JSONArray -> jsonArrayToList(value)
            else -> value
        }
    }

    // endregion

    // region Push Subscription

    @PluginMethod
    fun getPushSubscriptionId(call: PluginCall) {
        val ret = JSObject()
        ret.put("id", OneSignal.User.pushSubscription.id)
        call.resolve(ret)
    }

    @PluginMethod
    fun getPushSubscriptionToken(call: PluginCall) {
        val ret = JSObject()
        ret.put("token", OneSignal.User.pushSubscription.token)
        call.resolve(ret)
    }

    @PluginMethod
    fun getPushSubscriptionOptedIn(call: PluginCall) {
        val ret = JSObject()
        ret.put("optedIn", OneSignal.User.pushSubscription.optedIn)
        call.resolve(ret)
    }

    @PluginMethod
    fun optInPushSubscription(call: PluginCall) {
        OneSignal.User.pushSubscription.optIn()
        call.resolve()
    }

    @PluginMethod
    fun optOutPushSubscription(call: PluginCall) {
        OneSignal.User.pushSubscription.optOut()
        call.resolve()
    }

    // endregion

    // region Notifications

    @PluginMethod
    fun getPermission(call: PluginCall) {
        val ret = JSObject()
        ret.put("permission", OneSignal.Notifications.permission)
        call.resolve(ret)
    }

    @PluginMethod
    fun permissionNative(call: PluginCall) {
        val ret = JSObject()
        val status = if (OneSignal.Notifications.permission) PERMISSION_AUTHORIZED else PERMISSION_DENIED
        ret.put("permission", status)
        call.resolve(ret)
    }

    @PluginMethod
    fun requestPermission(call: PluginCall) {
        val fallback = call.getBoolean("fallbackToSettings") ?: false
        pluginScope.launch {
            val accepted = OneSignal.Notifications.requestPermission(fallback)
            val ret = JSObject()
            ret.put("permission", accepted)
            call.resolve(ret)
        }
    }

    @PluginMethod
    fun canRequestPermission(call: PluginCall) {
        val ret = JSObject()
        ret.put("canRequest", OneSignal.Notifications.canRequestPermission)
        call.resolve(ret)
    }

    @PluginMethod
    fun registerForProvisionalAuthorization(call: PluginCall) {
        // Provisional authorization is an iOS-only concept (UNUserNotification
        // .provisional). Android has no equivalent quiet-delivery permission
        // tier, so report `accepted = false` rather than misleading the JS
        // layer into thinking a quiet permission was granted.
        val ret = JSObject()
        ret.put("accepted", false)
        call.resolve(ret)
    }

    @PluginMethod
    fun clearAllNotifications(call: PluginCall) {
        OneSignal.Notifications.clearAllNotifications()
        call.resolve()
    }

    @PluginMethod
    fun removeNotification(call: PluginCall) {
        val id = call.getInt("id") ?: run {
            call.reject("id is required")
            return
        }
        OneSignal.Notifications.removeNotification(id)
        call.resolve()
    }

    @PluginMethod
    fun removeGroupedNotifications(call: PluginCall) {
        val id = call.getString("id")
        if (id == null) {
            call.reject("id is required")
            return
        }
        OneSignal.Notifications.removeGroupedNotifications(id)
        call.resolve()
    }

    @PluginMethod
    fun preventDefault(call: PluginCall) {
        val notificationId = call.getString("notificationId")
        if (notificationId == null) {
            call.reject("notificationId is required")
            return
        }
        val event = notificationWillDisplayCache[notificationId]
        if (event == null) {
            call.reject("Could not find notification will display event")
            return
        }
        val discard = call.getBoolean("discard") ?: false
        event.preventDefault(discard)
        if (discard) {
            notificationWillDisplayCache.remove(notificationId)
            preventDefaultCache.remove(notificationId)
        } else {
            preventDefaultCache.add(notificationId)
        }
        call.resolve()
    }

    @PluginMethod
    fun proceedWithWillDisplay(call: PluginCall) {
        val notificationId = call.getString("notificationId")
        if (notificationId == null) {
            call.reject("notificationId is required")
            return
        }
        // JS always dispatches this after the listener loop, even when a
        // listener already called display(). Missing entry = already handled
        // or evicted.
        val event = notificationWillDisplayCache[notificationId]
        if (event == null) {
            preventDefaultCache.remove(notificationId)
            call.resolve()
            return
        }
        // Prevented events stay cached so a delayed display() still works.
        if (preventDefaultCache.contains(notificationId)) {
            call.resolve()
            return
        }
        notificationWillDisplayCache.remove(notificationId)
        event.notification.display()
        call.resolve()
    }

    @PluginMethod
    fun displayNotification(call: PluginCall) {
        val notificationId = call.getString("notificationId")
        if (notificationId == null) {
            call.reject("notificationId is required")
            return
        }
        val event = notificationWillDisplayCache.remove(notificationId)
        if (event == null) {
            preventDefaultCache.remove(notificationId)
            call.resolve()
            return
        }
        preventDefaultCache.remove(notificationId)
        event.notification.display()
        call.resolve()
    }

    // endregion

    // region In-App Messages

    @PluginMethod
    fun addTriggers(call: PluginCall) {
        val triggersObj = call.getObject("triggers") ?: run {
            call.reject("triggers is required")
            return
        }
        val triggers = mutableMapOf<String, String>()
        triggersObj.keys().forEach { key -> triggersObj.getString(key)?.let { triggers[key] = it } }
        if (inAppMessagesUsable()) OneSignal.InAppMessages.addTriggers(triggers)
        call.resolve()
    }

    @PluginMethod
    fun removeTriggers(call: PluginCall) {
        val keysArr = call.getArray("keys") ?: run {
            call.reject("keys is required")
            return
        }
        val keys = mutableListOf<String>()
        for (i in 0 until keysArr.length()) {
            keys.add(keysArr.getString(i))
        }
        if (inAppMessagesUsable()) OneSignal.InAppMessages.removeTriggers(keys)
        call.resolve()
    }

    @PluginMethod
    fun clearTriggers(call: PluginCall) {
        if (inAppMessagesUsable()) OneSignal.InAppMessages.clearTriggers()
        call.resolve()
    }

    @PluginMethod
    fun setPaused(call: PluginCall) {
        val pause = call.getBoolean("pause") ?: false
        if (inAppMessagesUsable()) OneSignal.InAppMessages.paused = pause
        call.resolve()
    }

    @PluginMethod
    fun isPaused(call: PluginCall) {
        val ret = JSObject()
        // Excluded module means no in-app messages can show, matching the iOS SDK stub.
        ret.put("paused", !inAppMessagesUsable() || OneSignal.InAppMessages.paused)
        call.resolve(ret)
    }

    // endregion

    // region Session / Outcomes

    @PluginMethod
    fun addOutcome(call: PluginCall) {
        val name = call.getString("name")
        if (name == null) {
            call.reject("name is required")
            return
        }
        OneSignal.Session.addOutcome(name)
        call.resolve()
    }

    @PluginMethod
    fun addUniqueOutcome(call: PluginCall) {
        val name = call.getString("name")
        if (name == null) {
            call.reject("name is required")
            return
        }
        OneSignal.Session.addUniqueOutcome(name)
        call.resolve()
    }

    @PluginMethod
    fun addOutcomeWithValue(call: PluginCall) {
        val name = call.getString("name")
        if (name == null) {
            call.reject("name is required")
            return
        }
        val value = call.getFloat("value") ?: 0f
        OneSignal.Session.addOutcomeWithValue(name, value)
        call.resolve()
    }

    // endregion

    // region Location

    @PluginMethod
    fun requestLocationPermission(call: PluginCall) {
        if (!locationUsable()) {
            call.resolve()
            return
        }
        pluginScope.launch {
            // Launched coroutines bypass Capacitor's error handling, so failures are caught here.
            try {
                OneSignal.Location.requestPermission()
            } catch (e: CancellationException) {
                throw e
            } catch (t: Throwable) {
                Logging.error("OneSignal.Location.requestPermission failed.", t)
            }
            call.resolve()
        }
    }

    @PluginMethod
    fun setLocationShared(call: PluginCall) {
        val shared = call.getBoolean("shared") ?: false
        if (locationUsable()) OneSignal.Location.isShared = shared
        call.resolve()
    }

    @PluginMethod
    fun isLocationShared(call: PluginCall) {
        val ret = JSObject()
        ret.put("shared", locationUsable() && OneSignal.Location.isShared)
        call.resolve(ret)
    }

    // endregion

    // region Live Activities
    // iOS-only feature; methods below are no-ops on Android so cross-platform
    // JS code can call them unconditionally. No warnings — silent success.

    @PluginMethod
    fun enterLiveActivity(call: PluginCall) {
        call.resolve()
    }

    @PluginMethod
    fun exitLiveActivity(call: PluginCall) {
        call.resolve()
    }

    @PluginMethod
    fun setPushToStartToken(call: PluginCall) {
        call.resolve()
    }

    @PluginMethod
    fun removePushToStartToken(call: PluginCall) {
        call.resolve()
    }

    @PluginMethod
    fun setupDefaultLiveActivity(call: PluginCall) {
        call.resolve()
    }

    @PluginMethod
    fun startDefaultLiveActivity(call: PluginCall) {
        call.resolve()
    }

    // endregion

    // region Observer Callbacks

    override fun onWillDisplay(event: INotificationWillDisplayEvent) {
        // Match Cordova's default-display behavior: if no JS listener has
        // subscribed via Notifications.addEventListener('foregroundWillDisplay'),
        // leave the event untouched so the OneSignal native SDK falls back to
        // its default behavior and displays the notification automatically.
        if (!hasListeners("notificationForegroundWillDisplay")) return
        // No retainUntilConsumed needed: foreground will-display only fires
        // while the app is foregrounded, so the JS layer's listener is
        // already attached. Contrast with onClick() below, which can fire
        // before the WebView finishes booting on a cold-start tap.
        val notificationId = event.notification.notificationId ?: return
        notificationWillDisplayCache[notificationId] = event
        event.preventDefault()
        notifyListeners("notificationForegroundWillDisplay", serializeNotification(event.notification))
    }

    override fun onClick(event: INotificationClickEvent) {
        // retainUntilConsumed lets Capacitor hold this event until the JS-side
        // click listener attaches. On Android the OneSignal SDK can deliver a
        // cold-start click before the WebView has finished booting and the JS
        // layer has called addEventListener('click', ...).
        notifyListeners("notificationClick", buildClickEventJson(event), true)
    }

    private fun serializeNotification(notification: INotification): JSObject {
        val json = JSObject()
        json.put("notificationId", notification.notificationId)
        json.put("title", notification.title)
        json.put("body", notification.body)
        json.put("sound", notification.sound)
        json.put("launchURL", notification.launchURL)
        json.put("rawPayload", JSONObject(notification.rawPayload))
        notification.actionButtons?.let { actionButtons ->
            json.put(
                "actionButtons",
                JSONArray(
                    actionButtons.map { button ->
                        JSObject().apply {
                            put("id", button.id)
                            put("text", button.text)
                            put("icon", button.icon ?: JSONObject.NULL)
                        }
                    },
                ),
            )
        }
        json.put("additionalData", notification.additionalData)
        json.put("groupKey", notification.groupKey)
        json.put("groupMessage", notification.groupMessage)
        notification.groupedNotifications?.let { groupedNotifications ->
            json.put(
                "groupedNotifications",
                JSONArray(groupedNotifications.map(::serializeNotification)),
            )
        }
        json.put("ledColor", notification.ledColor)
        json.put("priority", notification.priority)
        json.put("smallIcon", notification.smallIcon)
        json.put("largeIcon", notification.largeIcon)
        json.put("bigPicture", notification.bigPicture)
        json.put("collapseId", notification.collapseId)
        json.put("fromProjectNumber", notification.fromProjectNumber)
        json.put("smallIconAccentColor", notification.smallIconAccentColor)
        json.put("lockScreenVisibility", notification.lockScreenVisibility)
        json.put("androidNotificationId", notification.androidNotificationId)
        return json
    }

    override fun onWillDisplay(event: IInAppMessageWillDisplayEvent) {
        val ret = JSObject()
        ret.put("message", JSObject().put("messageId", event.message.messageId))
        notifyListeners("inAppMessageWillDisplay", ret)
    }

    override fun onDidDisplay(event: IInAppMessageDidDisplayEvent) {
        val ret = JSObject()
        ret.put("message", JSObject().put("messageId", event.message.messageId))
        notifyListeners("inAppMessageDidDisplay", ret)
    }

    override fun onWillDismiss(event: IInAppMessageWillDismissEvent) {
        val ret = JSObject()
        ret.put("message", JSObject().put("messageId", event.message.messageId))
        notifyListeners("inAppMessageWillDismiss", ret)
    }

    override fun onDidDismiss(event: IInAppMessageDidDismissEvent) {
        val ret = JSObject()
        ret.put("message", JSObject().put("messageId", event.message.messageId))
        notifyListeners("inAppMessageDidDismiss", ret)
    }

    override fun onClick(event: IInAppMessageClickEvent) {
        val urlTarget = event.result.urlTarget?.toString() ?: "browser"

        val clickResult = JSObject()
        clickResult.put("closingMessage", event.result.closingMessage)
        clickResult.put("actionId", event.result.actionId)
        clickResult.put("url", event.result.url)
        clickResult.put("urlTarget", urlTarget)

        val ret = JSObject()
        ret.put("message", JSObject().put("messageId", event.message.messageId))
        ret.put("result", clickResult)
        notifyListeners("inAppMessageClick", ret)
    }

    // endregion
}
