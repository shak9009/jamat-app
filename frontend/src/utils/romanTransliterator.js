/**
 * Converts Urdu / Arabic Tafseer text into readable Roman English (Roman Urdu).
 * Uses a curated vocabulary dictionary for high-frequency Tafseer/Islamic terms
 * and Urdu grammar words, with rule-based transliteration fallback for all others.
 */

const COMMON_URDU_ROMAN_WORDS = {
  // Islamic / Quranic / Tafseer terms
  'اللہ': 'Allah',
  'للہ': 'Lillah',
  'باللہ': 'Billah',
  'رسول': 'Rasool',
  'رسولوں': 'Rasoolon',
  'نبی': 'Nabi',
  'انبیاء': 'Anbiya',
  'قرآن': 'Quran',
  'قران': 'Quran',
  'آیت': 'Ayat',
  'آیات': 'Ayat',
  'سورت': 'Surah',
  'سورۃ': 'Surah',
  'سورہ': 'Surah',
  'سورة': 'Surah',
  'سورتوں': 'Sooraton',
  'تفسیر': 'Tafseer',
  'ابن': 'Ibn',
  'کثیر': 'Kaseer',
  'حضرت': 'Hazrat',
  'صحابہ': 'Sahaba',
  'صحابی': 'Sahabi',
  'رضی': 'Razi',
  'عنہ': 'Anhu',
  'عنہا': 'Anha',
  'عنہم': 'Anhum',
  'صلی': 'Sallallahu',
  'علیہ': 'Alaihi',
  'وسلم': 'Wasallam',
  'صلعم': 'Sallallahu Alaihi Wasallam',
  'السلام': 'Assalam',
  'رحمہ': 'Rahimahullah',
  'رحمتہ': 'Rahmatullah',
  'رحمۃ': 'Rahmat',
  'تعالیٰ': "Ta'ala",
  'تعالی': "Ta'ala",
  'سبحانہ': 'Subhanahu',
  'حدیث': 'Hadith',
  'احادیث': 'Ahadith',
  'روایت': 'riwayat',
  'علماء': 'Ulama',
  'عالم': 'Aalim',
  'سلف': 'Salaf',
  'متاخرین': 'Mutaakhireen',
  'کتاب': 'Kitab',
  'بسم': 'Bism',
  'الرحمن': 'ir-Rahman',
  'الرحیم': 'ir-Rahim',
  'الکرسی': 'Al-Kursi',
  'فاتحہ': 'Fatihah',
  'نمل': 'Naml',
  'بقرہ': 'Baqarah',
  'اخلاص': 'Ikhlas',
  'عظیم': 'Azeem',
  'عظمت': 'azmat',
  'حکمت': 'hikmat',
  'عزت': 'izzat',
  'رحمت': 'rehmat',
  'برکت': 'barkat',
  'مغفرت': 'maghfirat',
  'ہدایت': 'hidayat',
  'گناہ': 'gunah',
  'ثواب': 'sawab',
  'عذاب': 'azaab',
  'جنت': 'Jannat',
  'جہنم': 'Jahannam',
  'دوزخ': 'Dozakh',
  'قیامت': 'Qiyamat',
  'آخرت': 'Aakhirat',
  'دنیا': 'dunya',
  'ایمان': 'imaan',
  'اسلام': 'Islam',
  'مسلمان': 'Musalman',
  'مومن': 'Momin',
  'مؤمن': 'Momin',
  'مومنین': 'Momineen',
  'کافر': 'Kafir',
  'کفار': 'Kuffar',
  'منافق': 'Munafiq',
  'مشرک': 'Mushrik',
  'توحید': 'Tauheed',
  'شرک': 'Shirk',
  'وحدہ': 'Wahdahu',
  'شریک': 'Shareek',
  'الوہیت': 'Uloohiyat',
  'معبود': 'Mabood',
  'عبادت': 'ibadat',
  'دعا': 'dua',
  'نماز': 'Namaz',
  'روزہ': 'Roza',
  'زکوٰۃ': 'Zakat',
  'حج': 'Hajj',
  'فرشتے': 'farishte',
  'فرشتہ': 'farishta',
  'شیطان': 'Shaitan',
  'ابلیس': 'Iblees',
  'یہود': 'Yahood',
  'نصرانی': 'Nasrani',
  'مجوسی': 'Majoosi',
  'صحیح': 'Sahih',
  'مسلم': 'Muslim',
  'بخاری': 'Bukhari',
  'مسند': 'Musnad',
  'احمد': 'Ahmad',
  'ترمذی': 'Tirmizi',
  'داؤد': 'Dawood',
  'نسائی': 'Nasai',
  'سنن': 'Sunan',
  'شریف': 'Shareef',
  'ابو': 'Abu',
  'عباس': 'Abbas',
  'عکرمہ': 'Ikramah',
  'ابی': 'Ubai',
  'کعب': 'Kaab',
  'عزیر': 'Uzair',
  'عزیز': 'Uzair',
  'مسیح': 'Masih',
  'عرش': 'Arsh',
  'حقیقی': 'haqeeqi',
  'تقدیس': 'taqdees',
  'بادشاہ': 'Badshah',
  'بت': 'but',
  'پرست': 'parast',
  'پرستش': 'parastish',
  'سورج': 'sooraj',
  'چاند': 'chand',

  // High-frequency Urdu grammar, pronouns, connectors, verbs
  'ہے': 'hai',
  'ہیں': 'hain',
  'ہو': 'ho',
  'ہوا': 'hua',
  'ہوئی': 'hui',
  'ہوئے': 'hue',
  'ہوتا': 'hota',
  'ہوتی': 'hoti',
  'ہوتے': 'hote',
  'ہوگا': 'hoga',
  'ہوگی': 'hogi',
  'ہوں': 'hoon',
  'ہوچکی': 'ho chuki',
  'ہوچکا': 'ho chuka',
  'تھا': 'tha',
  'تھی': 'thi',
  'تھے': 'the',
  'تھیں': 'thin',
  'کا': 'ka',
  'کی': 'ki',
  'کے': 'ke',
  'کو': 'ko',
  'سے': 'se',
  'میں': 'mein',
  'پر': 'par',
  'نے': 'ne',
  'اور': 'aur',
  'یا': 'ya',
  'کہ': 'ke',
  'اس': 'is',
  'اسی': 'isi',
  'اسے': 'use',
  'یہ': 'yeh',
  'یہی': 'yahi',
  'وہ': 'woh',
  'وہی': 'wohi',
  'ان': 'un',
  'انہیں': 'unhein',
  'انہوں': 'unhon',
  'اپنے': 'apne',
  'اپنی': 'apni',
  'اپنا': 'apna',
  'ایک': 'ek',
  'دو': 'do',
  'تین': 'teen',
  'چار': 'chaar',
  'سب': 'sab',
  'کچھ': 'kuch',
  'کوئی': 'koi',
  'کون': 'kaun',
  'نہیں': 'nahi',
  'نہ': 'na',
  'بھی': 'bhi',
  'ہی': 'hi',
  'تو': 'to',
  'جب': 'jab',
  'تب': 'tab',
  'جو': 'jo',
  'جس': 'jis',
  'جن': 'jin',
  'کس': 'kis',
  'کب': 'kab',
  'کیا': 'kya',
  'کیوں': 'kyun',
  'کیونکہ': 'kyunke',
  'اگر': 'agar',
  'لیکن': 'lekin',
  'مگر': 'magar',
  'بلکہ': 'balkeh',
  'البتہ': 'albatta',
  'یعنی': 'yaani',
  'صرف': 'sirf',
  'اب': 'ab',
  'پھر': 'phir',
  'تک': 'tak',
  'ساتھ': 'saath',
  'پاس': 'paas',
  'بعد': 'baad',
  'پہلے': 'pehle',
  'اوپر': 'upar',
  'نیچے': 'neeche',
  'اندر': 'andar',
  'باہر': 'bahar',
  'طرح': 'tarah',
  'جیسے': 'jaise',
  'ویسے': 'waise',
  'ایسا': 'aisa',
  'ایسی': 'aisi',
  'ایسے': 'aise',
  'بہت': 'bohot',
  'زیادہ': 'zyada',
  'کم': 'kam',
  'بڑا': 'bara',
  'بڑی': 'bari',
  'بڑے': 'bare',
  'خود': 'khud',
  'ہر': 'har',
  'یہاں': 'yahan',
  'وہاں': 'wahan',
  'جہاں': 'jahan',
  'کہاں': 'kahan',
  'دوسری': 'doosri',
  'دوسرے': 'doosre',
  'پہلی': 'pehli',
  'پہلا': 'pehla',
  'جواب': 'jawab',
  'سوال': 'sawal',
  'موجود': 'maujood',
  'اتفاق': 'ittefaq',
  'اختلاف': 'ikhtilaf',
  'شروع': 'shuru',
  'ختم': 'khatam',
  'نازل': 'nazil',
  'اتاری': 'utari',
  'اتارا': 'utara',
  'فرمایا': 'farmaya',
  'فرماتے': 'farmate',
  'فرماتا': 'farmata',
  'دیتے': 'dete',
  'دیتا': 'deta',
  'دیا': 'diya',
  'کرتے': 'karte',
  'کرتا': 'karta',
  'کرتی': 'karti',
  'کیا': 'kiya',
  'کریں': 'karein',
  'جانتے': 'jaante',
  'بتایا': 'bataya',
  'لکھا': 'likha',
  'لکھی': 'likhi',
  'پڑھا': 'parha',
  'پڑھتے': 'parhte',
  'کہا': 'kaha',
  'کہتے': 'kehte',
  'کہتا': 'kehta',
  'کہہ': 'keh',
  'بیان': 'bayan',
  'ذکر': 'zikr',
  'معنی': 'maani',
  'لفظ': 'lafz',
  'جملہ': 'jumla',
  'سند': 'sanad',
  'وجہ': 'wajah',
  'بار': 'baar',
  'بات': 'baat',
  'کام': 'kaam',
  'کاموں': 'kaamon',
  'نام': 'naam',
  'ہاتھ': 'haath',
  'جان': 'jaan',
  'زبان': 'zuban',
  'علم': 'ilm',
  'مبارک': 'mubarak',
  'قسم': 'qasam',
  'آپ': 'Aap',
  'تم': 'tum',
  'ہم': 'hum',
  'میں': 'mein',
  'مجھے': 'mujhe',
  'تجھے': 'tujhe',
  'تیرا': 'tera',
  'میرا': 'mera',
  'میری': 'meri',
  'میرے': 'mere',
  'ہمارا': 'hamara',
  'ہماری': 'hamari',
  'ہمارے': 'hamare',
  'تمہارا': 'tumhara',
  'تمہاری': 'tumhari',
  'انکا': 'unka',
  'انکی': 'unki',
  'انکے': 'unke',
  'اسکا': 'uska',
  'اسکی': 'uski',
  'اسکے': 'uske',
  'والا': 'wala',
  'والی': 'wali',
  'والے': 'wale',
  'لئے': 'liye',
  'لیے': 'liye',
  'سی': 'si',
  'سا': 'sa',
  'سے': 'se',
  'اے': 'Ae',
  'لوگ': 'log',
  'لوگوں': 'logon',
  'صاحب': 'Sahib',
  'آتا': 'aata',
  'آتی': 'aati',
  'آتے': 'aate',
  'آیا': 'aaya',
  'آئی': 'aayi',
  'آئے': 'aaye',
  'گیا': 'gaya',
  'گئی': 'gayi',
  'گئے': 'gaye',
  'دیکھا': 'dekha',
  'سنا': 'suna',
  'پوچھا': 'poochha',
  'دریافت': 'daryaft',
  'جزو': 'juz',
  'مستقل': 'mustaqil',
  'علیحدہ': 'alahida',
  'تفصیل': 'tafseel',
  'جگہ': 'jagah',
  'قسمیہ': 'qasmiya',
  'پچھلا': 'pichhla',
  'کھجور': 'khajoor',
  'بوری': 'bori',
  'حاضر': 'haazir',
  'حضور': 'Huzoor',
  'بیٹے': 'bete',
  'بیٹا': 'beta',
  'ذات': 'zaat',
  'پاک': 'Paak',
  'صفتوں': 'sifaton',
  'صفات': 'sifaat',
  'یکتا': 'yakta',
  'بےنظیر': 'benazeer',
  'واحد': 'Wahid',
  'احد': 'Ahad',
  'ہمسر': 'hamsar',
  'وزیر': 'wazeer',
  'برابر': 'barabar',
  'سوا': 'siwa',
  'اطلاق': 'itlaq',
  'تدبر': 'tadabbur',
  'تعارف': 'taaruf',
  'بزبان': 'ba-zuban',
  'تر': 'tar',
};

