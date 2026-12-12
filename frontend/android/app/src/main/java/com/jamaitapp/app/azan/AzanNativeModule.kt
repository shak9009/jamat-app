package com.jamaitapp.app.azan

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule

class AzanNativeModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  init {
    AzanForegroundService.StateHolder.onStateChanged = {
      emitStateChanged()
    }
  }

  override fun getName(): String = "AzanNativeModule"

  private fun buildStateMap(): WritableMap {
    val holder = AzanForegroundService.StateHolder
    val prefs = reactContext.getSharedPreferences(AzanAlarmScheduler.PREFS_NAME, Context.MODE_PRIVATE)
    val lastKey = holder.lastAlertedKey.ifBlank {
      prefs.getString(AzanAlarmScheduler.KEY_LAST_ALERTED_KEY, "") ?: ""
    }

    return Arguments.createMap().apply {
      putBoolean("isPlaying", holder.isPlaying)
      putInt("remainingSeconds", holder.remainingSeconds)
      putString("prayerName", holder.prayerName)
      putString("masjidName", holder.masjidName)
      putString("timeStr", holder.timeStr)
      putInt("offsetMinutes", holder.offsetMinutes)
      putBoolean("isExactTime", holder.isExactTime)
      putBoolean("isTest", holder.isTest)
      putString("lastAlertedKey", lastKey)
      putBoolean("canScheduleExactAlarms", AzanAlarmScheduler.canScheduleExact(reactContext))
    }
  }

  private fun emitStateChanged() {
    try {
      reactContext
        .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit("AzanNativeStateChanged", buildStateMap())
    } catch (_: Throwable) {}
  }

  @ReactMethod
  fun scheduleAlarms(alarmsJson: String, enabled: Boolean, promise: Promise) {
    try {
      AzanAlarmScheduler.scheduleAlarms(reactContext.applicationContext, alarmsJson, enabled)
      promise.resolve(true)
    } catch (t: Throwable) {
      promise.reject("AZAN_SCHEDULE_ERR", t.message, t)
    }
  }

  @ReactMethod
  fun scheduleTestAzan(delaySeconds: Int, promise: Promise) {
    try {
      AzanAlarmScheduler.scheduleTestAzan(reactContext.applicationContext, delaySeconds)
      promise.resolve(true)
    } catch (t: Throwable) {
      promise.reject("AZAN_TEST_ERR", t.message, t)
    }
  }

  @ReactMethod
  fun playNow(
    prayerName: String,
    masjidName: String,
    timeStr: String,
    offsetMinutes: Int,
    isExactTime: Boolean,
    promise: Promise
  ) {
    try {
      val ctx = reactContext.applicationContext
      val svcIntent = AzanForegroundService.buildStartIntent(
        context = ctx,
        prayerName = prayerName,
        masjidName = masjidName,
        timeStr = timeStr,
        offsetMinutes = offsetMinutes,
        isExactTime = isExactTime,
        isTest = prayerName.contains("test", ignoreCase = true)
      )
      ContextCompat.startForegroundService(ctx, svcIntent)
      promise.resolve(true)
    } catch (t: Throwable) {
      promise.reject("AZAN_PLAY_ERR", t.message, t)
    }
  }

  @ReactMethod
  fun stopNow(promise: Promise) {
    try {
      val ctx = reactContext.applicationContext
      ctx.startService(AzanForegroundService.buildStopIntent(ctx))
      promise.resolve(true)
    } catch (t: Throwable) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun getState(promise: Promise) {
    try {
      promise.resolve(buildStateMap())
    } catch (t: Throwable) {
      promise.reject("AZAN_STATE_ERR", t.message, t)
    }
  }

  @ReactMethod
  fun openExactAlarmSettings(promise: Promise) {
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val intent = Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM).apply {
          data = Uri.parse("package:${reactContext.packageName}")
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        reactContext.startActivity(intent)
      }
      promise.resolve(true)
    } catch (t: Throwable) {
      promise.resolve(false)
    }
  }
}
