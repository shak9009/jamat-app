import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const PLAYBACK_RATE_STORAGE_KEY = 'quran_playback_rate_v1';
export const PLAYBACK_SPEED_OPTIONS = [0.75, 1.0, 1.25, 1.5, 2.0];

/**
 * Universal Audio Player Service for Quran Recitations & Dua Audio.
 * Reuses a single native expo-audio AudioPlayer via `.replace(url)` for fast track switching,
 * supports preloading upcoming ayahs, and persists playback speed (0.75x - 2.0x).
 */
class AudioPlayerService {
  constructor() {
    this.player = null;
    this.playerSubscription = null;
    this.webAudio = null;
    this.webRafTimer = null;
    this.webPreloadCache = new Map();
    this.currentUrl = null;
    this.currentMetadata = null;
    this.hasSignaledEnd = false;
    this.switchGuardUntil = 0;
    this.playbackRate = 1.0;
    this.statusListeners = new Set();
    this.statusPollInterval = null;
    this.expoAudioModule = null;

    this.loadSavedPlaybackRate();
  }

  async loadSavedPlaybackRate() {
    try {
      const saved = await AsyncStorage.getItem(PLAYBACK_RATE_STORAGE_KEY);
      if (saved) {
        const parsed = parseFloat(saved);
        if (!isNaN(parsed) && parsed >= 0.5 && parsed <= 2.0) {
          this.playbackRate = parsed;
        }
      }
    } catch (_) {}
    return this.playbackRate;
  }

  getPlaybackRate() {
    return this.playbackRate;
  }

  async setPlaybackRate(rate) {
    const safeRate = Math.max(0.5, Math.min(2.0, Number(rate) || 1.0));
    this.playbackRate = safeRate;
    try {
      await AsyncStorage.setItem(PLAYBACK_RATE_STORAGE_KEY, String(safeRate));
    } catch (_) {}

    if (this.webAudio) {
      try {
        this.webAudio.playbackRate = safeRate;
      } catch (_) {}
    }

    if (this.player) {
      try {
        if (this.player.setPlaybackRate) {
          this.player.setPlaybackRate(safeRate, 'high');
        } else {
          this.player.playbackRate = safeRate;
        }
      } catch (_) {}
    }

    if (this.currentUrl) {
      this.notifyListeners({
        url: this.currentUrl,
        metadata: this.currentMetadata,
        isPlaying: this.isPlaying(),
        isBuffering: false,
        currentTime: this.getCurrentTime(),
        duration: this.getDuration(),
      });
    }
  }

  async preload(urlOrUrls) {
    const list = Array.isArray(urlOrUrls) ? urlOrUrls : [urlOrUrls];
    const valid = list.filter((item) =>
      typeof item === 'string' ? Boolean(item) : Boolean(item?.uri)
    );
    if (!valid.length) return;

    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.Audio) {
      valid.forEach((item) => {
        const u = typeof item === 'string' ? item : item.uri;
        if (!u || this.webPreloadCache.has(u)) return;
        try {
          const audio = new window.Audio();
          audio.preload = 'auto';
          audio.src = u;
          audio.load();
          if (this.webPreloadCache.size > 12) {
            const firstKey = this.webPreloadCache.keys().next().value;
            this.webPreloadCache.delete(firstKey);
          }
          this.webPreloadCache.set(u, audio);
        } catch (_) {}
      });
      return;
    }

