package app.nibloft.companion

import android.app.NotificationManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.Process
import android.os.SystemClock
import android.provider.Settings
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import androidx.core.app.NotificationManagerCompat
import com.facebook.react.ReactApplication
import com.facebook.react.ReactInstanceEventListener
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.*
import com.facebook.react.jstasks.HeadlessJsTaskConfig
import com.facebook.react.jstasks.HeadlessJsTaskContext
import com.facebook.react.jstasks.HeadlessJsTaskEventListener
import com.facebook.react.uimanager.ViewManager

private const val GMAIL = "com.google.android.gm"
private const val SLACK = "com.Slack"
private fun Context.flags() = getSharedPreferences("message-sources", Context.MODE_PRIVATE)
private fun Context.component() = ComponentName(this, MessageSignals::class.java)
private fun Context.allowed() = if (Build.VERSION.SDK_INT >= 27)
    getSystemService(NotificationManager::class.java).isNotificationListenerAccessGranted(component())
    else NotificationManagerCompat.getEnabledListenerPackages(this).contains(packageName)

// Android binds this service. Look only at the origin, never extras, text or actions.
// Only two opt-in flags live outside SecureStore. A new signal has no authority to write.
class MessageSignals : NotificationListenerService() {
    private val main = Handler(Looper.getMainLooper())
    private val pending = mutableSetOf<String>()
    private val next = mutableMapOf<String, Long>()
    private var running = false
    private var connected = false
    private var due = Long.MAX_VALUE
    private val flush = Runnable {
        due = Long.MAX_VALUE
        if (!connected || running) return@Runnable
        val now = SystemClock.uptimeMillis()
        val ready = pending.filter { (next[it] ?: 0L) <= now }
        pending.removeAll(ready)
        val enabled = ready.filter { flags().getBoolean(it, false) }
        if (enabled.isEmpty()) { schedule(); return@Runnable }
        enabled.forEach { next[it] = now + 5000L }
        running = true
        dispatch(enabled)
    }

    override fun onListenerConnected() { connected = true }
    override fun onListenerDisconnected() {
        connected = false
        pending.clear()
        main.removeCallbacks(flush)
        due = Long.MAX_VALUE
    }
    override fun onNotificationPosted(sbn: StatusBarNotification) {
        if (!connected || sbn.user != Process.myUserHandle()) return
        val source = when (sbn.packageName) {
            GMAIL -> "gmail"
            SLACK -> "slack"
            else -> return
        }
        if (flags().getBoolean(source, false) && pending.add(source)) schedule()
    }
    private fun schedule() {
        if (running || pending.isEmpty()) return
        val at = maxOf(SystemClock.uptimeMillis() + 450L, pending.minOf { next[it] ?: 0L })
        if (due <= at) return
        main.removeCallbacks(flush)
        due = at
        main.postAtTime(flush, at)
    }

    // A bound listener can start the JS runtime without starting an activity or
    // a second background service. Release the CPU lock on completion or timeout.
    private fun dispatch(sources: List<String>) {
        val host = (application as ReactApplication).reactHost
        if (host == null) { running = false; schedule(); return }
        val lock = getSystemService(PowerManager::class.java)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Nibloft:MessageCheck")
        var task: HeadlessJsTaskContext? = null
        var started = false
        var finished = false
        var taskId = -1
        val callback = object : ReactInstanceEventListener, HeadlessJsTaskEventListener, Runnable {
            override fun run() {
                if (finished) return
                finished = true
                main.removeCallbacks(this)
                host.removeReactInstanceEventListener(this)
                task?.removeTaskEventListener(this)
                if (lock.isHeld) runCatching { lock.release() }
                running = false
                schedule()
            }
            override fun onReactContextInitialized(context: ReactContext) {
                if (finished || started) return
                started = true
                try {
                    if (!connected || !allowed() || !context.hasActiveReactInstance()) { run(); return }
                    val input = Arguments.createMap()
                    sources.forEach { if (flags().getBoolean(it, false)) input.putBoolean(it, true) }
                    task = HeadlessJsTaskContext.getInstance(context)
                    task!!.addTaskEventListener(this)
                    taskId = task!!.startTask(HeadlessJsTaskConfig("NibloftMessageSignal", input, 52000L, true))
                } catch (_: Exception) { run() }
            }
            override fun onHeadlessJsTaskStart(taskId: Int) {}
            override fun onHeadlessJsTaskFinish(id: Int) {
                if (id == taskId) main.post(this)
            }
        }
        try {
            lock.acquire(55000L)
            main.postDelayed(callback, 55000L)
            host.addReactInstanceEventListener(callback)
            val current = host.currentReactContext
            if (current != null && current.hasActiveReactInstance()) callback.onReactContextInitialized(current)
            else host.start()
        } catch (_: Exception) { callback.run() }
    }
}

class SignalModule(private val app: ReactApplicationContext) : ReactContextBaseJavaModule(app) {
    override fun getName() = "NibloftSignals"

    @ReactMethod fun sync(gmail: Boolean, slack: Boolean) {
        app.flags().edit().putBoolean("gmail", gmail).putBoolean("slack", slack).apply()
    }
    @ReactMethod fun status(promise: Promise) {
        try {
            val data = Arguments.createMap()
            data.putBoolean("allowed", app.allowed())
            data.putBoolean("gmail", app.packageManager.getLaunchIntentForPackage(GMAIL) != null)
            data.putBoolean("slack", app.packageManager.getLaunchIntentForPackage(SLACK) != null)
            promise.resolve(data)
        } catch (error: Exception) { promise.reject("status", error) }
    }
    @ReactMethod fun settings(promise: Promise) {
        try {
            val list = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
            val detail = if (Build.VERSION.SDK_INT >= 30)
                Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
                    .putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, app.component().flattenToString())
            else list
            try { app.startActivity(detail.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
            catch (_: Exception) { app.startActivity(list.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
            promise.resolve(null)
        } catch (error: Exception) { promise.reject("settings", error) }
    }
}
class SignalPackage : ReactPackage {
    override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> = listOf(SignalModule(context))
    override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
