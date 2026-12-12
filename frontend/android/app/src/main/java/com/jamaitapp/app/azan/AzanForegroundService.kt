package com.jamaitapp.app.azan

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import com.jamaitapp.app.MainActivity
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class AzanForegroundService : Service() {

  object StateHolder {
    @Volatile var isPlaying: Boolean = false
    @Volatile var remainingSeconds: Int = 0
    @Volatile var prayerName: String = ""
    @Volatile var masjidName: String = ""
    @Volatile var timeStr: String = ""
    @Volatile var offsetMinutes: Int = 0
    @Volatile var isExactTime: Boolean = true
    @Volatile var isTest: Boolean = false
    @Volatile var lastAlertedKey: String = ""
    @Volatile var onStateChanged: (() -> Unit)? = null
  }

  companion object {
    const val ACTION_START = "com.jamaitapp.app.azan.ACTION_START"
    const val ACTION_STOP = "com.jamaitapp.app.azan.ACTION_STOP"
    const val CHANNEL_ID = "azan_voice_playback_v1"
    const val NOTIF_ID = 9055
    const val DURATION_MS = 30_000L

    fun buildStartIntent(
      context: Context,
      prayerName: String,
      masjidName: String,
      timeStr: String,
      offsetMinutes: Int,
      isExactTime: Boolean,
      isTest: Boolean,
      alertKey: String = ""
    ): Intent {
      return Intent(context, AzanForegroundService::class.java).apply {
        action = ACTION_START
        putExtra("prayerName", prayerName)
        putExtra("masjidName", masjidName)
        putExtra("timeStr", timeStr)
        putExtra("offsetMinutes", offsetMinutes)
        putExtra("isExactTime", isExactTime)
        putExtra("isTest", isTest)
        putExtra("alertKey", alertKey)
      }
    }

    fun buildStopIntent(context: Context): Intent {
      return Intent(context, AzanForegroundService::class.java).apply {
        action = ACTION_STOP
      }
    }
  }

  private val handler = Handler(Looper.getMainLooper())
  private var mediaPlayer: MediaPlayer? = null
  private var wakeLock: PowerManager.WakeLock? = null
  private var audioManager: AudioManager? = null
  private var audioFocusRequest: AudioFocusRequest? = null
  private var endTimeMs: Long = 0L

  private val tickRunnable = object : Runnable {
    override fun run() {
      val remMs = endTimeMs - System.currentTimeMillis()
      if (remMs <= 0L) {
        stopAzanAndService()
        return
      }
      StateHolder.remainingSeconds = ((remMs + 999L) / 1000L).toInt().coerceIn(1, 30)
      notifyStateListener()
      handler.postDelayed(this, 1000L)
    }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val action = intent?.action
    if (action == ACTION_STOP) {
      stopAzanAndService()
      return START_NOT_STICKY
    }

    val prayerName = intent?.getStringExtra("prayerName").orEmpty().ifBlank { "Azaan" }
    val masjidName = intent?.getStringExtra("masjidName").orEmpty().ifBlank { "Jamait App" }
    val timeStr = intent?.getStringExtra("timeStr").orEmpty().ifBlank {
      SimpleDateFormat("hh:mm a", Locale.getDefault()).format(Date())
    }
    val offsetMinutes = intent?.getIntExtra("offsetMinutes", 0) ?: 0
    val isExactTime = intent?.getBooleanExtra("isExactTime", true) ?: true
    val isTest = intent?.getBooleanExtra("isTest", false) ?: false
    val alertKey = intent?.getStringExtra("alertKey").orEmpty()

    ensureChannel()
    val notification = buildNotification(prayerName, masjidName, timeStr, offsetMinutes, isExactTime, isTest)
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        startForeground(NOTIF_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
      } else {
        startForeground(NOTIF_ID, notification)
      }
    } catch (_: Throwable) {
      // Fallback safely if foreground restriction triggers
      val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
      nm?.notify(NOTIF_ID, notification)
    }

    startPlayback(prayerName, masjidName, timeStr, offsetMinutes, isExactTime, isTest, alertKey)
    return START_NOT_STICKY
  }

  private fun ensureChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
      val existing = nm.getNotificationChannel(CHANNEL_ID)
      if (existing == null) {
        val channel = NotificationChannel(
          CHANNEL_ID,
          "Background Azaan Voice",
          NotificationManager.IMPORTANCE_HIGH
        ).apply {
          description = "Plays Azaan voice in background even when screen is locked."
          setSound(null, null)
          enableVibration(true)
          vibrationPattern = longArrayOf(0L, 250L, 150L, 250L)
          lockscreenVisibility = Notification.VISIBILITY_PUBLIC
          setBypassDnd(true)
        }
        nm.createNotificationChannel(channel)
      }
    }
  }

  private fun buildNotification(
    prayerName: String,
    masjidName: String,
    timeStr: String,
    offsetMinutes: Int,
    isExactTime: Boolean,
    isTest: Boolean
  ): Notification {
    val openIntent = Intent(this, MainActivity::class.java).apply {
      flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
      putExtra("azan_alert_open", true)
    }
    val openPendingIntent = PendingIntent.getActivity(
      this,
      9054,
      openIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val stopIntent = buildStopIntent(this)
    val stopPendingIntent = PendingIntent.getService(
      this,
      9056,
      stopIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    val deletePendingIntent = PendingIntent.getService(
      this,
      9057,
      stopIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val title = when {
      isTest -> "\uD83D\uDD4C Test Azaan Playing"
      isExactTime || offsetMinutes <= 0 -> "\uD83D\uDD4C $prayerName Azaan Time"
      else -> "\uD83D\uDD4C $prayerName Azaan in $offsetMinutes min"
    }
    val body = if (isTest) {
      "Background Azaan voice playing ($timeStr). Tap Turn Off Azaan to stop."
    } else {
      "$prayerName Azaan at $masjidName ($timeStr). Playing in background."
    }

    val iconId = resources.getIdentifier("notification_icon", "drawable", packageName)
      .takeIf { it != 0 } ?: applicationInfo.icon

    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setSmallIcon(iconId)
      .setContentTitle(title)
      .setContentText(body)
      .setStyle(NotificationCompat.BigTextStyle().bigText(body))
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setCategory(NotificationCompat.CATEGORY_ALARM)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setAutoCancel(false)
      .setContentIntent(openPendingIntent)
      .setDeleteIntent(deletePendingIntent)
      .addAction(0, "Turn Off Azaan", stopPendingIntent)
      .build()
  }

  private fun startPlayback(
    prayerName: String,
    masjidName: String,
    timeStr: String,
    offsetMinutes: Int,
    isExactTime: Boolean,
    isTest: Boolean,
    alertKey: String
  ) {
    cleanupPlaybackOnly()

    try {
      val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager
      wakeLock = pm?.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "JamaitApp:AzanWakeLock")?.apply {
        setReferenceCounted(false)
        acquire(DURATION_MS + 5_000L)
      }
    } catch (_: Throwable) {}

    val alarmAttrs = AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_ALARM)
      .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
      .build()

    try {
      audioManager = getSystemService(Context.AUDIO_SERVICE) as? AudioManager
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
          .setAudioAttributes(alarmAttrs)
          .setAcceptsDelayedFocusGain(false)
          .build()
        audioFocusRequest = req
        audioManager?.requestAudioFocus(req)
      } else {
        @Suppress("DEPRECATION")
        audioManager?.requestAudioFocus(null, AudioManager.STREAM_ALARM, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
      }
    } catch (_: Throwable) {}

    val rawResId = resources.getIdentifier("azan", "raw", packageName)
    if (rawResId == 0) {
      stopAzanAndService()
      return
    }

    try {
      val afd = resources.openRawResourceFd(rawResId)
      val player = MediaPlayer()
      player.setAudioAttributes(alarmAttrs)
      player.setDataSource(afd.fileDescriptor, afd.startOffset, afd.length)
      afd.close()
      player.prepare()
      player.setVolume(1.0f, 1.0f)
      player.setOnCompletionListener {
        stopAzanAndService()
      }
      player.setOnErrorListener { _, _, _ ->
        stopAzanAndService()
        true
      }
      player.start()
      mediaPlayer = player

      StateHolder.prayerName = prayerName
      StateHolder.masjidName = masjidName
      StateHolder.timeStr = timeStr
      StateHolder.offsetMinutes = offsetMinutes
      StateHolder.isExactTime = isExactTime
      StateHolder.isTest = isTest
      if (alertKey.isNotBlank()) {
        StateHolder.lastAlertedKey = alertKey
      }
      StateHolder.isPlaying = true
      StateHolder.remainingSeconds = (DURATION_MS / 1000L).toInt()
      endTimeMs = System.currentTimeMillis() + DURATION_MS
      notifyStateListener()

      handler.postDelayed(tickRunnable, 1000L)
    } catch (_: Throwable) {
      stopAzanAndService()
    }
  }

  private fun cleanupPlaybackOnly() {
    handler.removeCallbacks(tickRunnable)

    mediaPlayer?.let { mp ->
      try {
        if (mp.isPlaying) mp.stop()
      } catch (_: Throwable) {}
      try {
        mp.reset()
      } catch (_: Throwable) {}
      try {
        mp.release()
      } catch (_: Throwable) {}
    }
    mediaPlayer = null

    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        audioFocusRequest?.let { audioManager?.abandonAudioFocusRequest(it) }
      } else {
        @Suppress("DEPRECATION")
        audioManager?.abandonAudioFocus(null)
      }
    } catch (_: Throwable) {}
    audioFocusRequest = null

    try {
      if (wakeLock?.isHeld == true) {
        wakeLock?.release()
      }
    } catch (_: Throwable) {}
    wakeLock = null
  }

  private fun stopAzanAndService() {
    cleanupPlaybackOnly()
    StateHolder.isPlaying = false
    StateHolder.remainingSeconds = 0
    notifyStateListener()

    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
        stopForeground(STOP_FOREGROUND_REMOVE)
      } else {
        @Suppress("DEPRECATION")
        stopForeground(true)
      }
    } catch (_: Throwable) {}

    stopSelf()
  }

  private fun notifyStateListener() {
    try {
      StateHolder.onStateChanged?.invoke()
    } catch (_: Throwable) {}
  }

  override fun onDestroy() {
    cleanupPlaybackOnly()
    StateHolder.isPlaying = false
    StateHolder.remainingSeconds = 0
    notifyStateListener()
    super.onDestroy()
  }
}
