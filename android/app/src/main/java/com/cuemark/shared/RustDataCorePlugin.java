package com.cuemark.shared;

import android.app.ActivityManager;
import android.content.Context;
import android.net.Uri;
import android.os.Debug;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.util.Base64;
import android.webkit.WebView;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONObject;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Set;
import java.util.WeakHashMap;
import java.util.zip.GZIPInputStream;
import java.util.zip.GZIPOutputStream;

/** Optional JNI-backed bounded cache. IndexedDB remains the durable database. */
@CapacitorPlugin(name = "RustDataCore")
public final class RustDataCorePlugin extends Plugin {
    private static final String TAG = "CueMarkRustDataCore";
    private static final String DIRECT_BRIDGE_NAME = "RustDataCoreDirect";
    private static final int DIRECT_MAX_FRAME_BYTES = 4 * 1024 * 1024 + 5;
    private static final Set<WebView> DIRECT_WEBVIEWS = Collections.newSetFromMap(new WeakHashMap<>());
    private static final Handler MAIN_HANDLER = new Handler(Looper.getMainLooper());
    private static final boolean AVAILABLE = loadLibrary();
    private static final ExecutorService EXECUTOR = Executors.newSingleThreadExecutor(r -> {
        Thread thread = new Thread(r, "CueMark-RustDataCore");
        thread.setDaemon(true);
        return thread;
    });

    private static boolean loadLibrary() {
        try { System.loadLibrary("cuemark_data_core"); return true; }
        catch (UnsatisfiedLinkError | SecurityException error) {
            Log.w(TAG, "Native data cache unavailable; IndexedDB fallback remains active", new Exception(error));
            return false;
        }
    }

    private static native long nativeSetBudget(long bytes);
    private static native boolean nativePutDetail(String key, String revision, String json);
    private static native String nativeGetDetail(String key, String revision);
    private static native String nativePutDetailBatch(String rowsJson);
    private static native String nativeGetDetailBatch(String rowsJson);
    private static native byte[] nativePutDetailBatchDirect(byte[] rowsJson);
    private static native byte[] nativeGetDetailBatchDirect(byte[] rowsJson);
    private static native String nativeRemoveDetailBatch(String keysJson);
    private static native String nativeSanitizeTransferRecord(String json);
    private static native String nativePlanTransferPatches(String json);
    private static native boolean nativeRemoveDetail(String key);
    private static native void nativeClear();
    private static native String nativeStats();

