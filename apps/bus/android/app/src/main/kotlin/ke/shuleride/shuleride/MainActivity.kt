package ke.shuleride.shuleride

import android.app.KeyguardManager
import android.app.admin.DevicePolicyManager
import android.content.ActivityNotFoundException
import android.content.Intent
import android.provider.Settings
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    // A crew phone must have a screen lock (lib/features/common/phone_services.dart).
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "ke.shuleride/phone").setMethodCallHandler { call, result ->
            when (call.method) {
                "screenLockOn" -> result.success(getSystemService(KeyguardManager::class.java).isDeviceSecure)
                "openScreenLockSettings" -> {
                    try {
                        startActivity(Intent(DevicePolicyManager.ACTION_SET_NEW_PASSWORD))
                    } catch (e: ActivityNotFoundException) {
                        startActivity(Intent(Settings.ACTION_SETTINGS))
                    }
                    result.success(null)
                }
                else -> result.notImplemented()
            }
        }
    }
}