const ASPIRATED_DIGRAPHS = {
  'بھ': 'bh',
  'پھ': 'ph',
  'تھ': 'th',
  'ٹھ': 'th',
  'جھ': 'jh',
  'چھ': 'chh',
  'دھ': 'dh',
  'ڈھ': 'dh',
  'ڑھ': 'rh',
  'کھ': 'kh',
  'گھ': 'gh',
};

const CHAR_MAP = {
  'آ': 'aa',
  'أ': 'a',
  'إ': 'i',
  'ا': 'a',
  'ب': 'b',
  'پ': 'p',
  'ت': 't',
  'ٹ': 't',
  'ث': 's',
  'ج': 'j',
  'چ': 'ch',
  'ح': 'h',
  'خ': 'kh',
  'د': 'd',
  'ڈ': 'd',
  'ذ': 'z',
  'ر': 'r',
  'ڑ': 'r',
  'ز': 'z',
  'ژ': 'zh',
  'س': 's',
  'ش': 'sh',
  'ص': 's',
  'ض': 'z',
  'ط': 't',
  'ظ': 'z',
  'ع': 'a',
  'غ': 'gh',
  'ف': 'f',
  'ق': 'q',
  'ک': 'k',
  'ك': 'k',
  'گ': 'g',
  'ل': 'l',
  'م': 'm',
  'ن': 'n',
  'ں': 'n',
  'و': 'o',
  'ؤ': 'o',
  'ہ': 'h',
  'ھ': 'h',
  'ۃ': 't',
  'ة': 't',
  'ء': "'",
  'ئ': 'i',
  'ی': 'i',
  'ي': 'i',
  'ى': 'a',
  'ے': 'e',
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
  '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
  '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
};

