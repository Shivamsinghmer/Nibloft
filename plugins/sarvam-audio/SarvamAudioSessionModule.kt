package com.sarvamconvaisdk

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.MediaRecorder
import android.media.audiofx.AcousticEchoCanceler
import android.media.audiofx.NoiseSuppressor
import android.util.Base64
import android.util.Log
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicReference
import kotlin.concurrent.thread

/**
 * Native module for Android audio with proper AEC (Acoustic Echo Cancellation).
 *
 * This module creates its own AudioRecord with VOICE_COMMUNICATION source
 * and attaches AcousticEchoCanceler for proper echo cancellation in full-duplex mode.
 *
 * This is part of the Sarvam Conversational AI SDK and auto-links when the SDK is installed.
 */
class SarvamAudioSessionModule(private val reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

    private val audioManager: AudioManager = reactContext.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    private var previousMode: Int = AudioManager.MODE_NORMAL
    private var wasSpeakerphoneOn: Boolean = false

    // AEC-enabled recording - using AtomicReference for lock-free access
    private val audioRecordRef = AtomicReference<AudioRecord?>(null)
    private var echoCanceler: AcousticEchoCanceler? = null
    private var noiseSuppressor: NoiseSuppressor? = null

    // Thread-safe recording state
    private val isRecording = AtomicBoolean(false)
    private val shouldExit = AtomicBoolean(false)
    @Volatile private var recordingThread: Thread? = null

    // Synchronization for cleanup
    private val cleanupLock = Object()

    override fun getName(): String = "AudioSessionModule"

    /**
     * Configure audio session for voice chat with echo cancellation.
     * Sets MODE_IN_COMMUNICATION which helps with AEC routing.
     */
    @ReactMethod
    fun setVoiceChatMode(promise: Promise) {
        try {
            // Save previous state to restore later
            previousMode = audioManager.mode
            wasSpeakerphoneOn = audioManager.isSpeakerphoneOn

            // Set mode to communication - this helps with AEC routing
            audioManager.mode = AudioManager.MODE_IN_COMMUNICATION

            // Enable speakerphone for voice chat
            audioManager.isSpeakerphoneOn = true

            val aecAvailable = AcousticEchoCanceler.isAvailable()
            val nsAvailable = NoiseSuppressor.isAvailable()

            Log.d(TAG, "Voice chat mode set. AEC available: $aecAvailable, NS available: $nsAvailable")

            val result = Arguments.createMap().apply {
                putBoolean("success", true)
                putBoolean("aecAvailable", aecAvailable)
                putBoolean("noiseSuppressorAvailable", nsAvailable)
            }

            promise.resolve(result)
        } catch (e: Exception) {
            Log.e(TAG, "Failed to set voice chat mode", e)
            promise.reject("AUDIO_SESSION_ERROR", "Failed to set voice chat mode: ${e.message}", e)
        }
    }

    /**
     * Start recording with AEC enabled.
     * This creates an AudioRecord with VOICE_COMMUNICATION source and attaches AEC.
     * Audio data is sent via events to JS.
     */
    @ReactMethod
    fun startRecordingWithAEC(promise: Promise) {
        if (isRecording.get()) {
            promise.reject("ALREADY_RECORDING", "Recording is already in progress")
            return
        }

        // Check permission
        if (ContextCompat.checkSelfPermission(reactContext, Manifest.permission.RECORD_AUDIO)
            != PackageManager.PERMISSION_GRANTED) {
            promise.reject("PERMISSION_DENIED", "Microphone permission not granted")
            return
        }

        try {
            val minBufferSize = AudioRecord.getMinBufferSize(SAMPLE_RATE, CHANNEL_CONFIG, AUDIO_FORMAT)
            val bufferSize = minBufferSize * BUFFER_SIZE_FACTOR

            Log.d(TAG, "Creating AudioRecord with VOICE_COMMUNICATION source, sample rate: $SAMPLE_RATE")

            synchronized(cleanupLock) {
                // Create AudioRecord with VOICE_COMMUNICATION source - this enables AEC preprocessing
                val newRecord = AudioRecord(
                    MediaRecorder.AudioSource.VOICE_COMMUNICATION,
                    SAMPLE_RATE,
                    CHANNEL_CONFIG,
                    AUDIO_FORMAT,
                    bufferSize
                )

                if (newRecord.state != AudioRecord.STATE_INITIALIZED) {
                    Log.e(TAG, "Failed to initialize AudioRecord")
                    newRecord.release()
                    promise.reject("INIT_FAILED", "Failed to initialize AudioRecord")
                    return
                }

                val sessionId = newRecord.audioSessionId
                Log.d(TAG, "AudioRecord initialized, session ID: $sessionId")

                // Attach AcousticEchoCanceler if available
                if (AcousticEchoCanceler.isAvailable()) {
                    echoCanceler = AcousticEchoCanceler.create(sessionId)
                    echoCanceler?.enabled = true
                    Log.d(TAG, "AcousticEchoCanceler attached and enabled")
                } else {
                    Log.w(TAG, "AcousticEchoCanceler not available on this device")
                }

                // Attach NoiseSuppressor if available
                if (NoiseSuppressor.isAvailable()) {
                    noiseSuppressor = NoiseSuppressor.create(sessionId)
                    noiseSuppressor?.enabled = true
                    Log.d(TAG, "NoiseSuppressor attached and enabled")
                } else {
                    Log.w(TAG, "NoiseSuppressor not available on this device")
                }

                // Reset flags before making record available
                shouldExit.set(false)
                isRecording.set(true)

                // Start recording and make it available
                newRecord.startRecording()
                audioRecordRef.set(newRecord)
            }

            // Start reading thread
            recordingThread = thread {
                // Deliver 20 ms frames even on devices with a larger hardware buffer.
                val buffer = ShortArray(320)
                var chunkCount = 0

                Log.d(TAG, "Recording thread started, buffer size: ${buffer.size}")

                while (isRecording.get() && !shouldExit.get()) {
                    // Check exit flag first, then get reference
                    if (shouldExit.get()) break
                    val record = audioRecordRef.get() ?: break

                    // Read WITHOUT holding any lock - safe because cleanup waits for thread exit
                    val readResult = record.read(buffer, 0, buffer.size)

                    if (readResult > 0) {
                        chunkCount++

                        // Convert to bytes and send to JS
                        val byteBuffer = ByteBuffer.allocate(readResult * 2)
                        byteBuffer.order(ByteOrder.LITTLE_ENDIAN)
                        for (i in 0 until readResult) {
                            byteBuffer.putShort(buffer[i])
                        }

                        val base64Data = Base64.encodeToString(byteBuffer.array(), Base64.NO_WRAP)

                        // Log every 100 chunks to avoid spam
                        if (chunkCount % 100 == 1) {
                            Log.d(TAG, "Sending audio chunk #$chunkCount, frames: $readResult")
                        }

                        // Send audio data to JS
                        val params = Arguments.createMap().apply {
                            putString("audioData", base64Data)
                            putInt("frameCount", readResult)
                        }

                        sendEvent("onAudioData", params)
                    } else if (readResult < 0) {
                        Log.e(TAG, "AudioRecord read error: $readResult")
                        if (shouldExit.get()) break
                    }
                }

                Log.d(TAG, "Recording thread ended, total chunks: $chunkCount")
            }

            val result = Arguments.createMap().apply {
                putBoolean("success", true)
                putBoolean("aecEnabled", echoCanceler?.enabled == true)
                putBoolean("nsEnabled", noiseSuppressor?.enabled == true)
                putInt("sampleRate", SAMPLE_RATE)
            }

            Log.d(TAG, "Recording started with AEC: ${echoCanceler?.enabled == true}")
            promise.resolve(result)
        } catch (e: Exception) {
            Log.e(TAG, "Failed to start recording", e)
            cleanupRecording()
            promise.reject("RECORDING_ERROR", "Failed to start recording: ${e.message}", e)
        }
    }

    /**
     * Stop AEC-enabled recording.
     */
    @ReactMethod
    fun stopRecordingWithAEC(promise: Promise) {
        try {
            Log.d(TAG, "Stopping recording with AEC")
            cleanupRecording()
            promise.resolve(true)
        } catch (e: Exception) {
            Log.e(TAG, "Failed to stop recording", e)
            promise.reject("STOP_ERROR", "Failed to stop recording: ${e.message}", e)
        }
    }

    /**
     * Reset audio session to normal mode.
     * Should be called when voice chat ends.
     */
    @ReactMethod
    fun resetAudioMode(promise: Promise) {
        try {
            cleanupRecording()

            // Restore previous mode
            audioManager.mode = previousMode
            audioManager.isSpeakerphoneOn = wasSpeakerphoneOn

            Log.d(TAG, "Audio mode reset to previous state")
            promise.resolve(true)
        } catch (e: Exception) {
            Log.e(TAG, "Failed to reset audio mode", e)
            promise.reject("AUDIO_SESSION_ERROR", "Failed to reset audio mode: ${e.message}", e)
        }
    }

    /**
     * Check if AEC is available on this device.
     */
    @ReactMethod
    fun isAECAvailable(promise: Promise) {
        promise.resolve(AcousticEchoCanceler.isAvailable())
    }

    /**
     * Required for NativeEventEmitter - called when JS adds a listener
     */
    @ReactMethod
    fun addListener(eventName: String) {
        // No-op but required for NativeEventEmitter
    }

    /**
     * Required for NativeEventEmitter - called when JS removes listeners
     */
    @ReactMethod
    fun removeListeners(count: Int) {
        // No-op but required for NativeEventEmitter
    }

    private fun cleanupRecording() {
        Log.d(TAG, "Cleaning up recording resources")

        synchronized(cleanupLock) {
            // CRITICAL: Set exit flag BEFORE clearing reference
            isRecording.set(false)
            shouldExit.set(true)

            // Wait for recording thread to finish
            val thread = recordingThread
            if (thread != null && thread.isAlive) {
                Log.d(TAG, "Waiting for recording thread to exit...")
                thread.join(5000)  // Wait up to 5 seconds
                if (thread.isAlive) {
                    Log.w(TAG, "Recording thread did not exit in time")
                }
            }
            recordingThread = null

            // Release effects
            echoCanceler?.release()
            echoCanceler = null

            noiseSuppressor?.release()
            noiseSuppressor = null

            // Now safe to release AudioRecord - thread has exited
            val record = audioRecordRef.getAndSet(null)
            if (record != null) {
                try {
                    record.stop()
                } catch (e: IllegalStateException) {
                    Log.w(TAG, "AudioRecord already stopped")
                }
                record.release()
            }
        }

        Log.d(TAG, "Recording cleanup complete")
    }

    private fun sendEvent(eventName: String, params: com.facebook.react.bridge.WritableMap?) {
        // Ensure we emit on the main thread
        if (reactContext.hasActiveReactInstance()) {
            UiThreadUtil.runOnUiThread {
                try {
                    reactContext
                        .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                        .emit(eventName, params)
                } catch (e: Exception) {
                    Log.e(TAG, "Error sending event: ${e.message}")
                }
            }
        }
    }

    companion object {
        private const val TAG = "SarvamAudioSession"
        private const val SAMPLE_RATE = 16000
        private const val CHANNEL_CONFIG = AudioFormat.CHANNEL_IN_MONO
        private const val AUDIO_FORMAT = AudioFormat.ENCODING_PCM_16BIT
        private const val BUFFER_SIZE_FACTOR = 2
    }
}
