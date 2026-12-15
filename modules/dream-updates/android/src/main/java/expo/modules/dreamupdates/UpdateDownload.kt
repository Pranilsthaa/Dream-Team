package expo.modules.dreamupdates

import android.app.DownloadManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import java.io.File
import java.security.DigestInputStream
import java.security.MessageDigest

private const val NOTIFICATION = 7041
private const val CHANNEL = "app-updates"

class UpdateDownload(private val ctx: Context) {
  private val prefs = ctx.getSharedPreferences("app-update", Context.MODE_PRIVATE)
  private val manager = ctx.getSystemService(DownloadManager::class.java)
  val id get() = prefs.getLong("id", -1)
  val version get() = prefs.getString("version", null)
  val digest get() = prefs.getString("digest", null)
  val apk get() = File(ctx.cacheDir, "updates/Dream-Team.apk")

  fun start(version: String, digest: String, size: Int) {
    require(version.matches(Regex("""\d+\.\d+\.\d+""")))
    require(digest.matches(Regex("[0-9a-f]{64}")))
    clear()
    val url = "https://github.com/Pranilsthaa/Dream-Team/releases/download/v$version/Dream-Team-v$version.apk"
    val request = DownloadManager.Request(Uri.parse(url))
      .setTitle("Dream-Team v$version")
      .setDestinationInExternalFilesDir(ctx, null, "updates/$version.bin")
      .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
    val downloadId = manager.enqueue(request)
    prefs.edit().putLong("id", downloadId).putString("version", version)
      .putString("digest", digest).putInt("size", size).commit()
  }

  fun clear() {
    if (id != -1L) manager.remove(id)
    prefs.edit().clear().commit()
    apk.delete()
    dismissNotification()
  }

  fun dismissNotification() {
    ctx.getSystemService(NotificationManager::class.java).cancel(NOTIFICATION)
  }

  fun status(): Map<String, Any>? {
    val version = version ?: return null
    val digest = digest ?: return null
    var state = "failed"
    var percent = 0L
    manager.query(DownloadManager.Query().setFilterById(id))?.use { cursor ->
      if (cursor.moveToFirst()) {
        fun column(name: String) = cursor.getLong(cursor.getColumnIndexOrThrow(name))
        state = when (column(DownloadManager.COLUMN_STATUS).toInt()) {
          DownloadManager.STATUS_SUCCESSFUL -> "ready"
          DownloadManager.STATUS_FAILED -> "failed"
          DownloadManager.STATUS_PAUSED -> "paused"
          else -> "downloading"
        }
        val total = column(DownloadManager.COLUMN_TOTAL_SIZE_BYTES)
        if (total > 0) percent = column(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR) * 100 / total
      }
    }
    return mapOf("state" to state, "percent" to percent.toInt(), "version" to version,
      "digest" to digest, "size" to prefs.getInt("size", 0))
  }

  fun copyToCache(hash: MessageDigest) {
    val uri = requireNotNull(manager.getUriForDownloadedFile(id))
    apk.parentFile!!.mkdirs()
    DigestInputStream(requireNotNull(ctx.contentResolver.openInputStream(uri)), hash).use { input ->
      apk.outputStream().use { output -> input.copyTo(output, 65536) }
    }
  }
}

class DownloadReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != DownloadManager.ACTION_DOWNLOAD_COMPLETE) return
    val download = UpdateDownload(context)
    val id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1)
    if (id < 0 || id != download.id || download.status()?.get("state") != "ready") return
    showUpdateNotification(context, download.version ?: return, downloaded = true)
  }
}

internal fun showUpdateNotification(context: Context, version: String, downloaded: Boolean): Boolean {
  val manager = context.getSystemService(NotificationManager::class.java)
  if (!manager.areNotificationsEnabled()) return false
  if (Build.VERSION.SDK_INT >= 26) {
    manager.createNotificationChannel(NotificationChannel(CHANNEL, "App updates", NotificationManager.IMPORTANCE_DEFAULT))
    if (manager.getNotificationChannel(CHANNEL).importance == NotificationManager.IMPORTANCE_NONE) return false
  }
  val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return false
  launch.putExtra("dreamUpdateReady", true)
  val open = PendingIntent.getActivity(context, NOTIFICATION, launch, PendingIntent.FLAG_IMMUTABLE)
  val notification = NotificationCompat.Builder(context, CHANNEL)
    .setSmallIcon(if (downloaded) android.R.drawable.stat_sys_download_done else android.R.drawable.stat_sys_download)
    .setContentTitle(if (downloaded) "Dream-Team v$version downloaded" else "Dream-Team v$version is available")
    .setContentText(if (downloaded) "Tap to verify and install the update." else "Tap to view the update.")
    .setContentIntent(open)
    .setAutoCancel(true)
    .build()
  manager.notify(NOTIFICATION, notification)
  return true
}