function normalizeArabicUrduToken(word) {
  return word
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/\u0643/g, 'ک')
    .replace(/\u064A/g, 'ی')
    .replace(/\u0649/g, 'ی')
    .replace(/\u0629/g, 'ۃ')
    .replace(/\u06C3/g, 'ۃ')
    .replace(/[\u0623\u0625\u0671]/g, 'ا');
}

function transliterateWordFallback(rawWord) {
  const norm = normalizeArabicUrduToken(rawWord);
  if (!norm) return '';
  if (COMMON_URDU_ROMAN_WORDS[norm]) return COMMON_URDU_ROMAN_WORDS[norm];

  // Handle Arabic Al- prefix on unknown words
  let prefix = '';
  let work = norm;
  if (work.startsWith('ال') && work.length > 3) {
    prefix = 'Al-';
    work = work.slice(2);
  }

  let out = '';
  for (let i = 0; i < work.length; i += 1) {
    const pair = work.slice(i, i + 2);
    if (ASPIRATED_DIGRAPHS[pair]) {
      out += ASPIRATED_DIGRAPHS[pair];
      i += 1;
      continue;
    }

    const ch = work[i];
    const next = work[i + 1] || '';

    if (ch === 'و') {
      out += i === 0 || (next && 'اویےآ'.includes(next)) ? 'w' : 'o';
      continue;
    }
    if (ch === 'ی') {
      out += i === 0 ? 'y' : next && 'اویےآ'.includes(next) ? 'y' : 'i';
      continue;
    }
    if (ch === 'ا') {
      out += i === 0 && work.length > 2 ? 'a' : 'a';
      continue;
    }
    if (ch === 'ہ' && i === work.length - 1 && work.length > 2) {
      out += 'a';
      continue;
    }
    if (ch === 'ع') {
      out += i === 0 ? 'a' : i === work.length - 1 ? '' : 'a';
      continue;
    }

    out += CHAR_MAP[ch] ?? ch;
  }

  // Insert subtle vowel break in long consonant-only runs (e.g., 3+ consonants)
  out = out.replace(/([bcdfghjklmnpqrstvwxyz])([bcdfghjklmnpqrstvwxyz])([bcdfghjklmnpqrstvwxyz])/gi, (m, a, b, c) => {
    const pair = (a + b).toLowerCase();
    if (['kh', 'sh', 'gh', 'ch', 'th', 'bh', 'ph', 'dh', 'jh'].includes(pair)) {
      return a + b + 'a' + c;
    }
    return a + 'a' + b + c;
  });

  return prefix + out;
}

