const { withDangerousMod } = require('expo/config-plugins')
const { readFile, writeFile } = require('node:fs/promises')
const { join } = require('node:path')

// SDK 0.0.42 reports queue length but not how much AudioTrack has played.
// Extend its existing read-only status payload at Android prebuild time.
// The app only reads frame counts, never microphone samples, for lip sync.
module.exports = (config) =>
  withDangerousMod(config, [
    'android',
    async (mod) => {
      const file = join(
        mod.modRequest.projectRoot,
        'node_modules/sarvam-conv-ai-sdk/android/src/main/java/com/sarvamconvaisdk/SarvamAudioPlaybackModule.kt',
      )
      let source = (await readFile(file, 'utf8')).replace(/\r\n/g, '\n')
      if (source.includes('putInt("playedFrames"')) return mod
      function patch(before, after) {
        if (!source.includes(before)) throw Error('Review Sarvam playback clock for the installed SDK')
        source = source.replace(before, after)
      }
      patch(
        '@Volatile private var totalChunksReceived = 0',
        '@Volatile private var totalChunksReceived = 0\n    @Volatile private var skippedFrames = 0',
      )
      patch(
        '                totalChunksReceived = 0',
        '                totalChunksReceived = 0\n                skippedFrames = 0',
      )
      patch('audioQueue.poll() // Remove oldest chunk', 'skippedFrames += (audioQueue.poll()?.size ?: 0) / 2')
      patch(
        'if (track != null && track.playState == AudioTrack.PLAYSTATE_PLAYING) {\n                track.pause()\n                track.flush()',
        'skippedFrames = 0\n            if (track != null) {\n                if (track.playState == AudioTrack.PLAYSTATE_PLAYING) track.pause()\n                track.flush()',
      )
      patch(
        'putInt("queuedChunks", audioQueue.size)',
        'putInt("queuedChunks", audioQueue.size)\n            putInt("playedFrames", (audioTrackRef.get()?.playbackHeadPosition ?: 0) + skippedFrames)',
      )
      await writeFile(file, source)
      return mod
    },
  ])
