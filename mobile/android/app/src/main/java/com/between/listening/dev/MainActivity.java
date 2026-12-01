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
        @PluginMethod
        public void setPlaying(PluginCall call) {
            boolean playing = Boolean.TRUE.equals(call.getBoolean("playing", false));
            String title = call.getString("title", "句间 · 正在播放");
            Intent intent = new Intent(getContext(), MediaPlaybackService.class);
            if (playing) {
                intent.putExtra(MediaPlaybackService.EXTRA_TITLE, title);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    getContext().startForegroundService(intent);
                } else {
                    getContext().startService(intent);
                }
            } else {
                getContext().stopService(intent);
            }
            call.resolve();
        }
    }
}
