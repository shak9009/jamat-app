import { Platform } from 'react-native';

/**
 * Universal Audio Player Service for Quran Recitations & Dua Audio.
 * Uses `expo-audio` when available, with HTML5 Audio fallback for web.
 * Manages a singleton playback instance to prevent multiple overlapping audio tracks.
 */
class AudioPlayerService {
  constructor() {
    this.player = null;
    this.playerSubscription = null;
    this.webAudio = null;
    this.webRafTimer = null;
    this.currentUrl = null;
    this.hasSignaledEnd = false;
    this.statusListeners = new Set();
    this.statusPollInterval = null;
    this.expoAudioModule = null;
  }

  async preload(url) {
    if (!url || Platform.OS === 'web') return;
    try {
      const expoAudio = await this.getExpoAudio();
      if (expoAudio?.AudioModule?.preload) {
        await expoAudio.AudioModule.preload(url, 5);
      }
    } catch (_) {}
  }

  async getExpoAudio() {
    if (this.expoAudioModule) return this.expoAudioModule;
    try {
      this.expoAudioModule = await import('expo-audio');
      return this.expoAudioModule;
    } catch (e) {
      console.warn('[AudioService] expo-audio import error:', e?.message);
      return null;
    }
  }

  notifyListeners(status) {
    const safeStatus = {
      url: null,
      isPlaying: false,
      isBuffering: false,
      currentTime: 0,
      duration: 0,
      metadata: null,
      ...(status || {}),
    };
    this.statusListeners.forEach((listener) => {
      try {
        listener(safeStatus);
      } catch (err) {
        console.warn('[AudioService] listener error:', err);
      }
    });
  }

  subscribeStatus(listener) {
    this.statusListeners.add(listener);
    return () => this.statusListeners.delete(listener);
  }

  async play(url, metadata = {}) {
    if (!url) return;

    // If same URL is already playing, do nothing
    if (this.currentUrl === url && this.isPlaying()) {
      return;
    }

    // Stop existing playback first
    await this.stop();
    this.currentUrl = url;
    this.hasSignaledEnd = false;

    this.notifyListeners({
      url,
      metadata,
      isPlaying: false,
      isBuffering: true,
      currentTime: 0,
      duration: 0,
    });

    // 1. Web Platform Fallback (smooth 80ms updates for real-time word animation)
    if (Platform.OS === 'web' || typeof window !== 'undefined' && window.Audio) {
      try {
        this.webAudio = new window.Audio(url);
        const startWebTicker = () => {
          if (this.webRafTimer) clearInterval(this.webRafTimer);
          this.webRafTimer = setInterval(() => {
            if (!this.webAudio || this.webAudio.paused) return;
            this.notifyListeners({
              url: this.currentUrl,
              metadata,
              isPlaying: true,
              isBuffering: false,
              currentTime: this.webAudio.currentTime || 0,
              duration: this.webAudio.duration || 0,
            });
          }, 80);
        };
        this.webAudio.onplay = () => {
          startWebTicker();
          this.notifyListeners({
            url: this.currentUrl,
            metadata,
            isPlaying: true,
            isBuffering: false,
            currentTime: this.webAudio?.currentTime || 0,
            duration: this.webAudio?.duration || 0,
          });
        };
        this.webAudio.onpause = () => {
          if (this.webRafTimer) {
            clearInterval(this.webRafTimer);
            this.webRafTimer = null;
          }
          this.notifyListeners({
            url: this.currentUrl,
            metadata,
            isPlaying: false,
            isBuffering: false,
            currentTime: this.webAudio?.currentTime || 0,
            duration: this.webAudio?.duration || 0,
          });
        };
        this.webAudio.onended = () => {
          if (this.webRafTimer) {
            clearInterval(this.webRafTimer);
            this.webRafTimer = null;
          }
          this.notifyListeners({
            url: this.currentUrl,
            metadata,
            isPlaying: false,
            isBuffering: false,
            isEnded: true,
            currentTime: 0,
            duration: this.webAudio?.duration || 0,
          });
        };
        this.webAudio.ontimeupdate = () => {
          this.notifyListeners({
            url: this.currentUrl,
            metadata,
            isPlaying: !this.webAudio?.paused,
            isBuffering: false,
            currentTime: this.webAudio?.currentTime || 0,
            duration: this.webAudio?.duration || 0,
          });
        };
        await this.webAudio.play();
        return;
      } catch (webErr) {
        console.warn('[AudioService] Web playback error:', webErr?.message);
      }
    }

    // 2. Native Mobile Platform using expo-audio with 80ms updateInterval options object
    try {
      const expoAudio = await this.getExpoAudio();
      if (expoAudio && expoAudio.createAudioPlayer) {
        this.player = expoAudio.createAudioPlayer(url, {
          updateInterval: 80,
          keepAudioSessionActive: true,
        });

        const handleNativeProgress = (statusObj) => {
          if (!this.player || this.hasSignaledEnd) return;
          const currentTime = statusObj?.currentTime ?? this.player.currentTime ?? 0;
          const duration = statusObj?.duration ?? this.player.duration ?? 0;
          const isPlaying = statusObj?.playing ?? !!this.player.playing;
          const isLoaded = statusObj?.isLoaded ?? !!this.player.isLoaded;
          const isBuffering = !isLoaded && isPlaying;
          const didJustFinish = Boolean(statusObj?.didJustFinish);

          if (didJustFinish || (duration > 0 && currentTime >= duration - 0.15)) {
            this.hasSignaledEnd = true;
            this.notifyListeners({
              url: this.currentUrl,
              metadata,
              isPlaying: false,
              isBuffering: false,
              isEnded: true,
              currentTime: 0,
              duration,
            });
            this.stop();
            return;
          }

          this.notifyListeners({
            url: this.currentUrl,
            metadata,
            isPlaying,
            isBuffering,
            currentTime,
            duration,
          });
        };

        if (this.player.addListener) {
          this.playerSubscription = this.player.addListener('playbackStatusUpdate', handleNativeProgress);
        }

        // Start playback
        if (this.player.play) {
          this.player.play();
        }

        // Backup 80ms poll in case native status event lags behind
        this.statusPollInterval = setInterval(() => {
          if (!this.player) return;
          try {
            handleNativeProgress(null);
          } catch (_) {}
        }, 80);

        return;
      }
    } catch (nativeErr) {
      console.warn('[AudioService] Native expo-audio playback error:', nativeErr?.message);
    }
  }

