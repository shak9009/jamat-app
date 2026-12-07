import * as FileSystem from 'expo-file-system/legacy';
import { SURAHS_LIST } from '../data/quranData';
import { quranAudioService } from './quranAudioService';
import { DEFAULT_TAFSEER_ID, TAFSEER_EDITIONS, fetchAyahTafseer } from './tafseerService';

const ARCHIVE_IK_BASE =
  'https://archive.org/download/Tafsir-ibne-kaseer-kathir-urdu-----audio-mp3-cd-iso-image/';

const TTS_CACHE_DIR = FileSystem?.cacheDirectory
  ? `${FileSystem.cacheDirectory}jamat_tafseer_tts/`
  : null;
const OFFLINE_IK_AUDIO_DIR = FileSystem?.documentDirectory
  ? `${FileSystem.documentDirectory}jamat_offline/tafseer_ibn_kathir_audio/`
  : null;

/**
 * Exact MP3 filenames for Tafseer Ibn Kathir (Urdu Complete Audiobook) across Intro + Surahs 1..114.
 */
export const IBN_KATHIR_URDU_AUDIO_FILES = {
  0: '000 - Introduction & Biography.mp3',
  1: '001 - Al-Fatihah ( The Opening ) - سورة الفاتحة.mp3',
  2: '002 - Al-Baqarah ( The Cow ) - سورة البقرة.mp3',
  3: '003 - Al-Imran ( The Family of Imran ) - سورة آل عمران.mp3',
  4: '004 - An-Nisa ( The Women ) - سورة النساء.mp3',
  5: '005 - Al-Maidah ( The Table spread with Food ) - سورة المائدة.mp3',
  6: "006 - Al-An'am ( The Cattle ) - سورة الأنعام.mp3",
  7: "007 - Al-A'raf (The Heights ) - سورة الأعراف.mp3",
  8: '008 - Al-Anfal ( The Spoils of War ) - سورة الأنفال.mp3',
  9: '009 - At-Taubah ( The Repentance ) - سورة التوبة.mp3',
  10: '010 - Yunus ( Jonah ) - سورة يونس.mp3',
  11: '011 - Hud - سورة هود.mp3',
  12: '012 - Yusuf (Joseph ) - سورة يوسف.mp3',
  13: "013 - Ar-Ra'd ( The Thunder ) - سورة الرعد.mp3",
  14: '014 - Ibrahim ( Abraham ) - سورة إبراهيم.mp3',
  15: '015 - Al-Hijr ( The Rocky Tract ) - سورة الحجر.mp3',
  16: '016 - An-Nahl ( The Bees ) - سورة النحل.mp3',
  17: '017 - Al-Isra ( The Night Journey ) - سورة الإسراء.mp3',
  18: '018 - Al-Kahf ( The Cave ) - سورة الكهف.mp3',
  19: '019 - Maryam ( Mary ) - سورة مريم.mp3',
  20: '020 - Taha - سورة طه.mp3',
  21: '021 - Al-Anbiya ( The Prophets ) - سورة الأنبياء.mp3',
  22: '022 - Al-Hajj ( The Pilgrimage ) - سورة الحج.mp3',
  23: "023 - Al-Mu'minoon ( The Believers ) - سورة المؤمنون.mp3",
  24: '024 - An-Noor ( The Light ) - سورة النور.mp3',
  25: '025 - Al-Furqan (The Criterion ) - سورة الفرقان.mp3',
  26: '026 - Ash-Shuara ( The Poets ) - سورة الشعراء.mp3',
  27: '027 - An-Naml (The Ants ) - سورة النمل.mp3',
  28: '028 - Al-Qasas ( The Stories ) - سورة القصص.mp3',
  29: '029 - Al-Ankaboot ( The Spider ) - سورة العنكبوت.mp3',
  30: '030 - Ar-Room ( The Romans ) - سورة الروم.mp3',
  31: '031 - Luqman - سورة لقمان.mp3',
  32: '032 - As-Sajdah ( The Prostration ) - سورة السجدة.mp3',
  33: '033 - Al-Ahzab ( The Combined Forces ) - سورة الأحزاب.mp3',
  34: '034 - Saba ( Sheba ) - سورة سبأ.mp3',
  35: '035 - Fatir ( The Orignator ) - سورة فاطر.mp3',
  36: '036 - Ya-seen - سورة يس.mp3',
  37: '037 - As-Saaffat ( Those Ranges in Ranks ) - سورة الصافات.mp3',
  38: '038 - Sad ( The Letter Sad ) - سورة ص.mp3',
  39: '039 - Az-Zumar ( The Groups ) - سورة الزمر.mp3',
  40: '040 - Ghafir ( The Forgiver God ) - سورة غافر.mp3',
  41: '041 - Fussilat ( Explained in Detail ) - سورة فصلت.mp3',
  42: '042 - Ash-Shura (Consultation ) - سورة الشورى.mp3',
  43: '043 - Az-Zukhruf ( The Gold Adornment ) - سورة الزخرف.mp3',
  44: '044 - Ad-Dukhan ( The Smoke ) - سورة الدخان.mp3',
  45: '045 - Al-Jathiya ( Crouching ) - سورة الجاثية.mp3',
  46: '046 - Al-Ahqaf ( The Curved Sand-hills ) - سورة الأحقاف.mp3',
  47: '047 - Muhammad - سورة محمد.mp3',
  48: '048 - Al-Fath ( The Victory ) - سورة الفتح.mp3',
  49: '049 - Al-Hujurat ( The Dwellings ) - سورة الحجرات.mp3',
  50: '050 - Qaf ( The Letter Qaf ) - سورة ق.mp3',
  51: '051 - Adh-Dhariyat ( The Wind that Scatter ) - سورة الذاريات.mp3',
  52: '052 - At-Tur ( The Mount ) - سورة الطور.mp3',
  53: '053 - An-Najm ( The Star ) - سورة النجم.mp3',
  54: '054 - Al-Qamar ( The Moon ) - سورة القمر.mp3',
  55: '055 - Ar-Rahman ( The Most Graciouse ) - سورة الرحمن.mp3',
  56: "056 - Al-Waqi'ah ( The Event ) - سورة الواقعة.mp3",
  57: '057 - Al-Hadid ( The Iron ) - سورة الحديد.mp3',
  58: '058 - Al-Mujadilah ( She That Disputeth ) - سورة المجادلة.mp3',
  59: '059 - Al-Hashr ( The Gathering ) - سورة الحشر.mp3',
  60: '060 - Al-Mumtahanah ( The Woman to be examined ) - سورة الممتحنة.mp3',
  61: '061 - As-Saff ( The Row ) - سورة الصف.mp3',
  62: "062 - Al-Jumu'ah ( Friday ) - سورة الجمعة.mp3",
  63: '063 - Al-Munafiqoon ( The Hypocrites ) - سورة المنافقون.mp3',
  64: '064 - At-Taghabun ( Mutual Loss & Gain ) - سورة التغابن.mp3',
  65: '065 - At-Talaq ( The Divorce ) - سورة الطلاق.mp3',
  66: '066 - At-Tahrim ( The Prohibition ) - سورة التحريم.mp3',
  67: '067 - Al-Mulk ( Dominion ) - سورة الملك.mp3',
  68: '068 - Al-Qalam ( The Pen ) - سورة القلم.mp3',
  69: '069 - Al-Haaqqah ( The Inevitable ) - سورة الحاقة.mp3',
  70: "070 - Al-Ma'arij (The Ways of Ascent ) - سورة المعارج.mp3",
  71: '071 - Nooh - سورة نوح.mp3',
  72: '072 - Al-Jinn ( The Jinn ) - سورة الجن.mp3',
  73: '073 - Al-Muzzammil (The One wrapped in Garments) - سورة المزمل.mp3',
  74: '074 - Al-Muddaththir ( The One Enveloped ) - سورة المدثر.mp3',
  75: '075 - Al-Qiyamah ( The Resurrection ) - سورة القيامة.mp3',
  76: '076 - Al-Insan ( Man ) - سورة الإنسان.mp3',
  77: '077 - Al-Mursalat ( Those sent forth ) - سورة المرسلات.mp3',
  78: "078 - An-Naba' ( The Great News ) - سورة النبأ.mp3",
  79: "079 - An-Nazi'at ( Those who Pull Out ) - سورة النازعات.mp3",
  80: '080 - Abasa ( He frowned ) - سورة عبس.mp3',
  81: '081 - At-Takwir ( The Overthrowing ) - سورة التكوير.mp3',
  82: '082 - Al-Infitar ( The Cleaving ) - سورة الانفطار.mp3',
  83: '083 - Al-Mutaffifin (Those Who Deal in Fraud) - سورة المطففين.mp3',
  84: '084 - Al-Inshiqaq (The Splitting Asunder) - سورة الانشقاق.mp3',
  85: '085 - Al-Burooj ( The Big Stars ) - سورة البروج.mp3',
  86: '086 - At-Tariq ( The Night-Comer ) - سورة الطارق.mp3',
  87: "087 - Al-A'la ( The Most High ) - سورة الأعلى.mp3",
  88: '088 - Al-Ghashiya ( The Overwhelming ) - سورة الغاشية.mp3',
  89: '089 - Al-Fajr ( The Dawn ) - سورة الفجر.mp3',
  90: '090 - Al-Balad ( The City ) - سورة البلد.mp3',
  91: '091 - Ash-Shams ( The Sun ) - سورة الشمس.mp3',
  92: '092 - Al-Layl ( The Night ) - سورة الليل.mp3',
  93: '093 - Ad-Dhuha ( The Forenoon ) - سورة الضحى.mp3',
  94: '094 - As-Sharh ( The Opening Forth) - سورة الشرح.mp3',
  95: '095 - At-Tin ( The Fig ) - سورة التين.mp3',
  96: "096 - Al-'alaq ( The Clot ) - سورة العلق.mp3",
  97: '097 - Al-Qadr ( The Night of Decree ) - سورة القدر.mp3',
  98: '098 - Al-Bayyinah ( The Clear Evidence ) - سورة البينة.mp3',
  99: '099 - Az-Zalzalah ( The Earthquake ) - سورة الزلزلة.mp3',
  100: "100 - Al-'adiyat ( Those That Run ) - سورة العاديات.mp3",
  101: "101 - Al-Qari'ah ( The Striking Hour ) - سورة القارعة.mp3",
  102: '102 - At-Takathur ( The piling Up ) - سورة التكاثر.mp3',
  103: '103 - Al-Asr ( The Time ) - سورة العصر.mp3',
  104: '104 - Al-Humazah ( The Slanderer ) - سورة الهمزة.mp3',
  105: '105 - Al-Fil ( The Elephant ) - سورة الفيل.mp3',
  106: '106 - Quraish - سورة قريش.mp3',
  107: "107 - Al-Ma'un ( Small Kindnesses ) - سورة الماعون.mp3",
  108: '108 - Al-Kauthor ( A River in Paradise) - سورة الكوثر.mp3',
  109: '109 - Al-Kafiroon ( The Disbelievers ) - سورة الكافرون.mp3',
  110: '110 - An-Nasr ( The Help ) - سورة النصر.mp3',
  111: '111 - Al-Masad ( The Palm Fibre ) - سورة المسد.mp3',
  112: '112 - Al-Ikhlas ( Sincerity ) - سورة الإخلاص.mp3',
  113: '113 - Al-Falaq ( The Daybreak ) - سورة الفلق.mp3',
  114: '114 - An-Nas ( Mankind ) - سورة الناس.mp3',
};

