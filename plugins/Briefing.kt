package app.nibloft.companion

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager
import org.json.JSONObject
import java.util.Calendar

// This receiver only needs times, counts and translated UI labels.
// It never opens the planner, reads SecureStore or starts the JS runtime to compute a briefing.
private object Briefs {
    const val MORNING = "nibloft.MORNING"
    const val AFTERNOON = "nibloft.AFTERNOON"
    const val LATER = "nibloft.LATER"
    const val SNOOZE = "nibloft.SNOOZE"
    const val TEST = "nibloft.TEST"
    const val CHANNEL = "nibloft-briefs"
    const val REVIEW = "nibloft-scheduled-review"
    const val NOTICE = 739
    private const val FLAGS = PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT

    private fun sound(c: Context) = Uri.parse("android.resource://"+c.packageName+"/raw/nibloft_chime")

    private fun chime(c: Context, channel: NotificationChannel): NotificationChannel {
        channel.setSound(sound(c), AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build())
        return channel
    }
    private fun storage(c: Context) = c.getSharedPreferences("daily-brief", Context.MODE_PRIVATE)
    private fun alarm(c: Context) = c.getSystemService(AlarmManager::class.java)
    private fun manager(c: Context) = c.getSystemService(NotificationManager::class.java)
    private fun intent(c: Context, action: String) = PendingIntent.getBroadcast(
        c, NOTICE, Intent(c, BriefReceiver::class.java).setAction(action), FLAGS
    )
    private fun arm(c: Context, action: String, at: Long) {
        alarm(c).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent(c, action))
    }
    private fun today(minute: Int) = Calendar.getInstance().apply {
        set(Calendar.HOUR_OF_DAY, minute / 60)
        set(Calendar.MINUTE, minute % 60)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
    }
    private fun key(): String {
        val now = Calendar.getInstance()
        return now.get(Calendar.YEAR).toString() + "-" + now.get(Calendar.DAY_OF_YEAR)
    }
    private fun next(c: Context, action: String, minute: Int) {
        val target = today(minute)
        if (target.timeInMillis <= System.currentTimeMillis() || storage(c).getString(action, "") == key()) {
            target.add(Calendar.DAY_OF_YEAR, 1)
        }
        arm(c, action, target.timeInMillis)
    }
    private fun schedule(c: Context, data: JSONObject) {
        next(c, MORNING, data.getInt("minute"))
        if (data.optBoolean("afternoon")) next(c, AFTERNOON, 15 * 60)
        else alarm(c).cancel(intent(c, AFTERNOON))
    }

    @Synchronized fun sync(c: Context, raw: String?, test: Boolean) {
        val store = storage(c)
        if (raw == null) {
            listOf(MORNING, AFTERNOON, LATER, TEST).forEach { alarm(c).cancel(intent(c, it)) }
            store.edit().clear().apply()
            manager(c).cancel(NOTICE)
            return
        }
        val data = JSONObject(raw)
        if (Build.VERSION.SDK_INT >= 26) {
            manager(c).createNotificationChannel(
                chime(c, NotificationChannel(CHANNEL, data.getString("heading"), NotificationManager.IMPORTANCE_DEFAULT))
            )
        }
        if (Build.VERSION.SDK_INT >= 26 && data.optBoolean("automate")) {
            manager(c).createNotificationChannel(
                chime(c, NotificationChannel(REVIEW, data.getString("heading") + " · " + data.getString("review"),
                    NotificationManager.IMPORTANCE_HIGH)).apply { lockscreenVisibility = NotificationCompat.VISIBILITY_PRIVATE }
            )
        }
        val previous = store.getString("config", null)
        store.edit().putString("config", raw).apply()
        try {
            schedule(c, data)
            if (test) arm(c, TEST, System.currentTimeMillis() + 60000L)
        } catch (e: Exception) {
            store.edit().putString("config", previous).apply()
            throw e
        }
    }

    // Only anonymous counts reach the notification. Item titles stay in secure storage.
    @Synchronized fun totals(c: Context, raw: String?) {
        val editor = storage(c).edit()
        if (raw == null) editor.remove("totals") else editor.putString("totals", raw)
        editor.apply()
    }

    @Synchronized fun receive(c: Context, action: String) {
        val store = storage(c)
        val data = JSONObject(store.getString("config", null) ?: return)
        when (action) {
            SNOOZE -> {
                manager(c).cancel(NOTICE)
                arm(c, LATER, System.currentTimeMillis() + 20 * 60000L)
                return
            }
            MORNING, AFTERNOON -> {
                if (action == AFTERNOON && !data.optBoolean("afternoon")) return
                val minute = if (action == MORNING) data.getInt("minute") else 900
                val delay = System.currentTimeMillis() - today(minute).timeInMillis
                if (delay !in 0L..(3 * 3600000L) || store.getString(action, "") == key()) {
                    next(c, action, minute)
                    return
                }
                store.edit().putString(action, key()).apply()
                next(c, action, minute)
            }
            TEST, LATER -> Unit
            else -> { schedule(c, data); return }
        }
        val end = today(0).apply { add(Calendar.DAY_OF_YEAR, 1) }.timeInMillis
        val due = data.getJSONArray("due")
        var count = data.getInt("open")
        for (i in 0 until due.length()) if (due.getLong(i) < end) count++
        val connected = data.optBoolean("connected")
        if (action == AFTERNOON && count == 0 && !connected) return
        val title = data.getString(if (action == AFTERNOON) "check" else "heading")
        val text = if (connected) {
            val recent = JSONObject(store.getString("totals", null) ?: "{}")
            val age = System.currentTimeMillis() - recent.optLong("at")
            val counts = if (age in 0L..3600000L) listOf("Google Calendar", "Google Tasks", "Slack", "Gmail", "Google Drive")
                .filter { recent.has(it) }.joinToString("  ·  ") { it + " " + recent.getInt(it) } else ""
            if (data.optBoolean("automate")) {
                val pending = if (age in 0L..3600000L) recent.optInt("pending") else 0
                val intro = if (pending > 0) data.getString("suggested") + " · " + pending
                    else data.getString("apps")
                listOf(intro, counts).filter { it.isNotEmpty() }.joinToString("\n")
            } else counts.ifEmpty { data.getString("apps") + " · " + data.getString("prompt") }
        } else if (count > 0) data.getString("tasks") + " · " + count + "\n" + data.getString("prompt")
          else data.getString("empty")
        val open = PendingIntent.getActivity(c, NOTICE,
            Intent(c, MainActivity::class.java).setAction(Intent.ACTION_VIEW)
                .setData(Uri.parse("nibloft://brief")).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP), FLAGS)
        val review = connected && data.optBoolean("automate")
        var channel = CHANNEL
        if (review && Build.VERSION.SDK_INT >= 26) {
            val ordinary = manager(c).getNotificationChannel(CHANNEL)?.importance ?: return
            val approvals = manager(c).getNotificationChannel(REVIEW)?.importance ?: return
            if (ordinary == NotificationManager.IMPORTANCE_NONE || approvals == NotificationManager.IMPORTANCE_NONE) return
            // Never override a quiet briefing channel with a more intrusive review.
            if (ordinary >= NotificationManager.IMPORTANCE_DEFAULT || approvals < ordinary) channel = REVIEW
        }
        val notification = NotificationCompat.Builder(c, channel)
            .setPriority(if (review) NotificationCompat.PRIORITY_HIGH else NotificationCompat.PRIORITY_DEFAULT)
            .setSound(sound(c))
            .setSmallIcon(R.drawable.ic_brief).setColor(0xff6742d4.toInt())
            .setLargeIcon(android.graphics.BitmapFactory.decodeResource(c.resources, R.mipmap.ic_launcher_foreground))
            .setSubText(data.getString("name"))
            .setContentTitle(title).setContentText(text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setContentIntent(open).setAutoCancel(true)
            .addAction(0, data.getString(if (data.optBoolean("automate")) "review" else "plan"), open)
            .addAction(0, data.getString("later"), intent(c, SNOOZE))
            .build()
        if (manager(c).areNotificationsEnabled()) manager(c).notify(NOTICE, notification)
    }
}

class BriefReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        try { Briefs.receive(context, intent.action ?: return) }
        catch (_: Exception) { android.util.Log.w("Nibloft", "Unable to process briefing") }
    }
}

class BriefModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "NibloftBriefing"
    @ReactMethod fun totals(raw: String?) { Briefs.totals(context, raw) }
    @ReactMethod fun sync(raw: String?, test: Boolean, promise: Promise) {
        try {
            Briefs.sync(context, raw, test)
            promise.resolve(null)
        } catch (e: Exception) { promise.reject("brief", e) }
    }
}

class BriefPackage : ReactPackage {
    override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> = listOf(BriefModule(context), DeviceClock(context))
    override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
