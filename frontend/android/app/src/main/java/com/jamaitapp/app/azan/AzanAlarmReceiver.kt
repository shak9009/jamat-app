package com.jamaitapp.app.azan

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.PowerManager
import androidx.core.content.ContextCompat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class AzanAlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    val action = intent?.action ?: return

    if (action == AzanAlarmScheduler.ACTION_FIRE_AZAN) {
      val isTest = intent.getBooleanExtra("isTest", false)
      val prefs = context.getSharedPreferences(AzanAlarmScheduler.PREFS_NAME, Context.MODE_PRIVATE)
      val enabled = prefs.getBoolean(AzanAlarmScheduler.KEY_ENABLED, true)

      if (!isTest) {
        AzanAlarmScheduler.rescheduleAllFromPrefs(context)
        if (!enabled) return
      }

      val prayerKey = intent.getStringExtra("prayerKey").orEmpty().ifBlank { "prayer" }
      val prayerName = intent.getStringExtra("prayerName").orEmpty().ifBlank { "Azaan" }
      val masjidName = intent.getStringExtra("masjidName").orEmpty().ifBlank { "Masjid" }
      val timeStr = intent.getStringExtra("timeStr").orEmpty()
      val offsetMinutes = intent.getIntExtra("offsetMinutes", 0)
      val isExactTime = intent.getBooleanExtra("isExactTime", false)

      val todayKey = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
      val uniqueAlertKey = if (isTest) "" else "${todayKey}_${prayerKey.lowercase(Locale.US)}"
      if (uniqueAlertKey.isNotBlank()) {
        prefs.edit().putString(AzanAlarmScheduler.KEY_LAST_ALERTED_KEY, uniqueAlertKey).apply()
      }

      try {
        val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
        pm?.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "JamaitApp:AzanReceiverLock")
          ?.apply { acquire(6_000L) }
      } catch (_: Throwable) {}

      val svcIntent = AzanForegroundService.buildStartIntent(
        context = context,
        prayerName = prayerName,
        masjidName = masjidName,
        timeStr = timeStr,
        offsetMinutes = offsetMinutes,
        isExactTime = isExactTime,
        isTest = isTest,
        alertKey = uniqueAlertKey
      )

      try {
        ContextCompat.startForegroundService(context, svcIntent)
      } catch (_: Throwable) {
        try {
          context.startService(svcIntent)
        } catch (_: Throwable) {}
      }
      return
    }

    if (
      action == Intent.ACTION_BOOT_COMPLETED ||
      action == Intent.ACTION_REBOOT ||
      action == "android.intent.action.QUICKBOOT_POWERON" ||
      action == "com.htc.intent.action.QUICKBOOT_POWERON" ||
      action == Intent.ACTION_MY_PACKAGE_REPLACED ||
      action == Intent.ACTION_TIME_CHANGED ||
      action == Intent.ACTION_TIMEZONE_CHANGED
    ) {
      AzanAlarmScheduler.rescheduleAllFromPrefs(context)
    }
  }
}