export function getIbnKathirSurahAudioUrl(surahNumber) {
  const num = Math.max(0, Math.min(114, parseInt(surahNumber, 10) || 0));
  const filename = IBN_KATHIR_URDU_AUDIO_FILES[num];
  if (!filename) return null;
  return `${ARCHIVE_IK_BASE}${encodeURIComponent(filename)}`;
}

async function ensureDir(dir) {
  if (!dir) return false;
  try {
    const info = await FileSystem.getInfoAsync(dir);
    if (!info.exists) {
      await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
    }
    return true;
  } catch (_) {
    return false;
  }
}

export async function getOfflineIbnKathirSurahAudioPath(surahNumber) {
  const num = Math.max(0, Math.min(114, parseInt(surahNumber, 10) || 0));
  if (!OFFLINE_IK_AUDIO_DIR) return null;
  const path = `${OFFLINE_IK_AUDIO_DIR}ik_surah_${num}.mp3`;
  try {
    const info = await FileSystem.getInfoAsync(path);
    if (info.exists && (info.size || 0) > 4096) return path;
  } catch (_) {}
  return null;
}

export async function downloadIbnKathirSurahAudioOffline(surahNumber, onProgress) {
  const num = Math.max(0, Math.min(114, parseInt(surahNumber, 10) || 0));
  const url = getIbnKathirSurahAudioUrl(num);
  if (!url || !OFFLINE_IK_AUDIO_DIR) throw new Error('Audio unavailable');
  await ensureDir(OFFLINE_IK_AUDIO_DIR);
  const dest = `${OFFLINE_IK_AUDIO_DIR}ik_surah_${num}.mp3`;
  onProgress?.(5);
  const res = await FileSystem.downloadAsync(url, dest);
  if (res.status < 200 || res.status >= 400) {
    throw new Error(`Download failed (HTTP ${res.status})`);
  }
  onProgress?.(100);
  return dest;
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function getTtsLangForEdition(editionId = DEFAULT_TAFSEER_ID) {
  if (editionId === 'en-tafisr-ibn-kathir') return 'en';
  if (editionId === 'ar-tafsir-ibn-kathir') return 'ar';
  // Urdu and Roman editions of Ibn Kathir speak natural Urdu
  return 'ur';
}

export function splitTextIntoTtsChunks(text, maxLen = 165) {
  const clean = String(text || '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return [];

  // Split around Urdu/Arabic/English sentence punctuation cleanly
  const rawParts = clean.split(/(?<=[۔.?!؛\n])\s+/);
  const chunks = [];
  let buf = '';

  const flush = () => {
    const trimmed = buf.trim();
    if (trimmed) chunks.push(trimmed);
    buf = '';
  };

  for (const part of rawParts) {
    if (!part) continue;
    if (part.length > maxLen) {
      flush();
      const subClauses = part.split(/(?<=[،,;:])\s+/);
      for (const clause of subClauses) {
        if (clause.length <= maxLen) {
          if (buf && buf.length + clause.length + 1 > maxLen) flush();
          buf = buf ? `${buf} ${clause}` : clause;
        } else {
          flush();
          const words = clause.split(/\s+/);
          for (const w of words) {
            if (buf && buf.length + w.length + 1 > maxLen) flush();
            buf = buf ? `${buf} ${w}` : w;
          }
          flush();
        }
      }
      flush();
      continue;
    }

    if (buf && buf.length + part.length + 1 > maxLen) {
      flush();
    }
    buf = buf ? `${buf} ${part}` : part;
  }
  flush();
  return chunks;
}

async function resolveTtsChunkUri(chunkText, lang = 'ur') {
  const clean = String(chunkText || '').trim();
  if (!clean) return null;

  const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(
    lang
  )}&q=${encodeURIComponent(clean)}`;

  if (!TTS_CACHE_DIR) return url;
  const ready = await ensureDir(TTS_CACHE_DIR);
  if (!ready) return url;

  const filePath = `${TTS_CACHE_DIR}tts_${lang}_${hashString(clean)}.mp3`;
  try {
    const info = await FileSystem.getInfoAsync(filePath);
    if (info.exists && (info.size || 0) > 400) {
      return filePath;
    }
    const dl = await FileSystem.downloadAsync(url, filePath, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36',
      },
    });
    if (dl.status >= 200 && dl.status < 400) {
      return filePath;
    }
  } catch (_) {}
  return url;
}

class TafseerAudioCoordinator {
  constructor() {
    this.listeners = new Set();
    this.state = {
      active: false,
      isPlaying: false,
      isLoading: false,
      mode: null, // 'ayah_tts' | 'surah_mp3'
      editionId: null,
      editionLabel: '',
      title: '',
      subtitle: '',
      surahNumber: null,
      ayahNumber: null,
      chunks: [],
      lang: 'ur',
      chunkIndex: 0,
      totalChunks: 0,
      currentTime: 0,
      duration: 0,
      playbackRate: quranAudioService.getPlaybackRate(),
    };
    this.sessionNonce = 0;

    quranAudioService.subscribeStatus((audioStatus) => {
      if (!audioStatus || audioStatus.metadata?.type !== 'tafseer') {
        if (this.state.active && audioStatus?.isStopped) {
          this.resetState();
        }
        return;
      }

      if (audioStatus.metadata?.nonce !== this.sessionNonce) return;

      if (audioStatus.isEnded) {
        if (
          this.state.mode === 'ayah_tts' &&
          this.state.chunkIndex + 1 < this.state.chunks.length
        ) {
          this.playChunkAt(this.state.chunkIndex + 1);
          return;
        }
        // Finished whole Ayah or Surah audio cleanly
        this.resetState();
        return;
      }

      this.state = {
        ...this.state,
        isPlaying: Boolean(audioStatus.isPlaying),
        isLoading: Boolean(audioStatus.isBuffering),
        currentTime: audioStatus.currentTime || 0,
        duration: audioStatus.duration || 0,
        playbackRate: audioStatus.playbackRate || this.state.playbackRate,
      };
      this.emit();
    });
  }

  emit() {
    const snap = { ...this.state };
    this.listeners.forEach((cb) => {
      try {
        cb(snap);
      } catch (_) {}
    });
  }

  subscribe(listener) {
    this.listeners.add(listener);
    listener({ ...this.state });
    return () => this.listeners.delete(listener);
  }

  getState() {
    return { ...this.state };
  }

  resetState() {
    this.sessionNonce += 1;
    this.state = {
      active: false,
      isPlaying: false,
      isLoading: false,
      mode: null,
      editionId: null,
      editionLabel: '',
      title: '',
      subtitle: '',
      surahNumber: null,
      ayahNumber: null,
      chunks: [],
      lang: 'ur',
      chunkIndex: 0,
      totalChunks: 0,
      currentTime: 0,
      duration: 0,
      playbackRate: quranAudioService.getPlaybackRate(),
    };
    this.emit();
  }

  async stop() {
    this.resetState();
    await quranAudioService.stop();
  }

  async pause() {
    await quranAudioService.pause();
  }

  async resume() {
    await quranAudioService.resume();
  }

  async setRate(rate) {
    await quranAudioService.setPlaybackRate(rate);
    this.state = { ...this.state, playbackRate: quranAudioService.getPlaybackRate() };
    this.emit();
  }

  async seekSeconds(sec) {
    await quranAudioService.seek(sec);
  }

  async playChunkAt(idx) {
    if (!this.state.active || this.state.mode !== 'ayah_tts') return;
    if (idx < 0 || idx >= this.state.chunks.length) {
      await this.stop();
      return;
    }

    const myNonce = this.sessionNonce;
    this.state = {
      ...this.state,
      chunkIndex: idx,
      isLoading: true,
      subtitle: `Part ${idx + 1} of ${this.state.chunks.length} • ${this.state.editionLabel}`,
    };
    this.emit();

    const chunkText = this.state.chunks[idx];
    const uri = await resolveTtsChunkUri(chunkText, this.state.lang);
    if (this.sessionNonce !== myNonce || !uri) return;

    // Preload next chunk seamlessly while this chunk plays
    if (idx + 1 < this.state.chunks.length) {
      resolveTtsChunkUri(this.state.chunks[idx + 1], this.state.lang).catch(() => {});
    }

    await quranAudioService.play(uri, {
      type: 'tafseer',
      mode: 'ayah_tts',
      nonce: myNonce,
      surahNumber: this.state.surahNumber,
      ayahNumber: this.state.ayahNumber,
      chunkIndex: idx,
      totalChunks: this.state.chunks.length,
      title: this.state.title,
      reciter: this.state.editionLabel,
    });
  }

  async skipChunk(delta) {
    if (!this.state.active || this.state.mode !== 'ayah_tts') return;
    const nextIdx = Math.max(0, Math.min(this.state.chunks.length - 1, this.state.chunkIndex + delta));
    await this.playChunkAt(nextIdx);
  }

  /**
   * Speaks an Ayah's Tafseer Ibn Kathir sentence by sentence.
   * For Roman Ibn Kathir, automatically reads the underlying Urdu text cleanly in Urdu voice.
   */
  async playAyahTafseer({
    surahNumber,
    ayahNumber,
    editionId = DEFAULT_TAFSEER_ID,
    displayedText = '',
  }) {
    const resolvedId =
      String(editionId || '').includes('as-saadi') || String(editionId || '').includes('taiseer')
        ? 'ur-tafseer-ibn-e-kaseer'
        : editionId;
    const editionMeta = TAFSEER_EDITIONS.find((e) => e.id === resolvedId) || TAFSEER_EDITIONS[0];
    const surahMeta = SURAHS_LIST.find((s) => s.number === Number(surahNumber));
    const speechEditionId = editionMeta.sourceSlug || editionMeta.id;
    const lang = getTtsLangForEdition(editionMeta.id);

    this.sessionNonce += 1;
    const myNonce = this.sessionNonce;

    this.state = {
      active: true,
      isPlaying: false,
      isLoading: true,
      mode: 'ayah_tts',
      editionId: editionMeta.id,
      editionLabel: editionMeta.headerTitle || editionMeta.label,
      title: `${editionMeta.headerTitle || editionMeta.title}`,
      subtitle: `Preparing Surah ${surahMeta?.englishName || surahNumber} (${surahNumber}:${ayahNumber})...`,
      surahNumber: Number(surahNumber),
      ayahNumber: Number(ayahNumber),
      chunks: [],
      lang,
      chunkIndex: 0,
      totalChunks: 0,
      currentTime: 0,
      duration: 0,
      playbackRate: quranAudioService.getPlaybackRate(),
    };
    this.emit();

    let textToSpeak = editionMeta.sourceSlug ? '' : displayedText;
    if (!textToSpeak) {
      textToSpeak = await fetchAyahTafseer(surahNumber, ayahNumber, speechEditionId);
    }
    if (this.sessionNonce !== myNonce) return false;

    const chunks = splitTextIntoTtsChunks(textToSpeak);
    if (!chunks.length) {
      this.resetState();
      return false;
    }

    this.state = {
      ...this.state,
      chunks,
      totalChunks: chunks.length,
    };
    await this.playChunkAt(0);
    return true;
  }

  /**
   * Plays complete Urdu Surah Audiobook MP3 for Tafseer Ibn Kathir (Surahs 1..114 + Intro 0).
   * Automatically uses offline MP3 if downloaded, otherwise streams directly from Archive.org.
   */
  async playIbnKathirSurahMp3(surahNumber) {
    const num = Math.max(0, Math.min(114, parseInt(surahNumber, 10) || 0));
    const surahMeta = num > 0 ? SURAHS_LIST.find((s) => s.number === num) : null;
    const offlinePath = await getOfflineIbnKathirSurahAudioPath(num);
    const sourceUri = offlinePath || getIbnKathirSurahAudioUrl(num);
    if (!sourceUri) throw new Error('Audio track unavailable for this Surah.');

    this.sessionNonce += 1;
    const myNonce = this.sessionNonce;
    const trackLabel =
      num === 0
        ? 'Muqaddamah (Introduction)'
        : `${surahMeta?.englishName || `Surah ${num}`} (${surahMeta?.name || ''})`;

    this.state = {
      active: true,
      isPlaying: false,
      isLoading: true,
      mode: 'surah_mp3',
      editionId: 'ur-tafseer-ibn-e-kaseer',
      editionLabel: offlinePath ? 'Tafseer Ibn Kathir • Offline Urdu Audio' : 'Tafseer Ibn Kathir • Urdu Audio',
      title: `Tafseer Ibn Kathir — ${trackLabel}`,
      subtitle: offlinePath ? 'Playing offline Urdu audiobook' : 'Streaming complete Surah Tafseer (Urdu)',
      surahNumber: num,
      ayahNumber: null,
      chunks: [],
      lang: 'ur',
      chunkIndex: 0,
      totalChunks: 0,
      currentTime: 0,
      duration: 0,
      playbackRate: quranAudioService.getPlaybackRate(),
    };
    this.emit();

    await quranAudioService.play(sourceUri, {
      type: 'tafseer',
      mode: 'surah_mp3',
      nonce: myNonce,
      surahNumber: num,
      title: this.state.title,
      reciter: 'Tafseer Ibn Kathir (Urdu)',
    });
    return true;
  }
}

export const tafseerAudioService = new TafseerAudioCoordinator();
export default tafseerAudioService;