  async pause() {
    if (this.webAudio) {
      this.webAudio.pause();
    }
    if (this.player && this.player.pause) {
      try {
        this.player.pause();
      } catch (_) {}
    }
    this.notifyListeners({
      url: this.currentUrl,
      isPlaying: false,
      isBuffering: false,
      currentTime: this.getCurrentTime(),
      duration: this.getDuration(),
    });
  }

  async resume() {
    if (this.webAudio) {
      await this.webAudio.play();
    }
    if (this.player && this.player.play) {
      try {
        this.player.play();
      } catch (_) {}
    }
    this.notifyListeners({
      url: this.currentUrl,
      isPlaying: true,
      isBuffering: false,
      currentTime: this.getCurrentTime(),
      duration: this.getDuration(),
    });
  }

  async stop() {
    if (this.statusPollInterval) {
      clearInterval(this.statusPollInterval);
      this.statusPollInterval = null;
    }

    if (this.webRafTimer) {
      clearInterval(this.webRafTimer);
      this.webRafTimer = null;
    }

    if (this.playerSubscription?.remove) {
      try {
        this.playerSubscription.remove();
      } catch (_) {}
      this.playerSubscription = null;
    }

    if (this.webAudio) {
      try {
        this.webAudio.pause();
        this.webAudio.currentTime = 0;
        this.webAudio = null;
      } catch (_) {}
    }

    if (this.player) {
      try {
        if (this.player.pause) this.player.pause();
        if (this.player.remove) this.player.remove();
      } catch (_) {}
      this.player = null;
    }

    const previousUrl = this.currentUrl;
    this.currentUrl = null;

    this.notifyListeners({
      url: previousUrl,
      isPlaying: false,
      isBuffering: false,
      currentTime: 0,
      duration: 0,
      isStopped: true,
    });
  }

  async seek(seconds) {
    if (this.webAudio) {
      this.webAudio.currentTime = seconds;
    }
    if (this.player && this.player.seekTo) {
      try {
        this.player.seekTo(seconds);
      } catch (_) {}
    }
  }

  isPlaying() {
    if (this.webAudio) {
      return !this.webAudio.paused && !this.webAudio.ended;
    }
    if (this.player) {
      return !!this.player.playing;
    }
    return false;
  }

  getCurrentTime() {
    if (this.webAudio) return this.webAudio.currentTime || 0;
    if (this.player) return this.player.currentTime || 0;
    return 0;
  }

  getDuration() {
    if (this.webAudio) return this.webAudio.duration || 0;
    if (this.player) return this.player.duration || 0;
    return 0;
  }

  getCurrentUrl() {
    return this.currentUrl;
  }
}

export const quranAudioService = new AudioPlayerService();
export default quranAudioService;

