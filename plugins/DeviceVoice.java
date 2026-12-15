package app.nibloft.companion;

import android.content.Context;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import java.io.File;
import java.util.Locale;

// File synthesis lets the same pitch effects and lip-sync engine process every language.
// All state changes run on the main looper, including late callbacks from the TTS service.
public final class DeviceVoice {
    public interface Result { void complete(File file); }
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Result result;
    private final Runnable timeout = this::cancel;
    private TextToSpeech engine;
    private File output;
    private boolean finished;

    public DeviceVoice(Result result) { this.result = result; }

    public void start(Context context, String tag, String text, int who) {
        if (finished) return;
        try {
            if (who < 0 || who > 2 || text.isEmpty() || text.length() > 3000) {
                cancel();
                return;
            }
            output = File.createTempFile("nibloft-voice-", ".wav", context.getCacheDir());
            main.postDelayed(timeout, 9000);
            engine = new TextToSpeech(context, status -> main.post(() -> {
                if (finished) return;
                if (status != TextToSpeech.SUCCESS) { cancel(); return; }
                try { render(Locale.forLanguageTag(tag), text, who); }
                catch (RuntimeException err) { cancel(); }
            }));
        } catch (Exception err) { cancel(); }
    }

    private void render(Locale locale, String text, int who) {
        if (locale.getLanguage().isEmpty() || engine.setLanguage(locale) < 0) {
            cancel();
            return;
        }
        Voice selected = engine.getVoice();
        if (selected == null || selected.isNetworkConnectionRequired()
                || !selected.getLocale().getLanguage().equals(locale.getLanguage())) {
            cancel();
            return;
        }
        engine.setSpeechRate(new float[]{1.06f, .97f, .87f}[who]);
        engine.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            public void onStart(String id) {}
            public void onDone(String id) { main.post(() -> finish(true)); }
            public void onError(String id) { main.post(DeviceVoice.this::cancel); }
        });
        if (engine.synthesizeToFile(text, new Bundle(), output, "reply") != TextToSpeech.SUCCESS) cancel();
    }

    public void cancel() { finish(false); }
    private void finish(boolean success) {
        if (finished) return;
        finished = true;
        main.removeCallbacks(timeout);
        if (engine != null) {
            engine.stop();
            engine.shutdown();
            engine = null;
        }
        if (success && output != null && output.length() > 44 && output.length() < 8000000) {
            result.complete(output);
        } else {
            if (output != null) output.delete();
            result.complete(null);
        }
    }
}