    @Override
    public void load() {
        super.load();
        if (!AVAILABLE || getBridge() == null) return;
        WebView webView = getBridge().getWebView();
        if (webView == null || !WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)
                || !WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_ARRAY_BUFFER)) return;
        synchronized (DIRECT_WEBVIEWS) {
            if (DIRECT_WEBVIEWS.contains(webView)) return;
            try {
                WebViewCompat.addWebMessageListener(webView, DIRECT_BRIDGE_NAME,
                        Collections.singleton("https://localhost"), (view, message, origin, isMainFrame, reply) -> {
                            if (!isMainFrame || !isTrustedAppOrigin(origin) || message.getType() != WebMessageCompat.TYPE_ARRAY_BUFFER) return;
                            handleDirectBatch(message.getArrayBuffer(), reply);
                        });
                DIRECT_WEBVIEWS.add(webView);
                Log.i(TAG, "Experimental binary Rust transport installed for https://localhost");
            } catch (RuntimeException error) {
                Log.w(TAG, "Experimental binary Rust transport unavailable; Capacitor remains active", error);
            }
        }
    }

    private static boolean isTrustedAppOrigin(Uri origin) {
        return origin != null && "https".equalsIgnoreCase(origin.getScheme())
                && "localhost".equalsIgnoreCase(origin.getHost()) && (origin.getPort() == -1 || origin.getPort() == 443);
    }

    private static byte[] inflateDirectBatch(byte[] compressed) throws Exception {
        try (InputStream input = new GZIPInputStream(new ByteArrayInputStream(compressed)); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192]; int count;
            while ((count = input.read(buffer)) != -1) {
                if (output.size() + count > 4 * 1024 * 1024) throw new IllegalArgumentException("Inflated direct Rust batch exceeds 4 MiB");
                output.write(buffer, 0, count);
            }
            return output.toByteArray();
        }
    }

    private static byte[] deflateDirectBatch(byte[] value) throws Exception {
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        try (GZIPOutputStream gzip = new GZIPOutputStream(output)) { gzip.write(value); }
        return output.toByteArray();
    }

    /** Binary frame: uint32 request id, uint8 operation (1=put, 2=get, 3=gzip put, 4=gzip response), UTF-8 JSON body. */
    private static void handleDirectBatch(byte[] frame, JavaScriptReplyProxy reply) {
        if (frame == null || frame.length < 5 || frame.length > DIRECT_MAX_FRAME_BYTES) return;
        ByteBuffer request = ByteBuffer.wrap(frame).order(ByteOrder.LITTLE_ENDIAN);
        int requestId = request.getInt();
        byte operation = request.get();
        if (operation < 1 || operation > 4) return;
        byte[] body = new byte[frame.length - 5];
        request.get(body);
        EXECUTOR.execute(() -> {
            long started = System.nanoTime();
            byte[] resultBytes;
            boolean compressedResponse = false;
            try {
                if (operation == 1 || operation == 3) {
                    resultBytes = nativePutDetailBatchDirect(operation == 3 ? inflateDirectBatch(body) : body);
                } else {
                    resultBytes = nativeGetDetailBatchDirect(body);
                    if (operation == 4 && resultBytes != null && resultBytes.length > 512 * 1024) {
                        byte[] compressed = deflateDirectBatch(resultBytes);
                        if (compressed.length < resultBytes.length * 0.8) { resultBytes = compressed; compressedResponse = true; }
                    }
                }
                if (resultBytes == null) resultBytes = "{\"error\":\"Direct Rust batch operation is unavailable\"}".getBytes(StandardCharsets.UTF_8);
            } catch (Throwable error) {
                try { resultBytes = new JSONObject().put("error", error.getMessage() == null ? "Rust batch operation failed" : error.getMessage()).toString().getBytes(StandardCharsets.UTF_8); }
                catch (Exception ignored) { resultBytes = "{\"error\":\"Rust batch operation failed\"}".getBytes(StandardCharsets.UTF_8); }
            }
            double nativeMs = (System.nanoTime() - started) / 1_000_000.0;
            if (resultBytes.length > 4 * 1024 * 1024) resultBytes = "{\"error\":\"Rust batch response exceeds 4 MiB\"}".getBytes(StandardCharsets.UTF_8);
            ByteBuffer response = ByteBuffer.allocate(12 + resultBytes.length).order(ByteOrder.LITTLE_ENDIAN);
            response.putInt(compressedResponse ? requestId | 0x80000000 : requestId).putDouble(nativeMs).put(resultBytes);
            byte[] responseBytes = response.array();
            MAIN_HANDLER.post(() -> {
                try { reply.postMessage(responseBytes); }
                catch (RuntimeException error) { Log.w(TAG, "Could not return experimental Rust batch response", error); }
            });
        });
    }

    private static String inflateBatch(String encoded) throws Exception {
        if (encoded == null || encoded.length() > 6 * 1024 * 1024) throw new IllegalArgumentException("Compressed Rust batch is missing or too large");
        byte[] compressed = Base64.decode(encoded, Base64.DEFAULT);
        try (InputStream input = new GZIPInputStream(new ByteArrayInputStream(compressed)); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192]; int count;
            while ((count = input.read(buffer)) != -1) {
                if (output.size() + count > 4 * 1024 * 1024) throw new IllegalArgumentException("Inflated Rust batch exceeds 4 MiB");
                output.write(buffer, 0, count);
            }
            return output.toString("UTF-8");
        }
    }

    private static String deflateBatch(String value) throws Exception {
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        try (GZIPOutputStream gzip = new GZIPOutputStream(output)) { gzip.write(value.getBytes(java.nio.charset.StandardCharsets.UTF_8)); }
        return Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP);
    }

    private static JSObject batchResponse(String results, double nativeMs) throws Exception {
        JSObject response = new JSObject().put("available", true).put("nativeMs", nativeMs);
        // Tiny result arrays (including write success flags) cost more to gzip
        // and decode than they save over the Capacitor bridge.
        if (results.length() > 512 * 1024) response.put("resultsGzip", deflateBatch(results));
        else response.put("results", results);
        return response;
    }

    /** Drop disposable native detail payloads when Android reports memory pressure. */
    public static void trimCacheForMemoryPressure() {
        if (!AVAILABLE) return;
        EXECUTOR.execute(() -> {
            try { nativeClear(); }
            catch (Throwable error) { Log.w(TAG, "Could not trim Rust detail cache", error); }
        });
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        call.resolve(new JSObject().put("available", AVAILABLE));
    }

    @PluginMethod
    public void configure(PluginCall call) {
        if (!AVAILABLE) { call.resolve(new JSObject().put("available", false).put("budgetBytes", 0)); return; }
        String mode = call.getString("mode");
        ActivityManager manager = (ActivityManager) getContext().getSystemService(Context.ACTIVITY_SERVICE);
        long memoryClass = manager == null ? 128L : Math.max(64, manager.getMemoryClass());
        long auto = Math.max(1024L * 1024L, Math.min(8L * 1024L * 1024L, memoryClass * 1024L * 1024L / 64L));
        long budget = "off".equals(mode) ? 0L : "minimum".equals(mode) ? 1024L * 1024L : "low".equals(mode) ? 3L * 1024L * 1024L : auto;
        EXECUTOR.execute(() -> {
            try { call.resolve(new JSObject().put("available", true).put("budgetBytes", nativeSetBudget(budget))); }
            catch (Throwable error) { call.reject("Could not configure the Rust detail cache", new Exception(error)); }
        });
    }

    @PluginMethod
    public void putDetail(PluginCall call) {
        String key = call.getString("key"), revision = call.getString("revision"), json = call.getString("json");
        if (key == null || revision == null || json == null) { call.reject("Detail cache requires key, revision, and JSON"); return; }
        if (!AVAILABLE) { call.resolve(new JSObject().put("available", false).put("cached", false)); return; }
        if (key.length() > 512 || revision.length() > 256 || json.length() > 4 * 1024 * 1024) {
            call.resolve(new JSObject().put("available", true).put("cached", false).put("reason", "record-too-large")); return;
        }
        EXECUTOR.execute(() -> {
            try { call.resolve(new JSObject().put("available", true).put("cached", nativePutDetail(key, revision, json))); }
            catch (Throwable error) { call.reject("Could not cache detail record in Rust", new Exception(error)); }
        });
    }

    @PluginMethod
    public void getDetail(PluginCall call) {
        String key = call.getString("key"), revision = call.getString("revision");
        if (key == null || revision == null) { call.reject("Detail cache requires key and revision"); return; }
        if (!AVAILABLE) { call.resolve(new JSObject().put("available", false).put("hit", false)); return; }
        EXECUTOR.execute(() -> {
            try {
                String json = nativeGetDetail(key, revision);
                JSObject result = new JSObject().put("available", true).put("hit", json != null);
                if (json != null) result.put("json", json);
                call.resolve(result);
            } catch (Throwable error) { call.reject("Could not read Rust detail cache", new Exception(error)); }
        });
    }

    @PluginMethod
    public void putDetailBatch(PluginCall call) {
        String rows = call.getString("rows"), rowsGzip = call.getString("rowsGzip");
        if ((rows == null && rowsGzip == null) || (rows != null && rows.length() > 4 * 1024 * 1024) || (rowsGzip != null && rowsGzip.length() > 6 * 1024 * 1024)) { call.reject("Rust detail cache batch is missing or too large"); return; }
        if (!AVAILABLE) { call.resolve(new JSObject().put("available", false)); return; }
        final String rowsInput = rows;
        EXECUTOR.execute(() -> {
            try {
                String nativeRows = rowsInput == null ? inflateBatch(rowsGzip) : rowsInput;
                long started = System.nanoTime();
                String results = nativePutDetailBatch(nativeRows);
                double nativeMs = (System.nanoTime() - started) / 1_000_000.0;
                call.resolve(batchResponse(results, nativeMs));
            }
            catch (Throwable error) { call.reject("Could not cache detail batch in Rust", new Exception(error)); }
        });
    }

    @PluginMethod
    public void getDetailBatch(PluginCall call) {
        String rows = call.getString("rows");
        if (rows == null || rows.length() > 4 * 1024 * 1024) { call.reject("Rust detail cache batch is missing or too large"); return; }
        if (!AVAILABLE) { call.resolve(new JSObject().put("available", false)); return; }
        EXECUTOR.execute(() -> {
            try {
                long started = System.nanoTime();
                String results = nativeGetDetailBatch(rows);
                double nativeMs = (System.nanoTime() - started) / 1_000_000.0;
                call.resolve(batchResponse(results, nativeMs));
            }
            catch (Throwable error) { call.reject("Could not read detail batch from Rust", new Exception(error)); }
        });
    }

    @PluginMethod
    public void removeDetailBatch(PluginCall call) {
        String keys = call.getString("keys");
        if (keys == null || keys.length() > 4 * 1024 * 1024) { call.reject("Rust detail cache key batch is missing or too large"); return; }
        if (!AVAILABLE) { call.resolve(new JSObject().put("available", false)); return; }
        EXECUTOR.execute(() -> {
            try { call.resolve(new JSObject().put("available", true).put("results", nativeRemoveDetailBatch(keys))); }
            catch (Throwable error) { call.reject("Could not remove detail batch from Rust", new Exception(error)); }
        });
    }

    @PluginMethod
    public void sanitizeTransferRecord(PluginCall call) {
        String json = call.getString("json");
        if (json == null) { call.reject("Transfer record JSON is required"); return; }
        if (!AVAILABLE) { call.resolve(new JSObject().put("available", false)); return; }
        if (json.length() > 1024 * 1024) { call.resolve(new JSObject().put("available", true).put("processed", false)); return; }
        EXECUTOR.execute(() -> {
            try {
                String cleaned = nativeSanitizeTransferRecord(json);
                JSObject result = new JSObject().put("available", true).put("processed", cleaned != null);
                if (cleaned != null) result.put("json", cleaned);
                call.resolve(result);
            } catch (Throwable error) { call.reject("Could not sanitize transfer record in Rust", new Exception(error)); }
        });
    }

    @PluginMethod
    public void planTransferPatches(PluginCall call) {
        String json = call.getString("json");
        if (json == null) { call.reject("Transfer patch plan JSON is required"); return; }
        if (!AVAILABLE) { call.resolve(new JSObject().put("available", false)); return; }
        if (json.length() > 1024 * 1024) { call.resolve(new JSObject().put("available", true).put("processed", false)); return; }
        EXECUTOR.execute(() -> {
            try {
                String patches = nativePlanTransferPatches(json);
                JSObject result = new JSObject().put("available", true).put("processed", patches != null);
                if (patches != null) result.put("json", patches);
                call.resolve(result);
            } catch (Throwable error) { call.reject("Could not plan transfer restore patches in Rust", new Exception(error)); }
        });
    }

    @PluginMethod
    public void removeDetail(PluginCall call) {
        String key = call.getString("key");
        if (key == null) { call.reject("Detail cache requires key"); return; }
        if (!AVAILABLE) { call.resolve(new JSObject().put("available", false).put("removed", false)); return; }
        EXECUTOR.execute(() -> {
            try { call.resolve(new JSObject().put("available", true).put("removed", nativeRemoveDetail(key))); }
            catch (Throwable error) { call.reject("Could not remove Rust detail cache entry", new Exception(error)); }
        });
    }

    @PluginMethod
    public void clear(PluginCall call) {
        if (!AVAILABLE) { call.resolve(new JSObject().put("available", false)); return; }
        EXECUTOR.execute(() -> {
            try { nativeClear(); call.resolve(new JSObject().put("available", true)); }
            catch (Throwable error) { call.reject("Could not clear Rust detail cache", new Exception(error)); }
        });
    }

    @PluginMethod
    public void stats(PluginCall call) {
        if (!AVAILABLE) { call.resolve(new JSObject().put("available", false)); return; }
        EXECUTOR.execute(() -> {
            try {
                JSONObject stats = new JSONObject(nativeStats());
                JSObject result = new JSObject();
                for (String key : new String[]{"budgetBytes", "usedBytes", "entries", "hits", "misses", "evictions", "rejectedOversize"}) result.put(key, stats.optLong(key));
                call.resolve(result.put("available", true));
            } catch (Throwable error) { call.reject("Could not read Rust cache statistics", new Exception(error)); }
        });
    }

    @PluginMethod
    public void memoryStats(PluginCall call) {
        Debug.MemoryInfo info = new Debug.MemoryInfo();
        Debug.getMemoryInfo(info);
        call.resolve(new JSObject()
            .put("pssKb", info.getTotalPss())
            .put("privateDirtyKb", info.getTotalPrivateDirty())
            .put("nativeHeapKb", android.os.Debug.getNativeHeapAllocatedSize() / 1024L));
    }
}