    try {
      const expoAudio = await this.getExpoAudio();
      if (expoAudio?.AudioModule?.preload) {
        await Promise.all(
          valid.map((item) => expoAudio.AudioModule.preload(item, 10).catch(() => {}))
        );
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
      playbackRate: this.playbackRate,
      metadata: this.currentMetadata,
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

  attachNativeListeners(metadata) {
    if (!this.player) return;

    if (this.playerSubscription?.remove) {
      try {
        this.playerSubscription.remove();
      } catch (_) {}
      this.playerSubscription = null;
    }

    const handleNativeProgress = (statusObj) => {
      if (!this.player || this.hasSignaledEnd) return;
      const now = Date.now();
      const inSwitchGuard = now < this.switchGuardUntil;

      const currentTime = statusObj?.currentTime ?? this.player.currentTime ?? 0;
      const duration = statusObj?.duration ?? this.player.duration ?? 0;
      const isPlaying = statusObj?.playing ?? !!this.player.playing;
      const isLoaded = statusObj?.isLoaded ?? !!this.player.isLoaded;
      const isBuffering = statusObj?.isBuffering ?? (!isLoaded && isPlaying);
      const didJustFinish = !inSwitchGuard && Boolean(statusObj?.didJustFinish);

      if (
        !inSwitchGuard &&
        (didJustFinish || (isLoaded && duration > 0 && currentTime >= duration - 0.12))
      ) {
        this.hasSignaledEnd = true;
        const finishedUrl = this.currentUrl;
        const finishedMeta = this.currentMetadata;
        this.notifyListeners({
          url: finishedUrl,
          metadata: finishedMeta,
          isPlaying: false,
          isBuffering: false,
          isEnded: true,
          currentTime: 0,
          duration,
        });
        return;
      }

      if (inSwitchGuard && currentTime > 0.5) {
        // Ignore stale currentTime from previous replaced track until native player resets
        return;
      }

      this.notifyListeners({
        url: this.currentUrl,
        metadata: this.currentMetadata || metadata,
        isPlaying,
        isBuffering,
        currentTime: inSwitchGuard ? 0 : currentTime,
        duration: inSwitchGuard ? 0 : duration,
      });
    };

    if (this.player.addListener) {
      this.playerSubscription = this.player.addListener(
        'playbackStatusUpdate',
        handleNativeProgress
      );
    }

    if (this.statusPollInterval) {
      clearInterval(this.statusPollInterval);
    }
    this.statusPollInterval = setInterval(() => {
      if (!this.player || this.hasSignaledEnd) return;
      try {
        handleNativeProgress(null);
      } catch (_) {}
    }, 80);
  }

  async play(sourceOrUrl, metadata = {}) {
    const url = typeof sourceOrUrl === 'string' ? sourceOrUrl : sourceOrUrl?.uri;
    if (!url) return;

    if (this.currentUrl === url && this.isPlaying()) {
      return;
    }

    this.currentUrl = url;
    this.currentMetadata = metadata;
    this.hasSignaledEnd = false;
    this.switchGuardUntil = Date.now() + 280;

    this.notifyListeners({
      url,
      metadata,
      isPlaying: false,
      isBuffering: true,
      currentTime: 0,
      duration: 0,
    });

    // 1. Web Platform Fallback
    if (Platform.OS === 'web' || (typeof window !== 'undefined' && window.Audio)) {
      try {
        if (this.webRafTimer) {
          clearInterval(this.webRafTimer);
          this.webRafTimer = null;
        }
        if (this.webAudio) {
          this.webAudio.pause();
          this.webAudio.onplay = null;
          this.webAudio.onpause = null;
          this.webAudio.onended = null;
          this.webAudio.ontimeupdate = null;
        }

        const cachedAudio = this.webPreloadCache.get(url);
        this.webAudio = cachedAudio || new window.Audio(url);
        if (cachedAudio) {
          this.webAudio.currentTime = 0;
        }
        this.webAudio.playbackRate = this.playbackRate;

        const startWebTicker = () => {
          if (this.webRafTimer) clearInterval(this.webRafTimer);
          this.webRafTimer = setInterval(() => {
            if (!this.webAudio || this.webAudio.paused) return;
            this.notifyListeners({
              url: this.currentUrl,
              metadata: this.currentMetadata,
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
            metadata: this.currentMetadata,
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
            metadata: this.currentMetadata,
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
          this.hasSignaledEnd = true;
          this.notifyListeners({
            url: this.currentUrl,
            metadata: this.currentMetadata,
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
            metadata: this.currentMetadata,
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

    // 2. Native Mobile Platform using expo-audio (reuses player via replace() for fast switching)
    try {
      const expoAudio = await this.getExpoAudio();
      if (expoAudio && expoAudio.createAudioPlayer) {
        if (this.player && this.player.replace) {
          this.player.replace(sourceOrUrl);
        } else {
          this.player = expoAudio.createAudioPlayer(sourceOrUrl, {
            updateInterval: 80,
            keepAudioSessionActive: true,
          });
        }

        if (this.player.setPlaybackRate) {
          try {
            this.player.setPlaybackRate(this.playbackRate, 'high');
          } catch (_) {}
        }

        this.attachNativeListeners(metadata);

        if (this.player.play) {
          this.player.play();
        }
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
      metadata: this.currentMetadata,
      isPlaying: false,
      isBuffering: false,
      currentTime: this.getCurrentTime(),
      duration: this.getDuration(),
    });
  }

  async resume() {
    if (this.webAudio) {
      this.webAudio.playbackRate = this.playbackRate;
      await this.webAudio.play();
    }
    if (this.player) {
      try {
        if (this.player.setPlaybackRate) {
          this.player.setPlaybackRate(this.playbackRate, 'high');
        }
        if (this.player.play) this.player.play();
      } catch (_) {}
    }
    this.notifyListeners({
      url: this.currentUrl,
      metadata: this.currentMetadata,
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
    this.currentMetadata = null;
    this.hasSignaledEnd = false;

    this.notifyListeners({
      url: previousUrl,
      metadata: null,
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
