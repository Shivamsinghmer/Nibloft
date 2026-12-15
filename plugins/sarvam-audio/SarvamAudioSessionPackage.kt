package com.sarvamconvaisdk

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

/**
 * React Native package for Sarvam Audio modules.
 * This package is automatically registered via React Native autolinking.
 *
 * Includes:
 * - SarvamAudioSessionModule: Recording with AEC (echo cancellation)
 * - SarvamAudioPlaybackModule: High-quality native audio playback
 */
class SarvamAudioSessionPackage : ReactPackage {

    override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> {
        return listOf(
            SarvamAudioSessionModule(reactContext),
            SarvamAudioPlaybackModule(reactContext)
        )
    }

    override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> {
        return emptyList()
    }
}
