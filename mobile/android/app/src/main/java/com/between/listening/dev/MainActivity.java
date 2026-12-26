package com.between.listening.dev;

import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(BackgroundAudioPlugin.class);
        super.onCreate(savedInstanceState);
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().getSettings().setMediaPlaybackRequiresUserGesture(false);
        }
    }

    @CapacitorPlugin(name = "BackgroundAudio")
    public static class BackgroundAudioPlugin extends Plugin {
        private boolean serviceActive = false;
        private String lastTitle = "";

        @PluginMethod
        public void setPlaying(PluginCall call) {
            boolean playing = Boolean.TRUE.equals(call.getBoolean("playing", false));
            String title = call.getString("title", "句间 · 正在播放");
            if (title == null || title.isEmpty()) {
                title = "句间 · 正在播放";
            }
            if (playing == serviceActive && (!playing || title.equals(lastTitle))) {
                call.resolve();
                return;
            }
            Intent intent = new Intent(getContext(), MediaPlaybackService.class);
            try {
                if (playing) {
                    intent.putExtra(MediaPlaybackService.EXTRA_TITLE, title);
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        getContext().startForegroundService(intent);
                    } else {
                        getContext().startService(intent);
                    }
                    serviceActive = true;
                    lastTitle = title;
                } else {
                    getContext().stopService(intent);
                    serviceActive = false;
                    lastTitle = "";
                }
            } catch (RuntimeException ignored) {
                // Android 12+ may reject foreground service starts while backgrounded.
                serviceActive = false;
            }
            call.resolve();
        }
    }
}
