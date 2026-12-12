package com.jamaitapp.app.azan

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import com.jamaitapp.app.MainActivity
import org.json.JSONArray
import java.util.Calendar

object AzanAlarmScheduler {
  const val PREFS_NAME = "azan_native_prefs"
  const val KEY_ALARMS_JSON = "alarms_json"
  const val KEY_ENABLED = "alarms_enabled"
  const val KEY_LAST_ALERTED_KEY = "last_alerted_key"
  const val ACTION_FIRE_AZAN = "com.jamaitapp.app.azan.ACTION_FIRE_AZAN"
  private const val BASE_REQ_CODE = 9100
  private const val MAX_SLOTS = 10
  private const val TEST_REQ_CODE = 9199

  fun canScheduleExact(context: Context): Boolean {
    val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return false
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      am.canScheduleExactAlarms()
    } else {
      true
    }
  }

  fun scheduleAlarms(context: Context, alarmsJson: String, enabled: Boolean) {
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    prefs.edit()
      .putString(KEY_ALARMS_JSON, alarmsJson)
      .putBoolean(KEY_ENABLED, enabled)
      .apply()

    cancelAllPrayerAlarms(context)
    if (!enabled) return

    val arr = try {
      JSONArray(alarmsJson)
    } catch (_: Throwable) {
      JSONArray()
    }

    val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
    val canExact = canScheduleExact(context)
    val nowMs = System.currentTimeMillis()

    for (i in 0 until minOf(arr.length(), MAX_SLOTS)) {
      val obj = arr.optJSONObject(i) ?: continue
      val hour = obj.optInt("hour", -1)
      val minute = obj.optInt("minute", -1)
      if (hour !in 0..23 || minute !in 0..59) continue

      val cal = Calendar.getInstance().apply {
        set(Calendar.HOUR_OF_DAY, hour)
        set(Calendar.MINUTE, minute)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
        if (timeInMillis <= nowMs + 5_000L) {
          add(Calendar.DAY_OF_MONTH, 1)
        }
      }

      val intent = Intent(context, AzanAlarmReceiver::class.java).apply {
        action = ACTION_FIRE_AZAN
        putExtra("prayerKey", obj.optString("key", "prayer_$i"))
        putExtra("prayerName", obj.optString("prayerName", "Prayer"))
        putExtra("masjidName", obj.optString("masjidName", "Masjid"))
        putExtra("timeStr", obj.optString("timeStr", ""))
        putExtra("offsetMinutes", obj.optInt("offsetMinutes", 0))
        putExtra("isExactTime", obj.optBoolean("isExactTime", false))
        putExtra("isTest", false)
      }

      val pending = PendingIntent.getBroadcast(
        context,
        BASE_REQ_CODE + i,
        intent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )

      scheduleSingleExactOrIdle(context, am, canExact, cal.timeInMillis, pending)
    }
  }

  fun scheduleTestAzan(context: Context, delaySeconds: Int) {
    val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
    val safeDelayMs = delaySeconds.coerceIn(2, 60) * 1000L
    val triggerMs = System.currentTimeMillis() + safeDelayMs

    val intent = Intent(context, AzanAlarmReceiver::class.java).apply {
      action = ACTION_FIRE_AZAN
      putExtra("prayerKey", "test")
      putExtra("prayerName", "Azaan Test")
      putExtra("masjidName", "Jamait App")
      putExtra("timeStr", "Test")
      putExtra("offsetMinutes", 0)
      putExtra("isExactTime", true)
      putExtra("isTest", true)
    }

    val pending = PendingIntent.getBroadcast(
      context,
      TEST_REQ_CODE,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    scheduleSingleExactOrIdle(context, am, canScheduleExact(context), triggerMs, pending)
  }

  fun rescheduleAllFromPrefs(context: Context) {
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val enabled = prefs.getBoolean(KEY_ENABLED, true)
    val alarmsJson = prefs.getString(KEY_ALARMS_JSON, "[]") ?: "[]"
    scheduleAlarms(context, alarmsJson, enabled)
  }

  fun cancelAllPrayerAlarms(context: Context) {
    val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
    for (i in 0 until MAX_SLOTS) {
      val intent = Intent(context, AzanAlarmReceiver::class.java).apply {
        action = ACTION_FIRE_AZAN
      }
      val pending = PendingIntent.getBroadcast(
        context,
        BASE_REQ_CODE + i,
        intent,
        PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
      )
      if (pending != null) {
        am.cancel(pending)
        pending.cancel()
      }
    }
  }

  private fun scheduleSingleExactOrIdle(
    context: Context,
    am: AlarmManager,
    canExact: Boolean,
    triggerAtMillis: Long,
    operation: PendingIntent
  ) {
    try {
      if (canExact) {
        val showIntent = PendingIntent.getActivity(
          context,
          9190,
          Intent(context, MainActivity::class.java),
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        am.setAlarmClock(AlarmManager.AlarmClockInfo(triggerAtMillis, showIntent), operation)
        return
      }
    } catch (_: Throwable) {}

    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, operation)
      } else {
        am.set(AlarmManager.RTC_WAKEUP, triggerAtMillis, operation)
      }
    } catch (_: Throwable) {}
  }
}
