package com.sarvamconvaisdk

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.util.Base64
import android.util.Log
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.util.concurrent.ConcurrentLinkedQueue
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicReference
import kotlin.concurrent.thread

/**
 * Native module for high-quality audio playback using Android's AudioTrack.
 *
 * This module provides low-latency streaming audio playback by:
 * - Using AudioTrack with MODE_STREAM for continuous playback
 * - Running playback on a dedicated high-priority thread
 * - Queueing audio chunks for seamless gap-free playback
 * - Dynamic buffering to prevent gaps on slow networks
 * - Supporting interrupt/stop operations
 *
 * Benefits over JS-based playback (react-native-audio-api):
 * - No JS bridge overhead for actual audio output
 * - Native thread prioritization for real-time audio
 * - Better buffer management without JS garbage collection pauses
 * - More precise timing control
 * - Adaptive buffering for varying network conditions
 */
class SarvamAudioPlaybackModule(private val reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

    // Audio configuration - matches server output format
    // Sample rate is configurable via initialize() to support 16000 and 22050 Hz
    private var sampleRate = 16000
    private val channelConfig = AudioFormat.CHANNEL_OUT_MONO
    private val audioFormat = AudioFormat.ENCODING_PCM_16BIT

    // AudioTrack instance - wrapped in AtomicReference for safe concurrent access
    // The playback thread reads this reference; the JS thread writes it during init/release
    private val audioTrackRef = AtomicReference<AudioTrack?>(null)

    // Playback state
    private val isPlaying = AtomicBoolean(false)
    private val isPaused = AtomicBoolean(false)
    private val hasStartedPlaying = AtomicBoolean(false)
    @Volatile private var playbackThread: Thread? = null

    // Flag to signal the playback thread to exit immediately
    // MUST be set to true BEFORE clearing audioTrackRef to prevent use-after-release
    private val shouldExit = AtomicBoolean(false)

    // Audio queue for streaming chunks
    private val audioQueue = ConcurrentLinkedQueue<ByteArray>()

    // Dynamic buffering configuration
    @Volatile private var initialBufferChunks = 3  // Start playing after this many chunks
    @Volatile private var rebufferThreshold = 1     // Pause and rebuffer if queue drops to this
    @Volatile private var rebufferTarget = 3        // Resume playing after buffering to this level
    @Volatile private var maxBufferChunks = 15      // Maximum chunks to queue (prevent unbounded growth)

    // Buffering state tracking
    private val isBuffering = AtomicBoolean(false)
    @Volatile private var lastQueueSize = 0
    @Volatile private var queueDepletionCount = 0
    @Volatile private var totalChunksReceived = 0
    @Volatile private var skippedFrames = 0

    // Synchronization object for release operation
    private val releaseLock = Object()

    override fun getName(): String = "SarvamAudioPlayback"

    /**
     * Initialize the AudioTrack for playback.
     * Should be called when the voice session starts.
     *
     * @param outputSampleRate - Sample rate for playback (16000 or 22050 Hz). Defaults to 16000.
     */
    @ReactMethod
    fun initialize(outputSampleRate: Int = 16000, promise: Promise) {
        try {
            synchronized(releaseLock) {
                // Release existing track if any
                val existingTrack = audioTrackRef.get()
                if (existingTrack != null) {
                    Log.w(TAG, "AudioTrack already initialized, releasing first")
                    shouldExit.set(true)
                    audioTrackRef.set(null)
                    try {
                        existingTrack.stop()
                    } catch (e: IllegalStateException) { /* ignore */ }
                    existingTrack.release()
                }

                // Set sample rate from parameter (supports 16000 and 22050 Hz)
                sampleRate = if (outputSampleRate == 22050 || outputSampleRate == 16000) {
                    outputSampleRate
                } else {
                    Log.w(TAG, "Unsupported sample rate $outputSampleRate, defaulting to 16000")
                    16000
                }

                // Calculate buffer size - use larger buffer for smoother playback
                val minBufferSize = AudioTrack.getMinBufferSize(sampleRate, channelConfig, audioFormat)
                val bufferSize = maxOf(minBufferSize * 4, sampleRate) // At least 0.5 second buffer

                Log.d(TAG, "Creating AudioTrack: sampleRate=$sampleRate, minBuffer=$minBufferSize, bufferSize=$bufferSize")

                // Create AudioTrack with VOICE_COMMUNICATION for proper routing
                val audioAttributes = AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build()

                val audioFormatObj = AudioFormat.Builder()
                    .setSampleRate(sampleRate)
                    .setChannelMask(channelConfig)
                    .setEncoding(audioFormat)
                    .build()

                val newTrack = AudioTrack.Builder()
                    .setAudioAttributes(audioAttributes)
                    .setAudioFormat(audioFormatObj)
                    .setBufferSizeInBytes(bufferSize)
                    .setTransferMode(AudioTrack.MODE_STREAM)
                    .build()

                if (newTrack.state != AudioTrack.STATE_INITIALIZED) {
                    newTrack.release()
                    promise.reject("INIT_FAILED", "Failed to initialize AudioTrack")
                    return
                }

                // Start as soon as the first short segment arrives, keeping the
                // larger ring for jitter without waiting for it to fill up.
                if (android.os.Build.VERSION.SDK_INT >= 31) {
                    runCatching { newTrack.setStartThresholdInFrames(sampleRate / 25) }
                }
                // Reset state before making track available
                audioQueue.clear()
                isPlaying.set(false)
                isPaused.set(false)
                hasStartedPlaying.set(false)
                isBuffering.set(false)
                shouldExit.set(false)
                lastQueueSize = 0
                queueDepletionCount = 0
                totalChunksReceived = 0
                skippedFrames = 0

                // Make the track available (this must be last)
                audioTrackRef.set(newTrack)
            }

            Log.d(TAG, "AudioTrack initialized successfully with dynamic buffering (initial=$initialBufferChunks, rebuffer=$rebufferThreshold->$rebufferTarget)")
            promise.resolve(true)
        } catch (e: Exception) {
            Log.e(TAG, "Failed to initialize AudioTrack", e)
            promise.reject("INIT_ERROR", "Failed to initialize AudioTrack: ${e.message}", e)
        }
    }

    /**
     * Start the playback thread.
     * Audio chunks can be enqueued before or after starting.
     */
    @ReactMethod
    fun startPlayback(promise: Promise) {
        if (audioTrackRef.get() == null) {
            promise.reject("NOT_INITIALIZED", "AudioTrack not initialized. Call initialize() first.")
            return
        }

        if (isPlaying.get()) {
            Log.w(TAG, "Playback already started")
            promise.resolve(true)
            return
        }

        try {
            isPlaying.set(true)
            isPaused.set(false)
            hasStartedPlaying.set(false)
            shouldExit.set(false)

            // Start playback thread
            playbackThread = thread(priority = Thread.MAX_PRIORITY) {
                Log.d(TAG, "Playback thread started")
                runPlaybackLoop()
                Log.d(TAG, "Playback thread ended")
            }

            Log.d(TAG, "Playback started")
            promise.resolve(true)
        } catch (e: Exception) {
            Log.e(TAG, "Failed to start playback", e)
            isPlaying.set(false)
            promise.reject("START_ERROR", "Failed to start playback: ${e.message}", e)
        }
    }

    /**
     * Main playback loop with dynamic buffering
     *
     * Buffering strategy:
     * 1. Initial buffering: Wait for initial buffer before first playback
     * 2. Playing: Write chunks to AudioTrack
     * 3. Dynamic rebuffering: If queue gets too low, pause and rebuffer
     * 4. Network adaptation: Adjust thresholds based on queue behavior
     *
     * Thread safety: We use AtomicReference for the AudioTrack. The pattern is:
     * 1. Check shouldExit flag
     * 2. Get local reference from AtomicReference
     * 3. Use the local reference (safe because release waits for this thread to exit)
     *
     * This avoids holding locks during blocking write() calls which would cause crackling.
     */
    private fun runPlaybackLoop() {
        var chunkCount = 0
        var rebufferCount = 0

        while (isPlaying.get() && !shouldExit.get()) {
            // Check if paused
            if (isPaused.get()) {
                Thread.sleep(10)
                continue
            }

            val currentQueueSize = audioQueue.size

            // Get track reference - check shouldExit FIRST, then get reference
            // This ordering is critical: release() sets shouldExit=true BEFORE clearing the reference
            if (shouldExit.get()) break
            val track = audioTrackRef.get() ?: break

            // State 1: Initial buffering before first playback
            if (!hasStartedPlaying.get()) {
                if (currentQueueSize >= initialBufferChunks) {
                    track.play()
                    hasStartedPlaying.set(true)
                    isBuffering.set(false)
                    Log.d(TAG, "Initial buffer reached ($currentQueueSize chunks), starting playback")
                } else {
                    // Still buffering...
                    if (!isBuffering.get()) {
                        isBuffering.set(true)
                        Log.d(TAG, "Initial buffering: waiting for $initialBufferChunks chunks (current: $currentQueueSize)")
                    }
                    Thread.sleep(6)
                    continue
                }
            }

            // State 2: Dynamic rebuffering during playback
            // If queue is too low, pause and rebuffer to avoid gaps
            // With a zero threshold the hardware already buffers queued
            // samples. Pausing here cuts off the tail and creates gaps.
            if (rebufferThreshold > 0 && hasStartedPlaying.get() && currentQueueSize <= rebufferThreshold && !isBuffering.get()) {
                if (shouldExit.get()) break
                track.pause()
                isBuffering.set(true)
                rebufferCount++
                queueDepletionCount++
                Log.d(TAG, "Queue low ($currentQueueSize <= $rebufferThreshold), rebuffering #$rebufferCount")

                // Adapt buffering thresholds if we're rebuffering too often
                adaptBufferingThresholds()
            }

            // State 3: Resume from rebuffering
            if (isBuffering.get() && hasStartedPlaying.get()) {
                if (currentQueueSize >= rebufferTarget) {
                    if (shouldExit.get()) break
                    track.play()
                    isBuffering.set(false)
                    Log.d(TAG, "Rebuffer complete ($currentQueueSize >= $rebufferTarget), resuming playback")
                } else {
                    // Still rebuffering...
                    Thread.sleep(20)
                    continue
                }
            }

            // Check exit flag before potentially blocking write
            if (shouldExit.get()) break

            // State 4: Normal playback - get and play chunks
            val chunk = audioQueue.poll()
            if (chunk != null) {
                chunkCount++

                // Write to AudioTrack WITHOUT holding any lock
                // Safe because: release() sets shouldExit=true and waits for this thread to exit
                // before actually releasing the AudioTrack
                val written = track.write(chunk, 0, chunk.size)

                if (written < 0) {
                    Log.e(TAG, "AudioTrack write error: $written")
                    // Error might indicate track was released - check and exit
                    if (shouldExit.get()) break
                } else if (chunkCount % 50 == 1) {
                    Log.d(TAG, "Playing chunk #$chunkCount (queue: $currentQueueSize)")
                }
            } else {
                // Queue empty but not detected by rebuffer logic (edge case)
                Thread.sleep(5)
            }

            lastQueueSize = currentQueueSize
        }

        Log.d(TAG, "Playback loop ended: played=$chunkCount chunks, rebuffered=$rebufferCount times, depletions=$queueDepletionCount")
    }

    /**
     * Adapt buffering thresholds based on network conditions
     *
     * If we're experiencing frequent rebuffering, increase the buffer thresholds
     * to better handle slow/unstable networks
     */
    private fun adaptBufferingThresholds() {
        // After 2 queue depletions, increase buffering aggressiveness
        if (queueDepletionCount == 2) {
            initialBufferChunks = minOf(initialBufferChunks + 1, 8)
            rebufferTarget = minOf(rebufferTarget + 1, 6)
            Log.d(TAG, "Network appears slow, increasing buffers: initial=$initialBufferChunks, rebuffer=$rebufferThreshold->$rebufferTarget")
        }

        // After 4 depletions, increase even more
        if (queueDepletionCount == 4) {
            initialBufferChunks = minOf(initialBufferChunks + 2, 12)
            rebufferTarget = minOf(rebufferTarget + 2, 8)
            Log.d(TAG, "Network very slow, further increasing buffers: initial=$initialBufferChunks, rebuffer=$rebufferThreshold->$rebufferTarget")
        }
    }

    /**
     * Configure buffering parameters
     * Call this before initialize() to customize buffering behavior
     *
     * @param initialBuffer - Number of chunks to buffer before starting playback (default: 3)
     * @param rebufferThreshold - Pause and rebuffer if queue drops to this (default: 1)
     * @param rebufferTarget - Resume after rebuffering to this level (default: 3)
     * @param maxBuffer - Maximum chunks to queue (default: 15)
     */
    @ReactMethod
    fun configureBuffering(
        initialBuffer: Int,
        rebufferThreshold: Int,
        rebufferTarget: Int,
        maxBuffer: Int,
        promise: Promise
    ) {
        try {
            // Validate parameters
            if (initialBuffer < 1 || rebufferThreshold < 0 || rebufferTarget <= rebufferThreshold || maxBuffer < rebufferTarget) {
                promise.reject("INVALID_PARAMS", "Invalid buffering parameters")
                return
            }

            initialBufferChunks = initialBuffer
            this.rebufferThreshold = rebufferThreshold
            this.rebufferTarget = rebufferTarget
            maxBufferChunks = maxBuffer

            Log.d(TAG, "Buffering configured: initial=$initialBuffer, rebuffer=$rebufferThreshold->$rebufferTarget, max=$maxBuffer")
            promise.resolve(true)
        } catch (e: Exception) {
            Log.e(TAG, "Failed to configure buffering", e)
            promise.reject("CONFIG_ERROR", "Failed to configure buffering: ${e.message}", e)
        }
    }

    /**
     * Enqueue audio data for playback.
     * Audio should be base64-encoded 16-bit PCM mono at 16kHz.
     */
    @ReactMethod
    fun playAudioChunk(base64Audio: String, promise: Promise) {
        // Quick check - no locks needed, just atomic reads
        if (audioTrackRef.get() == null) {
            promise.reject("NOT_INITIALIZED", "AudioTrack not initialized")
            return
        }

        if (!isPlaying.get()) {
            promise.reject("NOT_PLAYING", "Playback not started")
            return
        }

        try {
            // Decode base64 to bytes
            val audioBytes = Base64.decode(base64Audio, Base64.NO_WRAP)

            if (audioBytes.isEmpty()) {
                promise.resolve(true)
                return
            }

            // Check if queue is too full (prevent unbounded memory growth)
            if (audioQueue.size >= maxBufferChunks) {
                Log.w(TAG, "Audio queue full (${audioQueue.size} >= $maxBufferChunks), dropping oldest chunk")
                skippedFrames += (audioQueue.poll()?.size ?: 0) / 2
            }

            // Add to queue - playback thread will pick it up
            audioQueue.offer(audioBytes)
            totalChunksReceived++

            promise.resolve(true)
        } catch (e: Exception) {
            Log.e(TAG, "Failed to play audio chunk", e)
            promise.reject("PLAY_ERROR", "Failed to play audio chunk: ${e.message}", e)
        }
    }

    // Local diagnostic counters only. No call audio, transcripts or identifiers.
    @ReactMethod
    fun reportTiming(event: String, elapsedMs: Double) {
        if (event in listOf("reply", "interrupt", "recognition", "socket", "http",
                "routed", "stop", "empty", "superseded", "recovered", "failed") && elapsedMs in 0.0..30000.0) {
            Log.d("NibloftTiming", "$event ms=${elapsedMs.toInt()}")
        }
    }

    /**
     * Interrupt and clear all pending audio.
     * Used when the user interrupts the agent.
     */
    @ReactMethod
    fun interrupt(promise: Promise) {
        try {
            Log.d(TAG, "Interrupting playback")

            // Clear all queued audio
            audioQueue.clear()

            // Stop and flush AudioTrack - safe to access directly since we're not releasing
            val track = audioTrackRef.get()
            skippedFrames = 0
            if (track != null) {
                if (track.playState == AudioTrack.PLAYSTATE_PLAYING) track.pause()
                track.flush()
            }

            // Reset buffering state for next audio
            hasStartedPlaying.set(false)
            isBuffering.set(false)

            Log.d(TAG, "Playback interrupted and reset")
            promise.resolve(true)
        } catch (e: Exception) {
            Log.e(TAG, "Failed to interrupt playback", e)
            promise.reject("INTERRUPT_ERROR", "Failed to interrupt: ${e.message}", e)
        }
    }

    /**
     * Stop playback completely.
     * Should be called when the voice session ends.
     */
    @ReactMethod
    fun stopPlayback(promise: Promise) {
        try {
            Log.d(TAG, "Stopping playback")

            // Signal the playback thread to exit FIRST
            isPlaying.set(false)
            shouldExit.set(true)

            // Clear queue to help the thread exit faster (won't block on empty poll)
            audioQueue.clear()

            // Wait for playback thread to finish
            val thread = playbackThread
            if (thread != null && thread.isAlive) {
                Log.d(TAG, "Waiting for playback thread to exit...")
                thread.join(5000)  // Wait up to 5 seconds
                if (thread.isAlive) {
                    Log.w(TAG, "Playback thread did not exit in time")
                }
            }
            playbackThread = null

            // Stop AudioTrack - safe because thread has exited
            audioTrackRef.get()?.stop()
            hasStartedPlaying.set(false)

            Log.d(TAG, "Playback stopped")
            promise.resolve(true)
        } catch (e: Exception) {
            Log.e(TAG, "Failed to stop playback", e)
            promise.reject("STOP_ERROR", "Failed to stop playback: ${e.message}", e)
        }
    }

    /**
     * Release the AudioTrack and all resources.
     * Should be called when completely done with audio.
     */
    @ReactMethod
    fun release(promise: Promise) {
        try {
            Log.d(TAG, "Releasing AudioTrack")

            synchronized(releaseLock) {
                // CRITICAL: Set shouldExit BEFORE clearing the reference
                // This ensures the playback thread sees the exit signal before we clear the track
                isPlaying.set(false)
                shouldExit.set(true)

                // Clear queue to help thread exit
                audioQueue.clear()

                // Wait for playback thread to exit
                val thread = playbackThread
                if (thread != null && thread.isAlive) {
                    Log.d(TAG, "Waiting for playback thread to exit before release...")
                    thread.join(5000)
                    if (thread.isAlive) {
                        Log.w(TAG, "Playback thread did not exit in time")
                    }
                }
                playbackThread = null

                // Now safe to release - thread has exited
                val track = audioTrackRef.getAndSet(null)
                if (track != null) {
                    try {
                        track.stop()
                    } catch (e: IllegalStateException) {
                        Log.w(TAG, "AudioTrack already stopped")
                    }
                    track.release()
                }
            }

            Log.d(TAG, "AudioTrack released")
            promise.resolve(true)
        } catch (e: Exception) {
            Log.e(TAG, "Failed to release AudioTrack", e)
            promise.reject("RELEASE_ERROR", "Failed to release: ${e.message}", e)
        }
    }

    /**
     * Get current playback state including buffering info
     */
    @ReactMethod
    fun getState(promise: Promise) {
        val state = com.facebook.react.bridge.Arguments.createMap().apply {
            putBoolean("isInitialized", audioTrackRef.get() != null)
            putBoolean("isPlaying", isPlaying.get())
            putBoolean("isPaused", isPaused.get())
            putBoolean("hasStartedPlaying", hasStartedPlaying.get())
            putBoolean("isBuffering", isBuffering.get())
            putInt("queuedChunks", audioQueue.size)
            putInt("playedFrames", (audioTrackRef.get()?.playbackHeadPosition ?: 0) + skippedFrames)
            putInt("totalChunksReceived", totalChunksReceived)
            putInt("queueDepletionCount", queueDepletionCount)
            putInt("initialBufferChunks", initialBufferChunks)
            putInt("rebufferThreshold", rebufferThreshold)
            putInt("rebufferTarget", rebufferTarget)
        }
        promise.resolve(state)
    }

    companion object {
        private const val TAG = "SarvamAudioPlayback"
    }
}