export function transliterateUrduToRoman(rawText) {
  if (!rawText || typeof rawText !== 'string') return '';

  const preprocessed = rawText
    .replace(/بسم\s+الل[ہه]/g, 'Bismillah')
    .replace(/\uFDFA/g, ' (Sallallahu Alaihi Wasallam) ')
    .replace(/\u0613/g, ' (RaziAllahu Anhu) ')
    .replace(/\u0612/g, ' (Rahimahullah) ')
    .replace(/\u0611/g, ' (Alaihis Salam) ')
    .replace(/۔/g, '. ')
    .replace(/،/g, ', ')
    .replace(/؟/g, '? ')
    .replace(/؛/g, '; ')
    .replace(/[٭\*]+/g, ' ');

  const lines = preprocessed.split('\n');
  const romanLines = lines.map((line) => {
    const tokens = line.trim().split(/\s+/).filter(Boolean);
    const converted = tokens.map((tok) => {
      const m = tok.match(/^([\(\[\{"'«“]*)([^\(\)\[\]\{\}"'«»“”\.,;:!\?]+)([\)\]\}"'»”\.,;:!\?]*)$/);
      if (!m) {
        return tok.replace(/[۰-۹٠-٩]/g, (d) => CHAR_MAP[d] || d);
      }
      const [, leadPunct, core, trailPunct] = m;
      if (!/[\u0600-\u06FF]/.test(core)) {
        return tok;
      }
      const normalizedCore = normalizeArabicUrduToken(core);
      const romanCore =
        COMMON_URDU_ROMAN_WORDS[core] ||
        COMMON_URDU_ROMAN_WORDS[normalizedCore] ||
        transliterateWordFallback(core);

      return `${leadPunct}${romanCore}${trailPunct}`;
    });

    return converted
      .join(' ')
      .replace(/\s+([\.,;:!\?\)])/g, '$1')
      .replace(/(\()\s+/g, '$1')
      .replace(/ {2,}/g, ' ')
      .trim();
  });

  return romanLines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/(^|[.!?]\s+|\n)([a-z])/g, (_, sep, ch) => `${sep}${ch.toUpperCase()}`)
    .trim();
}
