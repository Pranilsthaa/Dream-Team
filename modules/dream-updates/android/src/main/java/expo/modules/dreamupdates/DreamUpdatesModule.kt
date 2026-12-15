package expo.modules.dreamupdates

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.net.URL
import java.security.MessageDigest
import javax.net.ssl.HttpsURLConnection
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class UpdateProvider : FileProvider()

class DreamUpdatesModule : Module() {
  @Volatile private var cancelled = false
  private val context get() = requireNotNull(appContext.reactContext)

  private fun allowed() = Build.VERSION.SDK_INT < 26 ||
    context.packageManager.canRequestPackageInstalls()

  override fun definition() = ModuleDefinition {
    Name("DreamUpdates")
    Events("progress")

    Function("cancel") { cancelled = true }

    Constant("version") {
      context.packageManager.getPackageInfo(context.packageName, 0).versionName
    }

    Function("canInstall") { allowed() }

    Function("openSettings") {
      if (!allowed()) {
        val uri = Uri.fromParts("package", context.packageName, null)
        requireNotNull(appContext.currentActivity).startActivity(
          Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, uri)
        )
      }
    }

    AsyncFunction("install") Coroutine { version: String, digest: String ->
      cancelled = false
      check(allowed())
      val apk = withContext(Dispatchers.IO) { download(context, version, digest) }
      withContext(Dispatchers.Main) {
        check(!cancelled)
        val activity = requireNotNull(appContext.currentActivity)
        val uri = FileProvider.getUriForFile(activity, "${activity.packageName}.updates", apk)
        activity.startActivity(Intent(Intent.ACTION_VIEW).apply {
          setDataAndType(uri, "application/vnd.android.package-archive")
          addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        })
      }
    }
  }

  @Suppress("DEPRECATION")
  private fun download(ctx: Context, version: String, digest: String): File {
    require(version.matches(Regex("""\d+\.\d+\.\d+""")))
    val url = URL("https://github.com/Pranilsthaa/Dream-Team/releases/download/v$version/Dream-Team-v$version.apk")
    val apk = File(ctx.cacheDir, "updates/Dream-Team.apk")
    apk.parentFile!!.mkdirs()
    val connection = url.openConnection() as HttpsURLConnection
    try {
      connection.connectTimeout = 15000
      connection.readTimeout = 30000
      check(connection.responseCode == 200)
      val hash = MessageDigest.getInstance("SHA-256")
      connection.inputStream.buffered().use { input ->
        apk.outputStream().use { output ->
          val buffer = ByteArray(65536)
          val length = connection.contentLengthLong
          var downloaded = 0L
          var percent = 0
          while (true) {
            check(!cancelled)
            val count = input.read(buffer)
            if (count < 0) break
            hash.update(buffer, 0, count)
            output.write(buffer, 0, count)
            downloaded += count
            if (length > 0 && downloaded * 100 / length > percent) {
              percent = (downloaded * 100 / length).toInt()
              sendEvent("progress", mapOf("percent" to percent))
            }
          }
        }
      }
      check(hash.digest().joinToString("") { "%02x".format(it) } == digest)
      val pm = ctx.packageManager
      val installed = pm.getPackageInfo(ctx.packageName, PackageManager.GET_SIGNATURES)
      val update = requireNotNull(pm.getPackageArchiveInfo(apk.path, PackageManager.GET_SIGNATURES))
      check(update.packageName == installed.packageName && update.versionName == version)
      check(update.versionCode > installed.versionCode)
      check(!installed.signatures.isNullOrEmpty() && installed.signatures.contentEquals(update.signatures))
      return apk
    } catch (e: Exception) {
      apk.delete()
      throw e
    } finally {
      connection.disconnect()
    }
  }
}
