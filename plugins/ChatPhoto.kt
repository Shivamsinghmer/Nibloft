package app.nibloft.companion

import android.app.Activity
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.util.Base64
import com.facebook.react.bridge.*
import java.io.ByteArrayOutputStream

// Request just one file and never persist its URI, original bytes, name or metadata.
class ChatPhoto(private val react: ReactApplicationContext) : ReactContextBaseJavaModule(react) {
    override fun getName() = "NibloftChatPhoto"
    private val request = 27814
    private var pending: Promise? = null
    private val listener = object : BaseActivityEventListener() {
        override fun onActivityResult(activity: Activity, code: Int, result: Int, data: Intent?) {
            if (code != request) return
            val promise = pending ?: return
            pending = null
            val uri = data?.data
            if (result != Activity.RESULT_OK || uri == null) { promise.resolve(null); return }
            encode(promise) {
                require(uri.scheme == "content")
                requireNotNull(react.contentResolver.openInputStream(uri))
            }
        }
    }
    private fun encode(promise: Promise, open: () -> java.io.InputStream) {
            Thread {
                try {
                    val raw = open().use { stream ->
                        val bytes = ByteArrayOutputStream()
                        val block = ByteArray(16384)
                        while (true) {
                            val n = stream.read(block)
                            if (n < 0) break
                            require(bytes.size()+n <= 16*1024*1024)
                            bytes.write(block, 0, n)
                        }
                        bytes.toByteArray()
                    }
                    val opts = BitmapFactory.Options().apply { inJustDecodeBounds = true; inSampleSize = 1 }
                    BitmapFactory.decodeByteArray(raw,0,raw.size,opts)
                    require(opts.outWidth in 1..16000 && opts.outHeight in 1..16000)
                    var sample = 1
                    while (maxOf(opts.outWidth, opts.outHeight) > 1920 * sample) sample *= 2
                    opts.inSampleSize = sample
                    opts.inJustDecodeBounds = false
                    val src = requireNotNull(BitmapFactory.decodeByteArray(raw,0,raw.size,opts))
                    val rotation = runCatching { ExifInterface(raw.inputStream()).getAttributeInt(ExifInterface.TAG_ORIENTATION,1) }.getOrDefault(1)
                    val scale = minOf(1f,1280f/maxOf(src.width,src.height))
                    val transform = Matrix().apply {
                        setScale(scale,scale)
                        if (rotation in listOf(2,4,5,7)) postScale(-1f,1f)
                        postRotate(when(rotation){3,4->180f; 5,8->270f; 6,7->90f; else->0f})
                    }
                    val out = Bitmap.createBitmap(src,0,0,src.width,src.height,transform,true)
                    if(src !== out) src.recycle()
                    val bytes = ByteArrayOutputStream()
                    for (q in listOf(85,72,56,42)) {
                        bytes.reset()
                        check(out.compress(Bitmap.CompressFormat.JPEG,q,bytes))
                        if(bytes.size() <= 520000) break
                    }
                    out.recycle()
                    require(bytes.size() <= 520000)
                    promise.resolve(Base64.encodeToString(bytes.toByteArray(),Base64.NO_WRAP))
                } catch (e: Exception) { promise.reject("IMAGE","Choose a smaller photo or screenshot") }
            }.start()
    }
    init { react.addActivityEventListener(listener) }
    // Use the same decode, size limits and JPEG encoder as a real pick.
    @ReactMethod fun sample(promise: Promise) {
        if (!react.packageName.endsWith(".sandbox") || pending != null) {
            promise.reject("SAMPLE", "Example unavailable")
            return
        }
        val id = react.resources.getIdentifier("assets_roomreef", "drawable", react.packageName)
        if (id == 0) { promise.reject("SAMPLE", "Example missing"); return }
        encode(promise) { react.resources.openRawResource(id) }
    }
    @ReactMethod fun pick(promise: Promise) {
        react.runOnUiQueueThread {
            if (pending != null) { promise.reject("BUSY","Already picking");return@runOnUiQueueThread }
            pending = promise
            try {
                val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "image/*"
                    putExtra(Intent.EXTRA_LOCAL_ONLY,true)
                }
                requireNotNull(react.currentActivity).startActivityForResult(intent,request)
            } catch(e: Exception){ pending=null;promise.reject("PICKER","Photo picker unavailable") }
        }
    }
    override fun invalidate() {
        react.removeActivityEventListener(listener)
        pending?.resolve(null)
        pending=null
        super.invalidate()
    }
}
