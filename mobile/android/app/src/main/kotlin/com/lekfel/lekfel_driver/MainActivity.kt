package com.lekfel.lekfel_driver

import android.content.ContentValues
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import java.io.File
import java.io.FileOutputStream

class MainActivity : FlutterActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)

        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "com.tarifpay/qr_export")
            .setMethodCallHandler { call, result ->
                when (call.method) {
                    "saveQrPng" -> {
                        val bytes = call.argument<ByteArray>("bytes")
                        val filename = call.argument<String>("filename") ?: "TarifPay_QR.png"
                        if (bytes == null || bytes.isEmpty()) {
                            result.error("INVALID_BYTES", "QR image data is empty", null)
                            return@setMethodCallHandler
                        }
                        try {
                            val saved = savePngToPictures(bytes, filename)
                            result.success(saved.displayPath)
                        } catch (e: Exception) {
                            result.error("SAVE_FAILED", e.message ?: "Could not save QR", null)
                        }
                    }

                    "shareQrPng" -> {
                        val bytes = call.argument<ByteArray>("bytes")
                        val filename = call.argument<String>("filename") ?: "TarifPay_QR.png"
                        val text = call.argument<String>("text") ?: ""
                        if (bytes == null || bytes.isEmpty()) {
                            result.error("INVALID_BYTES", "QR image data is empty", null)
                            return@setMethodCallHandler
                        }
                        try {
                            val saved = savePngToPictures(bytes, filename)
                            val shareIntent = if (saved.contentUri != null) {
                                Intent(Intent.ACTION_SEND).apply {
                                    type = "image/png"
                                    putExtra(Intent.EXTRA_STREAM, saved.contentUri)
                                    if (text.isNotEmpty()) putExtra(Intent.EXTRA_TEXT, text)
                                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                                }
                            } else {
                                Intent(Intent.ACTION_SEND).apply {
                                    type = "text/plain"
                                    putExtra(Intent.EXTRA_TEXT, text)
                                }
                            }
                            startActivity(Intent.createChooser(shareIntent, "Share TarifPay QR"))
                            result.success(true)
                        } catch (e: Exception) {
                            result.error("SHARE_FAILED", e.message ?: "Could not share QR", null)
                        }
                    }

                    else -> result.notImplemented()
                }
            }
    }

    private data class SavedImage(val displayPath: String, val contentUri: Uri?)

    private fun savePngToPictures(bytes: ByteArray, filename: String): SavedImage {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val values = ContentValues().apply {
                put(MediaStore.Images.Media.DISPLAY_NAME, filename)
                put(MediaStore.Images.Media.MIME_TYPE, "image/png")
                put(
                    MediaStore.Images.Media.RELATIVE_PATH,
                    "${Environment.DIRECTORY_PICTURES}/TarifPay",
                )
                put(MediaStore.Images.Media.IS_PENDING, 1)
            }
            val resolver = applicationContext.contentResolver
            val uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
                ?: throw IllegalStateException("MediaStore insert failed")
            resolver.openOutputStream(uri)?.use { out ->
                out.write(bytes)
                out.flush()
            } ?: throw IllegalStateException("Failed to open output stream")

            values.clear()
            values.put(MediaStore.Images.Media.IS_PENDING, 0)
            resolver.update(uri, values, null, null)
            return SavedImage("Pictures/TarifPay/$filename", uri)
        }

        val picturesDir = getExternalFilesDir(Environment.DIRECTORY_PICTURES) ?: filesDir
        val outDir = File(picturesDir, "TarifPay").apply { mkdirs() }
        val outFile = File(outDir, filename)
        FileOutputStream(outFile).use { out ->
            out.write(bytes)
            out.flush()
        }
        return SavedImage(outFile.absolutePath, null)
    }
}
