package expo.modules.dreamupdates

import android.content.Context
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ProcessLifecycleOwner
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequest
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import java.io.IOException
import java.net.URL
import java.util.concurrent.TimeUnit
import javax.net.ssl.HttpsURLConnection
import org.json.JSONException
import org.json.JSONObject

class ReleaseCheckWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
  companion object {
    fun schedule(context: Context) {
      val request = PeriodicWorkRequest.Builder(ReleaseCheckWorker::class.java, 12, TimeUnit.HOURS)
        .setInitialDelay(12, TimeUnit.HOURS)
        .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
        .build()
      WorkManager.getInstance(context).enqueueUniquePeriodicWork(
        "dream-team-release-check", ExistingPeriodicWorkPolicy.KEEP, request
      )
    }
  }

  private fun shouldSkip(): Boolean {
    if (ProcessLifecycleOwner.get().lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED)) return true
    return UpdateDownload(applicationContext).status()?.get("state") in setOf("downloading", "paused", "ready")
  }

  override fun doWork(): Result {
    if (shouldSkip()) return Result.success()
    val release = try {
      latestRelease(applicationContext)
    } catch (_: IOException) {
      return if (runAttemptCount < 2) Result.retry() else Result.success()
    } catch (_: JSONException) {
      return Result.success()
    } ?: return Result.success()

    val version = release.getValue("version") as String
    val prefs = applicationContext.getSharedPreferences("release-check", Context.MODE_PRIVATE)
    if (!shouldSkip() && prefs.getString("notified", null) != version &&
      showUpdateNotification(applicationContext, version, downloaded = false)) {
      prefs.edit().putString("notified", version).apply()
    }
    return Result.success()
  }
}

// Both the foreground prompt and the worker use the latest stable GitHub release.
internal fun latestRelease(context: Context): Map<String, Any>? {
  val connection = URL("https://api.github.com/repos/Pranilsthaa/Dream-Team/releases/latest")
    .openConnection() as HttpsURLConnection
  val release = try {
    connection.connectTimeout = 10000
    connection.readTimeout = 10000
    connection.setRequestProperty("User-Agent", "Dream-Team-Android")
    connection.setRequestProperty("Accept", "application/vnd.github+json")
    JSONObject(connection.inputStream.bufferedReader().use { it.readText() })
  } finally {
    connection.disconnect()
  }

  val installed = context.packageManager.getPackageInfo(context.packageName, 0).versionName ?: return null
  val tag = release.getString("tag_name")
  if (!tag.matches(Regex("""v\d+\.\d+\.\d+"""))) throw JSONException("Invalid release tag")
  val version = tag.drop(1)
  val current = installed.substringBefore('-').split('.').mapNotNull { it.toIntOrNull() }
  val next = version.split('.').mapNotNull { it.toIntOrNull() }
  if (current.size != 3 || next.size != 3) throw JSONException("Invalid version")
  val diff = next.indices.firstOrNull { next[it] != current[it] }
  if (diff == null && '-' !in installed || diff != null && next[diff] < current[diff]) return null

  val assets = release.getJSONArray("assets")
  for (i in 0 until assets.length()) {
    val asset = assets.getJSONObject(i)
    if (asset.getString("name") != "Dream-Team-$tag.apk") continue
    val digest = asset.getString("digest")
    if (!digest.matches(Regex("sha256:[a-f0-9]{64}"))) throw JSONException("Invalid APK checksum")
    return mapOf("version" to version, "digest" to digest.removePrefix("sha256:"),
      "size" to kotlin.math.ceil(asset.getLong("size") / 1048576.0).toInt())
  }
  throw JSONException("Missing APK")
}
