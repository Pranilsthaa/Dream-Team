package expo.modules.dreamupdates

import android.content.Intent
import android.content.Context
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.security.MessageDigest
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class UpdateProvider : FileProvider()

class DreamUpdatesModule : Module() {
  private val context get() = requireNotNull(appContext.reactContext)
  private val download get() = UpdateDownload(context)
  private val installedVersion get() = context.packageManager.getPackageInfo(context.packageName, 0).versionName

  private fun allowed() = Build.VERSION.SDK_INT < 26 ||
    context.packageManager.canRequestPackageInstalls()

  override fun definition() = ModuleDefinition {
    Name("DreamUpdates")
    Events("openUpdate")
    OnCreate {
      if (context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE == 0) {
        ReleaseCheckWorker.schedule(context)
      }
    }
    Function("shouldAskForNotifications") {
      val prefs = context.getSharedPreferences("release-check", Context.MODE_PRIVATE)
      val ask = !prefs.getBoolean("asked", false)
      if (ask) prefs.edit().putBoolean("asked", true).apply()
      ask
    }
    AsyncFunction("findUpdate") Coroutine { ->
      withContext(Dispatchers.IO) { latestRelease(context) }
    }
    OnNewIntent { intent ->
      if (intent.getBooleanExtra("dreamUpdateReady", false)) sendEvent("openUpdate", emptyMap<String, Any>())
    }
    Constant("version") { installedVersion }
    Function("canInstall") { allowed() }
    Function("openSettings") {
      if (!allowed()) {
        val uri = Uri.fromParts("package", context.packageName, null)
        requireNotNull(appContext.currentActivity).startActivity(
          Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, uri)
        )
      }
    }

    AsyncFunction("start") { version: String, digest: String, size: Int ->
      download.start(version, digest, size)
    }
    AsyncFunction("cancel") { download.clear() }
    AsyncFunction("status") {
      val task = download
      if (task.version == installedVersion) task.clear()
      task.status()
    }

    AsyncFunction("install") Coroutine { ->
      check(allowed())
      val task = download
      withContext(Dispatchers.IO) {
        try {
          verify(task)
        } catch (e: Exception) {
          task.clear()
          throw e
        }
      }
      withContext(Dispatchers.Main) {
        val activity = requireNotNull(appContext.currentActivity)
        val uri = FileProvider.getUriForFile(activity, "${activity.packageName}.updates", task.apk)
        activity.startActivity(Intent(Intent.ACTION_VIEW).apply {
          setDataAndType(uri, "application/vnd.android.package-archive")
          addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        })
        task.dismissNotification()
      }
    }
  }

  @Suppress("DEPRECATION")
  private fun verify(task: UpdateDownload) {
    // Only share the private copy whose hash and signing certificate we checked.
    val hash = MessageDigest.getInstance("SHA-256")
    task.copyToCache(hash)
    check(hash.digest().joinToString("") { "%02x".format(it) } == task.digest)
    val pm = context.packageManager
    val installed = pm.getPackageInfo(context.packageName, PackageManager.GET_SIGNATURES)
    val update = requireNotNull(pm.getPackageArchiveInfo(task.apk.path, PackageManager.GET_SIGNATURES))
    check(update.packageName == installed.packageName && update.versionName == task.version)
    check(update.versionCode > installed.versionCode)
    check(!installed.signatures.isNullOrEmpty() && installed.signatures.contentEquals(update.signatures))
  }
}
