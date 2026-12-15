package app.nibloft.companion

import android.net.Uri
import android.os.Handler
import android.os.Looper
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager

class DeviceSpeechPackage : ReactPackage {
    override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> =
        listOf(DeviceSpeech(context))
    override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}

class DeviceSpeech(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    private val main = Handler(Looper.getMainLooper())
    private var active: DeviceVoice? = null
    override fun getName() = "NibloftDeviceSpeech"

    @ReactMethod
    fun render(locale: String, text: String, who: Int, promise: Promise) {
        main.post {
            active?.cancel()
            val request = DeviceVoice { file ->
                active = null
                promise.resolve(file?.let { Uri.fromFile(it).toString() })
            }
            active = request
            request.start(context, locale, text, who)
        }
    }

    @ReactMethod
    fun cancel() {
        main.post { active?.cancel() }
    }

    override fun invalidate() {
        cancel()
        super.invalidate()
    }
}
