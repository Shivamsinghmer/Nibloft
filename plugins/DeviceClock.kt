package app.nibloft.companion

import android.content.Intent
import android.provider.AlarmClock
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.UiThreadUtil

// The Clock app owns the alarm after handoff. Never pass task contents or
// try to dismiss a timer by guessing which timer belongs to this app.
class DeviceClock(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "NibloftClock"

    @ReactMethod
    fun request(kind: String, due: Double, hour: Int, minute: Int, promise: Promise) {
        UiThreadUtil.runOnUiThread {
            val activity = context.currentActivity
            val remaining = due.toLong() - System.currentTimeMillis()
            if (activity == null || activity.isFinishing || !activity.hasWindowFocus() ||
                remaining !in 1000L..86400000L || hour !in 0..23 || minute !in 0..59) {
                promise.resolve(false)
                return@runOnUiThread
            }
            val intent = when (kind) {
                "timer" -> Intent(AlarmClock.ACTION_SET_TIMER)
                    .putExtra(AlarmClock.EXTRA_LENGTH, ((remaining + 999L) / 1000L).toInt())
                "alarm" -> Intent(AlarmClock.ACTION_SET_ALARM)
                    .putExtra(AlarmClock.EXTRA_HOUR, hour)
                    .putExtra(AlarmClock.EXTRA_MINUTES, minute)
                else -> { promise.resolve(false); return@runOnUiThread }
            }
            try {
                intent.putExtra(AlarmClock.EXTRA_MESSAGE, "Nibloft")
                intent.putExtra(AlarmClock.EXTRA_SKIP_UI, true)
                activity.startActivity(intent)
                promise.resolve(true)
            } catch (_: RuntimeException) {
                promise.resolve(false)
            }
        }
    }
}
