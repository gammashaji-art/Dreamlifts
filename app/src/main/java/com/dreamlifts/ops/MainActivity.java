package com.dreamlifts.ops;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.Manifest;
import android.content.pm.PackageManager;
import android.content.pm.PackageManager.NameNotFoundException;
import android.util.Base64;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebResourceError;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** Opens DreamLifts Ops (your website + Firebase database) full screen, with GPS, file saving and WhatsApp sharing. */
public class MainActivity extends Activity {
    private WebView web;
    private String geoOrigin;
    private GeolocationPermissions.Callback geoCallback;
    private static final int REQ_LOC = 7, REQ_FILE = 8;
    private ValueCallback<Uri[]> fileCallback;
    private long stoppedAt = 0;
    private boolean keepPage = false;   // true while the phone's file picker or a permission prompt is open
    private static final long FRESH_AFTER_MS = 8000;
    private static final String HOME = BuildConfig.APP_URL;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        web = new WebView(this);
        web.setBackgroundColor(0xFF073B3F);
        paintBars(0xFF073B3F);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        // With no signal, open the copy saved on the phone (records then come from the offline database cache)
        s.setCacheMode(online() ? WebSettings.LOAD_DEFAULT : WebSettings.LOAD_CACHE_ELSE_NETWORK);
        s.setGeolocationEnabled(true);
        // Lets "Use my current location" ask Android for GPS permission the first time
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                if (Build.VERSION.SDK_INT < 23 || checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                    callback.invoke(origin, true, false);
                } else {
                    geoOrigin = origin; geoCallback = callback; keepPage = true;
                    requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, REQ_LOC);
                }
            }
            // Lets "Load data file" (backup restore) open the phone's file picker
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = cb; keepPage = true;
                try { startActivityForResult(params.createIntent(), REQ_FILE); }
                catch (Exception e) { fileCallback = null; return false; }
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "AndroidBridge");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if ("file".equals(u.getScheme())) return false;
                // Stay inside the app for DreamLifts pages and the Google login pages it uses
                String host = u.getHost() == null ? "" : u.getHost();
                if (host.equals(Uri.parse(HOME).getHost()) || host.endsWith(".firebaseapp.com") || host.endsWith(".web.app")) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true;
            }
            // No internet on first open: show a simple retry page instead of Android's error screen
            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                if (req.isForMainFrame()) view.loadUrl("file:///android_asset/offline.html");
            }
        });
        setContentView(web);
        web.loadUrl(HOME);   // every start from closed is a fresh load
    }

    @Override
    protected void onStop() { super.onStop(); stoppedAt = System.currentTimeMillis(); }

    /** Tapping the app icon (or switching back) after being away opens the app fresh, with the quick opening screen. */
    @Override
    protected void onRestart() {
        super.onRestart();
        long away = stoppedAt == 0 ? 0 : System.currentTimeMillis() - stoppedAt;
        stoppedAt = 0;
        if (keepPage) { keepPage = false; return; }
        if (away >= FRESH_AFTER_MS) {
            // never throw away something the person is half way through typing
            web.evaluateJavascript("(function(){try{if(window.__dlDirty&&window.__dlDirty())return 'keep';sessionStorage.setItem('dl_resume','1')}catch(e){}return 'go'})()", v -> {
                if (v != null && v.contains("keep")) return;
                retry();
            });
        }
    }

    private boolean isNight() {
        return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    /** Colours the status and navigation bars and picks dark or light icons to suit the colour. */
    private void paintBars(int c) {
        getWindow().setStatusBarColor(c);
        getWindow().setNavigationBarColor(c);
        double lum = (0.299 * android.graphics.Color.red(c) + 0.587 * android.graphics.Color.green(c) + 0.114 * android.graphics.Color.blue(c)) / 255.0;
        boolean lightBg = lum > 0.6;
        int f = getWindow().getDecorView().getSystemUiVisibility();
        if (Build.VERSION.SDK_INT >= 23) f = lightBg ? (f | android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR) : (f & ~android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
        if (Build.VERSION.SDK_INT >= 26) f = lightBg ? (f | android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR) : (f & ~android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        getWindow().getDecorView().setSystemUiVisibility(f);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        if (code == REQ_FILE && fileCallback != null) {
            fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            fileCallback = null;
            return;
        }
        super.onActivityResult(code, result, data);
    }

    private boolean online() {
        try {
            android.net.ConnectivityManager cm = (android.net.ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
            android.net.NetworkInfo ni = cm.getActiveNetworkInfo();
            return ni != null && ni.isConnected();
        } catch (Exception e) { return true; }
    }

    /** Called by the offline page's "Try again" button. */
    void retry() { runOnUiThread(() -> { web.getSettings().setCacheMode(online() ? WebSettings.LOAD_DEFAULT : WebSettings.LOAD_CACHE_ELSE_NETWORK); web.loadUrl(HOME); }); }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        if (code == REQ_LOC && geoCallback != null) {
            boolean ok = false;
            for (int r : results) if (r == PackageManager.PERMISSION_GRANTED) ok = true;
            geoCallback.invoke(geoOrigin, ok, false);
            geoCallback = null; keepPage = false;
        }
    }

    @Override
    public void onBackPressed() { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); }

    /** Lets the page save invoices and CSV exports into Downloads, and share invoice images to WhatsApp. */
    class Bridge {
        @JavascriptInterface
        public void retry() { MainActivity.this.retry(); }

        /** True when the phone is in dark mode, so the opening screen can open black or white to match. */
        @JavascriptInterface
        public boolean isDark() { return isNight(); }

        /** Colours the phone's status bar and navigation bar to match the app's theme (hex like #0a1a3f). */
        @JavascriptInterface
        public void setBars(final String hex) {
            runOnUiThread(() -> {
                try {
                    paintBars(android.graphics.Color.parseColor(hex));
                } catch (Exception ignored) { }
            });
        }

        @JavascriptInterface
        public void saveFile(String filename, String data) {
            write(filename, data.getBytes(StandardCharsets.UTF_8), true);
        }

        @JavascriptInterface
        public void saveBase64(String filename, String b64) {
            write(filename, Base64.decode(b64, Base64.DEFAULT), true);
        }

        /** Opens WhatsApp (or WhatsApp Business) with the invoice image attached and the message filled in. */
        @JavascriptInterface
        public void shareImage(String b64, String filename, String phoneDigits, String text) {
            shareFile("image/png", "Image", b64, filename, phoneDigits, text);
        }

        /** Same, for a PDF (customer statements). */
        @JavascriptInterface
        public void sharePdf(String b64, String filename, String phoneDigits, String text) {
            shareFile("application/pdf", "PDF", b64, filename, phoneDigits, text);
        }

        private void shareFile(String mime, String what, String b64, String filename, String phoneDigits, String text) {
            Uri uri = write(filename, Base64.decode(b64, Base64.DEFAULT), false);
            if (uri == null) { toast(what + " saved. Open WhatsApp and attach it from Downloads/DreamLifts."); return; }
            Intent i = new Intent(Intent.ACTION_SEND);
            i.setType(mime);
            i.putExtra(Intent.EXTRA_STREAM, uri);
            i.putExtra(Intent.EXTRA_TEXT, text);
            if (phoneDigits != null && !phoneDigits.isEmpty()) i.putExtra("jid", phoneDigits + "@s.whatsapp.net");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            boolean wa = installed("com.whatsapp"), biz = installed("com.whatsapp.w4b");
            runOnUiThread(() -> {
                try {
                    if (wa ^ biz) { i.setPackage(wa ? "com.whatsapp" : "com.whatsapp.w4b"); startActivity(i); }
                    else startActivity(Intent.createChooser(i, "Send"));
                } catch (Exception e) {
                    startActivity(Intent.createChooser(i, "Send"));
                }
            });
        }

        private boolean installed(String pkg) {
            try { getPackageManager().getPackageInfo(pkg, 0); return true; } catch (NameNotFoundException e) { return false; }
        }

        /** Writes into Downloads/DreamLifts. Returns a shareable content Uri on Android 10+, else null. */
        private Uri write(String filename, byte[] bytes, boolean announce) {
            String safe = filename.replaceAll("[^A-Za-z0-9._-]", "_");
            String mime = safe.endsWith(".csv") ? "text/csv" : safe.endsWith(".html") ? "text/html" : safe.endsWith(".png") ? "image/png" : safe.endsWith(".json") ? "application/json" : safe.endsWith(".pdf") ? "application/pdf" : "text/plain";
            try {
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.Downloads.DISPLAY_NAME, safe);
                    v.put(MediaStore.Downloads.MIME_TYPE, mime);
                    v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/DreamLifts");
                    Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                    try (OutputStream os = getContentResolver().openOutputStream(uri)) { os.write(bytes); }
                    if (announce) toast("Saved to Downloads/DreamLifts/" + safe);
                    return uri;
                } else {
                    File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                    File f = new File(dir, safe);
                    try (FileOutputStream os = new FileOutputStream(f)) { os.write(bytes); }
                    if (announce) toast("Saved to " + f.getAbsolutePath());
                    return null;
                }
            } catch (Exception e) {
                toast("Couldn't save the file: " + e.getMessage());
                return null;
            }
        }
        private void toast(final String msg) { runOnUiThread(() -> Toast.makeText(MainActivity.this, msg, Toast.LENGTH_LONG).show()); }
    }
}
