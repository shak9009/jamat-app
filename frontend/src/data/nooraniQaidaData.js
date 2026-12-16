/**
 * Offline-first Noorani Qaida & Aasan Tajweed curriculum data.
 *
 * Book source for Aasan Tajweed section:
 *   "آسان تجوید" (Aasan Tajweed) by Salma Kaukab (سلمیٰ کوکب)
 *   1st Edition Jan 2001 / 2nd Edition Jan 2003 — Asian Traders, Lahore.
 *
 * Structured cleanly as lightweight JS data (no bulky scanned PDF bundled).
 */

export const AASAN_TAJWEED_BOOK_META = {
  titleUrdu: 'آسان تجوید',
  titleEnglish: 'Aasan Tajweed',
  authorUrdu: 'سلمیٰ کوکب',
  authorEnglish: 'Salma Kaukab',
  publisher: 'Asian Traders, Lahore (1st Ed. Jan 2001 / 2nd Ed. Jan 2003)',
  totalLessons: 22,
};

/**
 * Tab 1: Noorani Qaida (نورانی قاعدہ) — 17 progressive Takhtis
 */
export const NOORANI_QAIDA_LESSONS = [
  {
    id: 'nq-1',
    number: '1',
    badge: 'Takhti 1',
    title: 'Individual Letters (Mufradat)',
    urduTitle: 'تختی ۱ — حروفِ مفردات',
    category: 'Foundations',
    summaryEnglish:
      'Learn all 29 Arabic letters individually. Heavy (Musta‘liyah) letters are highlighted with a gold note.',
    summaryRoman:
      '29 Arbi huroof ko alag-alag sahi makhraj aur mota/bareek ada karne ki mashq karein.',
    summaryUrdu: 'قرآنِ مجید کے تمام ۲۹ حروف کو صحیح مخرج اور تلفظ کے ساتھ الگ الگ پڑھیں۔',
    tiles: [
      { arabic: 'ا', name: 'Alif', roman: 'Alif', urdu: 'الف', note: 'Bareek / Empty mouth' },
      { arabic: 'ب', name: 'Baa', roman: 'Baa', urdu: 'با', note: 'Lips (wet part)' },
      { arabic: 'ت', name: 'Taa', roman: 'Taa', urdu: 'تا', note: 'Light / Bareek' },
      { arabic: 'ث', name: 'Thaa', roman: 'Saa (narm)', urdu: 'ثا', note: 'Soft tip of tongue' },
      { arabic: 'ج', name: 'Jeem', roman: 'Jeem', urdu: 'جیم', note: 'Middle tongue' },
      { arabic: 'ح', name: 'Haa', roman: 'Haa (halq)', urdu: 'حا', note: 'Middle throat' },
      { arabic: 'خ', name: 'Khaa', roman: 'Khaa', urdu: 'خا', note: 'Heavy • Upper throat', heavy: true },
      { arabic: 'د', name: 'Daal', roman: 'Daal', urdu: 'دال', note: 'Tip to upper gum' },
      { arabic: 'ذ', name: 'Dhaal', roman: 'Zaal (narm)', urdu: 'ذال', note: 'Soft tip of tongue' },
      { arabic: 'ر', name: 'Raa', roman: 'Raa', urdu: 'را', note: 'Sometimes heavy', heavy: true },
      { arabic: 'ز', name: 'Zaa', roman: 'Zaa (seeti)', urdu: 'زا', note: 'Whistle sound' },
      { arabic: 'س', name: 'Seen', roman: 'Seen', urdu: 'سین', note: 'Light whistle' },
      { arabic: 'ش', name: 'Sheen', roman: 'Sheen', urdu: 'شین', note: 'Middle tongue' },
      { arabic: 'ص', name: 'Saad', roman: 'Saad', urdu: 'صاد', note: 'Heavy whistle', heavy: true },
      { arabic: 'ض', name: 'Daad', roman: 'Daad / Zaad', urdu: 'ضاد', note: 'Heavy • Side of tongue', heavy: true },
      { arabic: 'ط', name: 'Taa (Heavy)', roman: 'Taa (mota)', urdu: 'طا', note: 'Heavy', heavy: true },
      { arabic: 'ظ', name: 'Zaa (Heavy)', roman: 'Zaa (mota)', urdu: 'ظا', note: 'Heavy & soft', heavy: true },
      { arabic: 'ع', name: 'Ayn', roman: 'Ayn', urdu: 'عین', note: 'Middle throat' },
      { arabic: 'غ', name: 'Ghayn', roman: 'Ghayn', urdu: 'غین', note: 'Heavy • Upper throat', heavy: true },
      { arabic: 'ف', name: 'Faa', roman: 'Faa', urdu: 'فا', note: 'Teeth to lower lip' },
      { arabic: 'ق', name: 'Qaaf', roman: 'Qaaf (mota)', urdu: 'قاف', note: 'Heavy • Back tongue', heavy: true },
      { arabic: 'ك', name: 'Kaaf', roman: 'Kaaf (bareek)', urdu: 'کاف', note: 'Light • Back tongue' },
      { arabic: 'ل', name: 'Laam', roman: 'Laam', urdu: 'لام', note: 'Blade of tongue' },
      { arabic: 'م', name: 'Meem', roman: 'Meem', urdu: 'میم', note: 'Lips (dry part)' },
      { arabic: 'ن', name: 'Noon', roman: 'Noon', urdu: 'نون', note: 'Tip of tongue + nasal' },
      { arabic: 'و', name: 'Waw', roman: 'Waw', urdu: 'واو', note: 'Round the lips' },
      { arabic: 'ه', name: 'Haa', roman: 'Haa (seena)', urdu: 'ہا', note: 'Bottom throat' },
      { arabic: 'ء', name: 'Hamzah', roman: 'Hamzah', urdu: 'ہمزہ', note: 'Bottom throat' },
      { arabic: 'ي', name: 'Yaa', roman: 'Yaa', urdu: 'یا', note: 'Middle tongue' },
    ],
  },
  {
    id: 'nq-2',
    number: '2',
    badge: 'Takhti 2',
    title: 'Compound Letters (Murakkabat)',
    urduTitle: 'تختی ۲ — حروفِ مرکبات',
    category: 'Foundations',
    summaryEnglish:
      'Recognize how Arabic letters change shape when joined at the beginning, middle, or end of a word.',
    summaryRoman:
      'Jab do ya ziyada huroof mil kar likhe jaate hain to unki shakal badal jaati hai — nuqton se pehchanein.',
    summaryUrdu: 'جب دو یا زیادہ حروف مل کر لکھے جائیں تو انہیں شکل اور نقطوں سے پہچانیں اور الگ الگ نام لے کر پڑھیں۔',
    tiles: [
      { arabic: 'لا', name: 'Laam Alif', roman: 'Laam Alif', urdu: 'لام الف' },
      { arabic: 'با', name: 'Baa Alif', roman: 'Baa Alif', urdu: 'با الف' },
      { arabic: 'بلب', name: 'Baa Laam Baa', roman: 'Baa-Laam-Baa', urdu: 'با لام با' },
      { arabic: 'بكت', name: 'Baa Kaaf Taa', roman: 'Baa-Kaaf-Taa', urdu: 'با کاف تا' },
      { arabic: 'بس', name: 'Baa Seen', roman: 'Baa-Seen', urdu: 'با سین' },
      { arabic: 'نح', name: 'Noon Haa', roman: 'Noon-Haa', urdu: 'نون حا' },
      { arabic: 'تج', name: 'Taa Jeem', roman: 'Taa-Jeem', urdu: 'تا جیم' },
      { arabic: 'يخ', name: 'Yaa Khaa', roman: 'Yaa-Khaa', urdu: 'یا خا' },
      { arabic: 'ثبت', name: 'Thaa Baa Taa', roman: 'Saa-Baa-Taa', urdu: 'ثا با تا' },
      { arabic: 'سم', name: 'Seen Meem', roman: 'Seen-Meem', urdu: 'سین میم' },
      { arabic: 'عل', name: 'Ayn Laam', roman: 'Ayn-Laam', urdu: 'عین لام' },
      { arabic: 'فك', name: 'Faa Kaaf', roman: 'Faa-Kaaf', urdu: 'فا کاف' },
    ],
  },
  {
    id: 'nq-3',
    number: '3',
    badge: 'Takhti 3',
    title: 'Disjointed Letters (Muqatta‘at)',
    urduTitle: 'تختی ۳ — حروفِ مقطعات',
    category: 'Foundations',
    summaryEnglish:
      'Sacred opening letters at the start of 29 Surahs. Read each letter by its full name with Madd where marked.',
    summaryRoman:
      '29 Suraton ke shuru mein aane wale huroof — har harf ko uske poore naam aur madd ke sath padhein.',
    summaryUrdu: 'سورتوں کے شروع میں آنے والے حروفِ مقطعات کو ان کے پورے نام اور مد کے ساتھ ادا کریں۔',
    tiles: [
      { arabic: 'الٓمّ', name: 'Alif Laam Meem', roman: 'Alif-Laaam-Meeem', urdu: 'الف لام میم' },
      { arabic: 'الٓمّصٓ', name: 'Alif Laam Meem Saad', roman: 'Alif-Laaam-Meeem-Saaad', urdu: 'الف لام میم صاد' },
      { arabic: 'الٓرٰ', name: 'Alif Laam Raa', roman: 'Alif-Laaam-Raa', urdu: 'الف لام را' },
      { arabic: 'الٓمّرٰ', name: 'Alif Laam Meem Raa', roman: 'Alif-Laaam-Meeem-Raa', urdu: 'الف لام میم را' },
      { arabic: 'كٰهٰيٰعٓصٓ', name: 'Kaaf Haa Yaa Ayn Saad', roman: 'Kaaaf-Haa-Yaa-Ayn-Saaad', urdu: 'کاف ہا یا عین صاد' },
      { arabic: 'طٰهٰ', name: 'Taa Haa', roman: 'Taa-Haa', urdu: 'طا ہا' },
      { arabic: 'طٰسٓمّ', name: 'Taa Seen Meem', roman: 'Taa-Seeen-Meeem', urdu: 'طا سین میم' },
      { arabic: 'طٰسٓ', name: 'Taa Seen', roman: 'Taa-Seeen', urdu: 'طا سین' },
      { arabic: 'يٰسٓ', name: 'Yaa Seen', roman: 'Yaa-Seeen', urdu: 'یا سین' },
      { arabic: 'صٓ', name: 'Saad', roman: 'Saaad', urdu: 'صاد' },
      { arabic: 'حٰمٓ', name: 'Haa Meem', roman: 'Haa-Meeem', urdu: 'حا میم' },
      { arabic: 'عٓسٓقٓ', name: 'Ayn Seen Qaaf', roman: 'Ayn-Seeen-Qaaaf', urdu: 'عین سین قاف' },
      { arabic: 'قٓ', name: 'Qaaf', roman: 'Qaaaf', urdu: 'قاف' },
      { arabic: 'نٓ', name: 'Noon', roman: 'Nooon', urdu: 'نون' },
    ],
  },
  {
    id: 'nq-4',
    number: '4',
    badge: 'Takhti 4',
    title: 'Short Vowels (Harakat)',
    urduTitle: 'تختی ۴ — حرکات (زبر، زیر، پیش)',
    category: 'Vowels',
    summaryEnglish:
      'Fathah (Zabar), Kasrah (Zer), and Dammah (Pesh) last for 1 quick beat — do not stretch or jerk.',
    summaryRoman:
      'Zabar, Zer aur Pesh ko jhatke ya kheenche baghair jaldi (1 harakat) ada karein.',
    summaryUrdu: 'زبر، زیر اور پیش کو بغیر کھینچے اور بغیر جھٹکے کے جلدی سے معروف آواز کے ساتھ پڑھیں۔',
    tiles: [
      { arabic: 'اَ', name: 'Hamzah Zabar', roman: 'A', urdu: 'اَ' },
      { arabic: 'اِ', name: 'Hamzah Zer', roman: 'I', urdu: 'اِ' },
      { arabic: 'اُ', name: 'Hamzah Pesh', roman: 'U', urdu: 'اُ' },
      { arabic: 'بَ', name: 'Baa Zabar', roman: 'Ba', urdu: 'بَ' },
      { arabic: 'بِ', name: 'Baa Zer', roman: 'Bi', urdu: 'بِ' },
      { arabic: 'بُ', name: 'Baa Pesh', roman: 'Bu', urdu: 'بُ' },
      { arabic: 'تَ', name: 'Taa Zabar', roman: 'Ta', urdu: 'تَ' },
      { arabic: 'تِ', name: 'Taa Zer', roman: 'Ti', urdu: 'تِ' },
      { arabic: 'تُ', name: 'Taa Pesh', roman: 'Tu', urdu: 'تُ' },
      { arabic: 'حَسُنَ', name: 'Practice', roman: 'Ha-su-na', urdu: 'حَسُنَ' },
      { arabic: 'خُلِقَ', name: 'Practice', roman: 'Khu-li-qa', urdu: 'خُلِقَ' },
      { arabic: 'كُتُبُ', name: 'Practice', roman: 'Ku-tu-bu', urdu: 'کُتُبُ' },
    ],
  },
  {
    id: 'nq-5',
    number: '5',
    badge: 'Takhti 5',
    title: 'Double Vowels (Tanween)',
    urduTitle: 'تختی ۵ — تنوین (دو زبر، دو زیر، دو پیش)',
    category: 'Vowels',
    summaryEnglish:
      'Tanween produces a hidden "n" sound at the end of a letter: -an, -in, -un.',
    summaryRoman:
      'Do Zabar (-an), Do Zer (-in), Do Pesh (-un) ke aakhir mein Noon Sakin ki aawaz aati hai.',
    summaryUrdu: 'تنوین (دو زبر، دو زیر، دو پیش) کے آخر میں نون ساکن کی آواز نکلتی ہے۔',
    tiles: [
      { arabic: 'مً', name: 'Do Zabar', roman: 'Man', urdu: 'مَن' },
      { arabic: 'مٍ', name: 'Do Zer', roman: 'Min', urdu: 'مِن' },
      { arabic: 'مٌ', name: 'Do Pesh', roman: 'Mun', urdu: 'مُن' },
      { arabic: 'اَبَدًا', name: 'Example', roman: 'A-ba-dan', urdu: 'اَبَدًا' },
      { arabic: 'اَحَدٌ', name: 'Example', roman: 'A-ha-dun', urdu: 'اَحَدٌ' },
      { arabic: 'بَرَرَةٍ', name: 'Example', roman: 'Ba-ra-ra-tin', urdu: 'بَرَرَۃٍ' },
      { arabic: 'سُرُرٌ', name: 'Example', roman: 'Su-ru-run', urdu: 'سُرُرٌ' },
      { arabic: 'عَمَلًا', name: 'Example', roman: 'A-ma-lan', urdu: 'عَمَلًا' },
      { arabic: 'لَهَبٍ', name: 'Example', roman: 'La-ha-bin', urdu: 'لَہَبٍ' },
    ],
  },
  {
    id: 'nq-6',
    number: '6',
    badge: 'Takhti 6',
    title: 'Standing Vowels (Khadi Harakat)',
    urduTitle: 'تختی ۶ — کھڑی زبر، کھڑی زیر، الٹا پیش',
    category: 'Vowels',
    summaryEnglish:
      'Stretch for 2 counts (1 Alif) — Khadi Zabar equals Alif Maddah, Khadi Zer equals Yaa Maddah, Ulta Pesh equals Waw Maddah.',
    summaryRoman:
      'In teeno ko 1 Alif (do harakat) ke barabar kheench kar padhein.',
    summaryUrdu: 'کھڑی زبر، کھڑی زیر اور الٹا پیش کو ایک الف (دو حرکات) کے برابر کھینچ کر پڑھیں۔',
    tiles: [
      { arabic: 'بٰ', name: 'Khadi Zabar', roman: 'Baa', urdu: 'کھڑی زبر' },
      { arabic: 'بٖ', name: 'Khadi Zer', roman: 'Bee', urdu: 'کھڑی زیر' },
      { arabic: 'بٗ', name: 'Ulta Pesh', roman: 'Boo', urdu: 'الٹا پیش' },
      { arabic: 'مٰلِكِ', name: 'Example', roman: 'Maa-li-ki', urdu: 'مٰلِکِ' },
      { arabic: 'اٰمَنَ', name: 'Example', roman: 'Aa-ma-na', urdu: 'اٰمَنَ' },
      { arabic: 'نُوْرِهٖ', name: 'Example', roman: 'Noo-ri-hee', urdu: 'نُوْرِہٖ' },
      { arabic: 'يَرَهٗ', name: 'Example', roman: 'Ya-ra-hoo', urdu: 'یَرَہٗ' },
      { arabic: 'وَقِيْلِهٖ', name: 'Example', roman: 'Wa-qee-li-hee', urdu: 'وَقِیْلِہٖ' },
    ],
  },
  {
    id: 'nq-7',
    number: '7',
    badge: 'Takhti 7',
    title: 'Huroof-e-Maddah & Huroof-e-Leen',
    urduTitle: 'تختی ۷ — حروفِ مدہ اور حروفِ لین',
    category: 'Elongation',
    summaryEnglish:
      'Maddah letters (Alif after Zabar, Waw Sakin after Pesh, Yaa Sakin after Zer) stretch 2 counts. Leen (Waw/Yaa Sakin after Zabar) are read softly without jerking.',
    summaryRoman:
      'Maddah huroof 1 Alif kheenche jaate hain; Leen huroof ko narmi se bina kheenche ada karein.',
    summaryUrdu: 'حروفِ مدہ کو ایک الف کے برابر کھینچ کر اور حروفِ لین کو نرمی کے ساتھ جلدی پڑھیں۔',
    tiles: [
      { arabic: 'بَا', name: 'Alif Maddah', roman: 'Baa', urdu: 'الف مدہ' },
      { arabic: 'بُوْ', name: 'Waw Maddah', roman: 'Boo', urdu: 'واو مدہ' },
      { arabic: 'بِيْ', name: 'Yaa Maddah', roman: 'Bee', urdu: 'یا مدہ' },
      { arabic: 'خَوْفٌ', name: 'Waw Leen', roman: 'Khaw-fun', urdu: 'واو لین' },
      { arabic: 'صَيْفٌ', name: 'Yaa Leen', roman: 'Say-fun', urdu: 'یا لین' },
      { arabic: 'قِيْلَ', name: 'Example', roman: 'Qee-la', urdu: 'قِیْلَ' },
      { arabic: 'يَقُوْلُ', name: 'Example', roman: 'Ya-qoo-lu', urdu: 'یَقُوْلُ' },
      { arabic: 'عَادٍ', name: 'Example', roman: 'Aa-din', urdu: 'عَادٍ' },
    ],
  },
  {
    id: 'nq-8',
    number: '8',
    badge: 'Takhti 8',
    title: 'Sukoon / Jazm (Static Letters)',
    urduTitle: 'تختی ۸ — جزم (سکون)',
    category: 'Joining',
    summaryEnglish:
      'A letter with Jazm (Sukoon) joins smoothly with the moving letter before it and stops without adding a vowel.',
    summaryRoman:
      'Jazm wala harf apne se pehle harf ke sath mil kar padha jaata hai.',
    summaryUrdu: 'جزم (سکون) والا حرف اپنے سے پہلے متحرک حرف سے مل کر ایک ہی آواز میں پڑھا جاتا ہے۔',
    tiles: [
      { arabic: 'اَبْ', name: 'Qalqalah', roman: 'Ab', urdu: 'قلقلہ' },
      { arabic: 'اَتْ', name: 'Example', roman: 'At', urdu: 'ساکن' },
      { arabic: 'اَجْ', name: 'Qalqalah', roman: 'Aj', urdu: 'قلقلہ' },
      { arabic: 'اَقْ', name: 'Qalqalah', roman: 'Aq', urdu: 'قلقلہ', heavy: true },
      { arabic: 'مِنْ', name: 'Example', roman: 'Min', urdu: 'مِنْ' },
      { arabic: 'لَمْ', name: 'Example', roman: 'Lam', urdu: 'لَمْ' },
      { arabic: 'قُلْ', name: 'Example', roman: 'Qul', urdu: 'قُلْ' },
      { arabic: 'اَلْحَمْدُ', name: 'Word', roman: 'Al-ham-du', urdu: 'اَلْحَمْدُ' },
    ],
  },
  {
    id: 'nq-9',
    number: '9',
    badge: 'Takhti 9',
    title: 'Qalqalah (Echoing Bounce)',
    urduTitle: 'تختی ۹ — حروفِ قلقلہ (قُطْبُ جَدٍّ)',
    category: 'Tajweed Rules',
    summaryEnglish:
      'When any of the 5 letters ق ط ب ج د carries a Sukoon (or when stopping on it), bounce its sound slightly.',
    summaryRoman:
      'Qutbu Jaddin (Qaf, Taa, Baa, Jeem, Daal) par jab jazm ho to halka sa jhatka/palat kar aawaz nikalein.',
    summaryUrdu: 'قُطْبُ جَدٍّ (ق، ط، ب، ج، د) ساکن ہوں تو ان کی آواز میں ہلکی سی گونج اور جنبش پیدا کریں۔',
    tiles: [
      { arabic: 'ق', name: 'Qaaf', roman: 'Qaaf', urdu: 'قاف', heavy: true },
      { arabic: 'ط', name: 'Taa', roman: 'Taa', urdu: 'طا', heavy: true },
      { arabic: 'ب', name: 'Baa', roman: 'Baa', urdu: 'با' },
      { arabic: 'ج', name: 'Jeem', roman: 'Jeem', urdu: 'جیم' },
      { arabic: 'د', name: 'Daal', roman: 'Daal', urdu: 'دال' },
      { arabic: 'يَقْتُلُوْنَ', name: 'Practice', roman: 'Yaq-tu-loo-na', urdu: 'ق ساکن' },
      { arabic: 'اَبْرَارًا', name: 'Practice', roman: 'Ab-raa-ran', urdu: 'ب ساکن' },
      { arabic: 'يَجْعَلُوْنَ', name: 'Practice', roman: 'Yaj-a-loo-na', urdu: 'ج ساکن' },
      { arabic: 'فَطَمَ', name: 'Base', roman: 'Ba-ta-sh', urdu: 'ط ساکن' },
      { arabic: 'لَمْ يَلِدْ', name: 'At Waqf', roman: 'Lam ya-lid', urdu: 'د ساکن' },
    ],
  },
  {
    id: 'nq-10',
    number: '10',
    badge: 'Takhti 10',
    title: 'Tashdeed / Shaddah (Doubled Letters)',
    urduTitle: 'تختی ۱۰ — تشدید (شد)',
    category: 'Joining',
    summaryEnglish:
      'A Mushaddad letter is pronounced twice: first joined as a Sukoon to the preceding letter, then with its own vowel.',
    summaryRoman:
      'Shad wala harf do baar padha jaata hai — sakhti aur thahrao ke sath, beech mein aawaz na toote.',
    summaryUrdu: 'شد والا حرف دو مرتبہ پڑھا جاتا ہے: ایک بار ساکن پہلے حرف سے مل کر اور دوسری بار اپنی حرکت کے ساتھ۔',
    tiles: [
      { arabic: 'اَبَّ', name: 'Ab-ba', roman: 'Ab-ba', urdu: 'اَبْ بَ' },
      { arabic: 'صَدَّقَ', name: 'Sad-da-qa', roman: 'Sad-da-qa', urdu: 'صَدْ دَقَ' },
      { arabic: 'كَذَّبَ', name: 'Kadh-dha-ba', roman: 'Kaz-za-ba', urdu: 'کَذْ ذَبَ' },
      { arabic: 'اِنَّ', name: 'Ghunnah', roman: 'In-na', urdu: 'ن مشدد (غنہ)' },
      { arabic: 'عَمَّ', name: 'Ghunnah', roman: 'Am-ma', urdu: 'م مشدد (غنہ)' },
      { arabic: 'حَقٌّ', name: 'Practice', roman: 'Haq-qun', urdu: 'حَقٌّ' },
      { arabic: 'تَبَّتْ', name: 'Practice', roman: 'Tab-bat', urdu: 'تَبَّتْ' },
      { arabic: 'دُرِّيٌّ', name: 'Double Shaddah', roman: 'Dur-riy-yun', urdu: 'دُرِّیٌّ' },
    ],
  },
  {
    id: 'nq-11',
    number: '11',
    badge: 'Takhti 11',
    title: 'Noon Sakinah & Tanween (4 Rules)',
    urduTitle: 'تختی ۱۱ — نون ساکن اور تنوین کے چار قواعد',
    category: 'Tajweed Rules',
    summaryEnglish:
      'Izhar (clear, 6 throat letters), Idgham (merge, ي ر م ل و ن), Iqlab (change to Meem before ب), and Ikhfa (hide with nasal sound, 15 letters).',
    summaryRoman:
      'Izhar: ghunnah nahi. Idgham: milana (Yarmaloon). Iqlab: baa se pehle Meem badalna. Ikhfa: 15 huroof mein chhupana.',
    summaryUrdu: 'اظہار (۶ حروفِ حلقی)، ادغام (ی ر م ل و ن)، اقلاب (ب سے پہلے میم) اور اخفاء (باقی ۱۵ حروف)۔',
    tiles: [
      { arabic: 'مِنْ خَوْفٍ', name: 'Izhar', roman: 'Min khaw-fin', urdu: 'اظہار (بلا غنہ)' },
      { arabic: 'مِنْ عَمَلٍ', name: 'Izhar', roman: 'Min a-ma-lin', urdu: 'اظہار' },
      { arabic: 'مِنْ يَّقُوْلُ', name: 'Idgham Ma‘al Ghunnah', roman: 'Miy-ya-qoo-lu', urdu: 'ادغام مع الغنہ' },
      { arabic: 'مِنْ رَّبِّهِمْ', name: 'Idgham Bila Ghunnah', roman: 'Mir-rab-bi-him', urdu: 'ادغام بلا غنہ' },
      { arabic: 'مِنْ بَعْدِ', name: 'Iqlab (→ m)', roman: 'Mim ba‘-di', urdu: 'اقلاب (نون ← میم)' },
      { arabic: 'سَمِيْعٌ بَصِيْرٌ', name: 'Iqlab (→ m)', roman: 'Sa-mee-um ba-seer', urdu: 'اقلاب' },
      { arabic: 'مِنْ قَبْلِكَ', name: 'Ikhfa', roman: 'Ming qab-li-ka', urdu: 'اخفاء' },
      { arabic: 'اَنْزَلْنَا', name: 'Ikhfa', roman: 'An-zal-naa', urdu: 'اخفاء' },
    ],
  },
  {
    id: 'nq-12',
    number: '12',
    badge: 'Takhti 12',
    title: 'Meem Sakinah (3 Rules)',
    urduTitle: 'تختی ۱۲ — میم ساکن کی تین حالتیں',
    category: 'Tajweed Rules',
    summaryEnglish:
      'Idgham Shafawi before م, Ikhfa Shafawi before ب (both with Ghunnah), and Izhar Shafawi before the other 26 letters (clear, no Ghunnah).',
    summaryRoman:
      'Meem sakin ke baad Meem aaye to Idgham, Baa aaye to Ikhfa (dono ghunnah ke sath), baqi 26 huroof par saaf padhein.',
    summaryUrdu: 'میم ساکن کے بعد میم آئے تو ادغامِ شفوی، با آئے تو اخفائے شفوی اور باقی ۲۶ حروف پر اظہارِ شفوی ہوگا۔',
    tiles: [
      { arabic: 'اِلَيْكُمْ مُّرْسَلُوْنَ', name: 'Idgham Shafawi', roman: 'I-lay-kum mur-sa-loon', urdu: 'ادغام شفوی (م)' },
      { arabic: 'وَمَاهُمْ بِمُؤْمِنِيْنَ', name: 'Ikhfa Shafawi', roman: 'Wa maa hum bi-mu’-mi-neen', urdu: 'اخفاء شفوی (ب)' },
      { arabic: 'لَمْ يَلِدْ', name: 'Izhar Shafawi', roman: 'Lam ya-lid', urdu: 'اظہار شفوی' },
      { arabic: 'وَلَمْ يُوْلَدْ', name: 'Izhar Shafawi', roman: 'Wa lam yoo-lad', urdu: 'اظہار شفوی' },
      { arabic: 'اَلَمْ تَرَ', name: 'Izhar Shafawi', roman: 'A-lam ta-ra', urdu: 'اظہار شفوی' },
      { arabic: 'اَلَمْ يَجْعَلْ', name: 'Izhar Shafawi', roman: 'A-lam yaj-al', urdu: 'اظہار شفوی' },
    ],
  },
  {
    id: 'nq-13',
    number: '13',
    badge: 'Takhti 13',
    title: 'Heavy Letters & Rules of Allah / Raa',
    urduTitle: 'تختی ۱۳ — حروفِ مستعلیہ، لامِ جلالت اور را کے قواعد',
    category: 'Tajweed Rules',
    summaryEnglish:
      '7 letters are always heavy: خ ص ض غ ط ق ظ. Laam in "Allah" and Raa change between heavy and light based on surrounding vowels.',
    summaryRoman:
      'Khussa Daghtin Qiz (7 huroof) hamesha mote. Lafz "Allah" ke laam se pehle zabar/pesh ho to mota, zer ho to bareek.',
    summaryUrdu: '۷ حروف (خ ص ض غ ط ق ظ) ہمیشہ پُر (موٹے) پڑھے جاتے ہیں، جبکہ الف، لامِ جلالت اور را کے لیے حرکت دیکھی جاتی ہے۔',
    tiles: [
      { arabic: 'خ ص ض غ ط ق ظ', name: '7 Always Heavy', roman: 'Khussa Daghtin Qiz', urdu: 'حروفِ مستعلیہ', heavy: true },
      { arabic: 'قُلْ هُوَ اللّٰهُ', name: 'Heavy Allah', roman: 'Qul hu-wal-laa-hu', urdu: 'لام موٹا', heavy: true },
      { arabic: 'بِسْمِ اللّٰهِ', name: 'Light Allah', roman: 'Bis-mil-laa-hi', urdu: 'لام باریک' },
      { arabic: 'رَبَّكَ', name: 'Heavy Raa', roman: 'Rab-ba-ka', urdu: 'را موٹی', heavy: true },
      { arabic: 'رُبَمَا', name: 'Heavy Raa', roman: 'Ru-ba-maa', urdu: 'را موٹی', heavy: true },
      { arabic: 'رِجَالٌ', name: 'Light Raa', roman: 'Ri-jaa-lun', urdu: 'را باریک' },
      { arabic: 'فِرْعَوْنَ', name: 'Light Raa', roman: 'Fir-aw-na', urdu: 'را باریک' },
      { arabic: 'قَدِيْرٌ', name: 'Light Raa at Waqf', roman: 'Qa-deer', urdu: 'وقف میں باریک' },
    ],
  },
  {
    id: 'nq-14',
    number: '14',
    badge: 'Takhti 14',
    title: 'Qamari (Moon) & Shamsi (Sun) Letters',
    urduTitle: 'تختی ۱۴ — حروفِ قمری اور حروفِ شمسی',
    category: 'Tajweed Rules',
    summaryEnglish:
      'With "Al-" before 14 Shamsi letters, skip the Laam and merge into the next letter. Before 14 Qamari letters, pronounce the Laam clearly.',
    summaryRoman:
      'Shamsi huroof mein "Al" ka Laam nahi padha jaata; Qamari huroof mein Laam saaf padha jaata hai.',
    summaryUrdu: 'ال کے بعد حروفِ شمسی آئیں تو لام کا ادغام ہوگا، اور حروفِ قمری آئیں تو لام واضح پڑھا جائے گا۔',
    tiles: [
      { arabic: 'اَلشَّمْسُ', name: 'Shamsi (skip L)', roman: 'Ash-sham-su', urdu: 'شمسی' },
      { arabic: 'وَسَّلَامُ', name: 'Shamsi', roman: 'Was-sa-laa-mu', urdu: 'شمسی' },
      { arabic: 'اَلصُّدُوْرُ', name: 'Shamsi', roman: 'As-su-doo-ru', urdu: 'شمسی' },
      { arabic: 'اَلْكَوْثَرُ', name: 'Qamari (read L)', roman: 'Al-kaw-tha-ru', urdu: 'قمری' },
      { arabic: 'اَلْقَارِعَةُ', name: 'Qamari', roman: 'Al-qaa-ri-ah', urdu: 'قمری' },
      { arabic: 'اَلْحَمْدُ', name: 'Qamari', roman: 'Al-ham-du', urdu: 'قمری' },
    ],
  },
  {
    id: 'nq-15',
    number: '15',
    badge: 'Takhti 15',
    title: 'Madd (Elongation)',
    urduTitle: 'تختی ۱۵ — بڑی مد اور چھوٹی مد',
    category: 'Elongation',
    summaryEnglish:
      'Big Madd (~ thick sign) stretches strongly (4–6 counts). Small Madd or stopping before the last letter allows medium/long stretch.',
    summaryRoman:
      'Badi Madd ko khoob kheench kar padhein; chhoti Madd ya waqf ke waqt darmiyana ya lamba dono sahih hai.',
    summaryUrdu: 'بڑی مد کو خوب کھینچ کر پڑھیں اور چھوٹی مد یا وقف کی صورت میں کچھ یا زیادہ کھینچنا دونوں درست ہیں۔',
    tiles: [
      { arabic: 'جَآءَ', name: 'Big Madd', roman: 'Jaaa-a', urdu: 'بڑی مد' },
      { arabic: 'دَآبَّةٍ', name: 'Madd + Shaddah', roman: 'Daaab-ba-tin', urdu: 'بڑی مد' },
      { arabic: 'وَلَا الضَّآلِّيْنَ', name: 'Madd Lazim', roman: 'Wa lad-daaall-leen', urdu: 'مدِ لازم' },
      { arabic: 'اَلْعٰلَمِيْنَ', name: 'Waqf Madd', roman: 'Al-aa-la-meen', urdu: 'مدِ عارض' },
      { arabic: 'يُنْفِقُوْنَ', name: 'Waqf Madd', roman: 'Yun-fi-qoon', urdu: 'مدِ عارض' },
      { arabic: 'صَيْفٌ', name: 'Leen at Waqf', roman: 'Sayf', urdu: 'مدِ لین' },
    ],
  },
  {
    id: 'nq-16',
    number: '16',
    badge: 'Takhti 16',
    title: 'Stopping Signs (Rumuz-e-Awqaf)',
    urduTitle: 'تختی ۱۶ — رموزِ اوقاف اور وقف کے قواعد',
    category: 'Waqf',
    summaryEnglish:
      'Know where to stop and where not to break breath when reciting the Quran.',
    summaryRoman:
      'Gol nishaan (ayah end), Meem (lazim waqf), Taa (mutlaq), Jeem (jaiz), aur Laa (na thehrein) ko pehchanein.',
    summaryUrdu: 'قرآنِ مجید کی تلاوت میں ٹھہرنے اور نہ ٹھہرنے کی بنیادی علامات یاد رکھیں۔',
    tiles: [
      { arabic: '○', name: 'End of Ayah', roman: 'Waqf-e-Taam', urdu: 'ختمِ آیت (ٹھہریں)' },
      { arabic: 'م', name: 'Compulsory Stop', roman: 'Waqf-e-Laazim', urdu: 'وقفِ لازم' },
      { arabic: 'ط', name: 'Better to Stop', roman: 'Waqf-e-Mutlaq', urdu: 'وقفِ مطلق' },
      { arabic: 'ج', name: 'Permissible Stop', roman: 'Waqf-e-Jaaiz', urdu: 'وقفِ جائز' },
      { arabic: 'ز', name: 'Better to Continue', roman: 'Waqf-e-Mujawwaz', urdu: 'ملا کر پڑھنا بہتر' },
      { arabic: 'لا', name: 'Do Not Stop', roman: 'Laa taqif', urdu: 'نہ ٹھہریں' },
    ],
  },
  {
    id: 'nq-17',
    number: '17',
    badge: 'Takhti 17',
    title: 'Practice Words (Waqf Changes)',
    urduTitle: 'تختی ۱۷ — وقف کی حالت میں آخری حرف',
    category: 'Waqf',
    summaryEnglish:
      'On stopping, Zabar/Zer/Pesh/Do Zer/Do Pesh become Sukoon; round Taa (ة) turns into Haa Sakin (ہْ); Do Zabar (اً) turns into 1 Alif.',
    summaryRoman:
      'Waqf mein aakhiri harf sakin ho jaata hai, gol taa (ة) "h" ban jaati hai, aur do zabar ek alif par badalta hai.',
    summaryUrdu: 'وقف میں آخری حرف عموماً ساکن، گول تاء ہاء ساکن، اور دو زبر الف میں تبدیل ہو جاتا ہے۔',
    tiles: [
      { arabic: 'ذٰلِكَ ← ذٰلِكْ', name: 'Zabar → Sukoon', roman: 'Dhaa-lik', urdu: 'زبر ساکن' },
      { arabic: 'نَعْبُدُ ← نَعْبُدْ', name: 'Pesh → Sukoon', roman: 'Na‘-bud', urdu: 'پیش ساکن' },
      { arabic: 'مُسْفِرَةٌ ← مُسْفِرَهْ', name: 'Round Taa → Haa', roman: 'Mus-fi-rah', urdu: 'ة ← ہْ' },
      { arabic: 'اَبْوَابًا ← اَبْوَابَا', name: 'Do Zabar → Alif', roman: 'Ab-waa-baa', urdu: 'دو زبر ← الف' },
      { arabic: 'مَعْدُوْدَاتٍ ← مَعْدُوْدَاتْ', name: 'Long Taa → Taa Sakin', roman: 'Ma‘-doo-daat', urdu: 'ت ← تْ' },
    ],
  },
];

/**
 * Tab 2: Complete Aasan Tajweed (آسان تجوید — سلمیٰ کوکب)
 * Organized following the exact Table of Contents (book pp. 3–82).
 */
export const AASAN_TAJWEED_LESSONS = [
  {
    id: 'at-intro',
    lessonNo: 'Intro',
    pages: 'pp. 5–11',
    title: 'Importance of Tajweed & Initial Guidelines',
    urduTitle: 'علم التجوید کی اہمیت اور ابتدائی ہدایات',
    category: 'Introduction',
    summaryEnglish:
      'Reading the Quran with correct Makharij and Tartil protects the exact meaning preserved from the Prophet ﷺ. Learn carefully from a qualified teacher with daily practice.',
    summaryRoman:
      'Ilm-e-Tajweed se Quran ke huroof ki sahi adayegi mehfooz rehti hai. Rozana mashq aur ustad se sunkar padhna zaroori hai.',
    summaryUrdu:
      'جس طرح قرآن کے معانی سمجھنا اور ان پر عمل کرنا فرض ہے، اسی طرح اس کے الفاظ کو تجوید اور ترتیل کے ساتھ صحیح ادا کرنا بھی لازم ہے۔ تجوید کی غلطی سے معنی بدل جاتے ہیں۔',
    points: [
      {
        label: 'Core Aim',
        urdu: 'ہر حرف کو اس کے اصل مخرج اور صفات کے ساتھ ادا کرنا۔',
        roman: 'Har harf ko uske asal makhraj aur sifat ke sath ada karna.',
      },
      {
        label: 'Teacher & Listening',
        urdu: 'پہلے استاد سے سنیں، پھر بار بار آواز کے ساتھ دہرائیں۔',
        roman: 'Pehle ustad se sunein, phir baar baar bol kar dohraein.',
      },
      {
        label: 'Daily Consistency',
        urdu: 'کم مگر روزانہ پابندی سے مشق کرنا جلد درستگی لاتا ہے۔',
        roman: 'Kam magar rozana pabandi se mashq karne se tajweed jaldi pakki hoti hai.',
      },
    ],
    examples: [
      { arabic: 'وَرَتِّلِ الْقُرْاٰنَ تَرْتِيْلًا', note: 'Surah Al-Muzzammil 73:4' },
      { arabic: 'خَيْرُكُمْ مَّنْ تَعَلَّمَ الْقُرْاٰنَ وَعَلَّمَهٗ', note: 'Hadith — Sahih al-Bukhari' },
    ],
  },
  {
    id: 'at-1',
    lessonNo: 'Lesson 1',
    pages: 'pp. 12–13',
    title: '32 Teeth Poem & Diagram Guide',
    urduTitle: 'سبق ۱ — نظم اور دانتوں کا نقشہ',
    category: 'Makharij',
    summaryEnglish:
      'Arabic articulation points rely heavily on exact tooth names and tongue parts (Tip/Raas, Edge/Tarf, Side/Haafah: Adna, Wasat, Aqsa).',
    summaryRoman:
      '32 daanton ke Arbi naam yaad rakhein kyunki ziyada tar makharij daanton aur zaban ke hisson se pehchane jaate hain.',
    summaryUrdu:
      'مخارج سمجھنے کے لیے ۳۲ دانتوں کے نام اور زبان کے حصے (نوک/راس، کنارہ/طرف، اور حافہ یعنی ادنیٰ، وسط، اقصیٰ) یاد رکھنا ضروری ہے۔',
    points: [
      {
        label: 'Thanaaya (4)',
        urdu: 'ثنایا (۴): سامنے کے ۲ اوپر اور ۲ نیچے کے دانت۔',
        roman: 'Saamne ke 2 upar aur 2 neeche ke daant.',
      },
      {
        label: 'Rubaa‘i (4)',
        urdu: 'رباعی (۴): ثنایا کے برابر دائیں بائیں اوپر نیچے کے دانت۔',
        roman: 'Thanaaya ke barabar wale 4 daant.',
      },
      {
        label: 'Anyaab (4)',
        urdu: 'انیاب (۴): رباعی کے ساتھ والے ۴ نوکیلے دانت۔',
        roman: 'Rubaa‘i ke barabar 4 nokeelay daant.',
      },
      {
        label: 'Dawaahik (4)',
        urdu: 'ضواحک (۴): ہنسنے میں دکھائی دینے والے ۴ دانت (داڑھیں)۔',
        roman: 'Hansne mein dikhne wale 4 daant.',
      },
      {
        label: 'Tawaahin (12)',
        urdu: 'طواحن (۱۲): کھانا چبانے والی ۱۲ بڑی داڑھیں۔',
        roman: 'Khana chabane wali 12 daadhein.',
      },
      {
        label: 'Nawaajidh (4)',
        urdu: 'نواجذ (۴): آخر کی ۴ عقل داڑھیں۔',
        roman: 'Aakhir ki 4 aqal daadhein.',
      },
      {
        label: 'Tongue Parts',
        urdu: 'راس/نوکِ لسان، طرفِ لسان، حافہِ لسان (ادنیٰ، وسط، اقصیٰ)۔',
        roman: 'Zaban ki nok (Raas), kinara (Tarf), aur baghli hissa (Haafah).',
      },
    ],
  },
  {
    id: 'at-2',
    lessonNo: 'Lesson 2',
    pages: 'pp. 14–19',
    title: 'All 17 Makharij (Articulation Points)',
    urduTitle: 'سبق ۲ — مخارجِ حروف (۱۷ مخارج)',
    category: 'Makharij',
    summaryEnglish:
      'Every Arabic letter originates from one of 17 exact Makharij grouped across Jauf (mouth cavity), Halq (throat), Lisan (tongue), Shafatain (lips), and Khayshum (nasal passage). Tip: Make the letter Saakin and place Hamzah with Zabar before it to feel its exact Makhraj.',
    summaryRoman:
      'Kisi bhi harf ka makhraj jaanne ke liye usay sakin karein aur usse pehle Hamzah zabar lagayein (jaise اَبْ, اَقْ).',
    summaryUrdu:
      'حرف کا مخرج معلوم کرنے کا طریقہ: اس حرف کو ساکن کریں اور اس سے پہلے ہمزہ مفتوحہ (زبر والا) لگائیں؛ جہاں آواز رکے وہی اس حرف کا مخرج ہے۔',
    points: [
      { label: '#1 Al-Jauf (Empty mouth)', urdu: 'الف، و، ی مدہ — جیسے مَالِكِ، اَعُوْذُ، رَحِيْمٌ', roman: 'Huroof-e-Maddah: khali munh se.' },
      { label: '#2 Aqsa-ul-Halq (Bottom throat)', urdu: 'ء، ہ — حلق کے سب سے نیچے والے حصے سے', roman: 'Hamzah, Haa — seene ki taraf se.' },
      { label: '#3 Wasat-ul-Halq (Middle throat)', urdu: 'ع، ح — حلق کے درمیانی حصے سے', roman: 'Ayn, Haa — beech halq se.' },
      { label: '#4 Adna-ul-Halq (Top throat)', urdu: 'غ، خ — حلق کے اوپر والے حصے سے', roman: 'Ghayn, Khaa — munh ke qareeb halq se.' },
      { label: '#5 Qaaf (ق)', urdu: 'زبان کی جڑ اور کوے کے قریب نرم تالو سے', roman: 'Back of tongue to soft palate / uvula.' },
      { label: '#6 Kaaf (ك)', urdu: 'قاف کے مخرج سے تھوڑا آگے اور نیچے', roman: 'Slightly forward and below Qaaf.' },
      { label: '#7 Shajariyah (ج، ش، ی)', urdu: 'درمیانِ زبان اور اوپر کا تالو', roman: 'Middle tongue to upper palate.' },
      { label: '#8 Haafiyah (ض)', urdu: 'زبان کا کنارہ اوپر کی بائیں ۵ داڑھوں کی جڑ سے', roman: 'Side edge of tongue to upper molars.' },
      { label: '#9–11 Tarafiyah (ل، ن، ر)', urdu: 'زبان کا کنارہ / نوک اوپر کے مسوڑھوں کے قریب', roman: 'Laam (blade), Noon (tip), Raa (tip + slight back).' },
      { label: '#12 Nit‘iyah (ت، د، ط)', urdu: 'نوکِ زبان اوپر کے سامنے کے ۲ دانتوں کی جڑوں سے', roman: 'Tip of tongue to roots of upper front 2 teeth.' },
      { label: '#13 Lathawiyah (ث، ذ، ظ)', urdu: 'نوکِ زبان اوپر کے ۲ دانتوں کے کنارے سے', roman: 'Tip of tongue to edge of upper front 2 teeth.' },
      { label: '#14 Safeeriyah (ز، س، ص)', urdu: 'نوکِ زبان نیچے کے ۲ دانتوں کے اندرونی کنارے سے', roman: 'Tip of tongue to inner edge of lower 2 front teeth.' },
      { label: '#15 Shafawiyah (ف)', urdu: 'اوپر کے دانتوں کا کنارہ نچلے ہونٹ کے تر حصے سے', roman: 'Upper front teeth edge to inner wet lower lip.' },
      { label: '#16 Shafatain (ب، م، و)', urdu: 'ب: تر حصے، م: خشک حصے، و: ہونٹ گول کرنے سے (انضمامِ شفتین)', roman: 'Baa (wet lips), Meem (dry lips), Waw (rounded lips).' },
      { label: '#17 Al-Khayshum (Nasal)', urdu: 'خیشوم (ناک کا بانسہ) — ن، م اور تنوین کے غنہ کا مخرج', roman: 'Nasal passage for Ghunnah on Noon, Meem, Tanween.' },
    ],
  },
  {
    id: 'at-3-4',
    lessonNo: 'Lesson 3–4',
    pages: 'pp. 20–23',
    title: 'Huroof-e-Tahajji & Makharij Drill (+ Exercise 1)',
    urduTitle: 'سبق ۳ و ۴ — حروفِ تہجی، بترتیب مخارج مشق اور مشق نمبر ۱',
    category: 'Makharij',
    summaryEnglish:
      'Practice the 29 Arabic letters first in alphabetical order and then grouped by Makharij order so every throat, tongue, and lip sound stays distinct.',
    summaryRoman:
      'Huroof ko pehle Alif-Baa tarteeb se aur phir Makharij ki tarteeb se mashq karein.',
    summaryUrdu:
      'حروفِ تہجی کو پہلے معروف ترتیب سے اور پھر بترتیب مخارج (جوف، حلق، زبان، ہونٹ، خیشوم) مشق کریں تاکہ ملتی جلتی آوازیں الگ الگ ادا ہوں۔',
    examples: [
      { arabic: 'ا ب ت ث ج ح خ', note: 'Group 1' },
      { arabic: 'د ذ ر ز س ش ص ض', note: 'Group 2' },
      { arabic: 'ط ظ ع غ ف ق ك', note: 'Group 3' },
      { arabic: 'ل م ن و ه ء ي', note: 'Group 4' },
    ],
    points: [
      {
        label: 'Exercise 1 Checklist',
        urdu: 'ہر حرف کو تنہا اور پھر ہمزہ زبر کے ساتھ ساکن کرکے دہرائیں (اَبْ، اَحْ، اَعْ، اَقْ)۔',
        roman: 'Har harf ko akela aur phir Hamza zabar laga kar sakin padhein.',
      },
    ],
  },
  {
    id: 'at-5-6',
    lessonNo: 'Lesson 5–6',
    pages: 'pp. 24–26',
    title: 'Harakat, Tanween, Shadd & Jazm',
    urduTitle: 'سبق ۵ و ۶ — حرکات، تنوین، نونِ تنوین، شد اور جزم',
    category: 'Vowels',
    summaryEnglish:
      'Short vowels (Zabar/Zer/Pesh) must be crisp without stretching. Tanween sounds like a Noon Sakin. Shadd doubles the consonant; Jazm joins silently.',
    summaryRoman:
      'Zabar-Zer-Pesh ko jaldi padhein, Tanween mein Noon sakin ki aawaz aati hai, Shad do baar aur Jazm mila kar.',
    summaryUrdu:
      'زبر، زیر، پیش کو بغیر کھینچے جلدی ادا کریں۔ تنوین میں نونِ ساکن کی آواز چھپی ہوتی ہے۔ شد والا حرف دو مرتبہ اور جزم والا حرف پہلے حرف سے مل کر ادا ہوتا ہے۔',
    examples: [
      { arabic: 'اَ اِ اُ', note: 'Short vowels (1 beat)' },
      { arabic: 'اَبَدًا • اَحَدٌ • لَهَبٍ', note: 'Tanween practice' },
      { arabic: 'اَبَّ • صَدَّقَ • كَذَّبَ', note: 'Shaddah practice' },
      { arabic: 'اَلْحَمْدُ • لَمْ يَلِدْ', note: 'Jazm practice' },
    ],
  },
  {
    id: 'at-7',
    lessonNo: 'Lesson 7',
    pages: 'pp. 27–30',
    title: 'Maddah, Leen, Hamzah & Alif',
    urduTitle: 'سبق ۷ — حروفِ مدہ، حروفِ لین، ہمزہ اور الف',
    category: 'Elongation',
    summaryEnglish:
      'Understand the difference between Alif (empty letter) and Hamzah (letter that accepts vowels/jazm), and distinguish stretched Maddah from soft Leen.',
    summaryRoman:
      'Alif hamesha khali hota hai jabke Hamzah par zabar/zer/pesh/jazm aata hai. Maddah kheench kar aur Leen narmi se.',
    summaryUrdu:
      'الف ہمیشہ خالی ہوتا ہے، اور جس الف پر کوئی حرکت یا جزم ہو وہ درحقیقت ہمزہ کہلاتا ہے۔ حروفِ مدہ کھینچ کر اور حروفِ لین نرمی سے پڑھے جاتے ہیں۔',
    examples: [
      { arabic: 'بَا • بُوْ • بِيْ', note: 'Huroof-e-Maddah' },
      { arabic: 'خَوْفٌ • صَيْفٌ • قُرَيْشٍ', note: 'Huroof-e-Leen' },
      { arabic: 'اَمَرَ • اِذَا • اُوْتِيَ', note: 'Hamzah with Harakat' },
    ],
  },
  {
    id: 'at-8',
    lessonNo: 'Lesson 8',
    pages: 'p. 31',
    title: 'Qalqalah & Safeeriyah Letters',
    urduTitle: 'سبق ۸ — حروفِ قلقلہ اور حروفِ صفیریہ',
    category: 'Characteristics',
    summaryEnglish:
      'Qalqalah (ق ط ب ج د — "Qutbu Jaddin") bounce when static/stopped. Safeeriyah (ز س ص) produce a clear whistle/hiss sound.',
    summaryRoman:
      'Qutbu Jaddin (ق ط ب ج د) par sakoon ho to jhatka/palat kar padhein. Safeeriyah (ز س ص) mein seeti ki aawaz saaf aaye.',
    summaryUrdu:
      'قلقلہ کے پانچ حروف قُطْبُ جَدٍّ (ق، ط، ب، ج، د) ساکن یا موقوف ہوں تو ہلکی جنبش کے ساتھ ادا کریں۔ حروفِ صفیریہ (ز، س، ص) میں سیٹی کی آواز واضح رکھیں۔',
    examples: [
      { arabic: 'قُطْبُ جَدٍّ', note: '5 Qalqalah letters' },
      { arabic: 'اَقْ • اَطْ • اَبْ • اَجْ • اَدْ', note: 'Qalqalah drill' },
      { arabic: 'ز • س • ص', note: '3 Safeeriyah (whistle) letters' },
      { arabic: 'زَجَرَ • سَمِعَ • صَبَرَ', note: 'Safeeriyah practice' },
    ],
  },
  {
    id: 'at-9',
    lessonNo: 'Lesson 9',
    pages: 'p. 32',
    title: 'The 10 Heavy Letters',
    urduTitle: 'سبق ۹ — ۱۰ موٹے حروف (مستعلیہ و شبہِ مستعلیہ)',
    category: 'Characteristics',
    summaryEnglish:
      '7 Musta‘liyah letters (خُصَّ ضَغْطٍ قِظْ) are ALWAYS heavy. 3 Shibh-Musta‘liyah letters (ا، ل، ر) are sometimes heavy and sometimes light.',
    summaryRoman:
      '7 huroof hamesha mote padhe jaate hain (خ ص ض غ ط ق ظ) aur 3 huroof (الف، لام، را) halat ke mutabiq mote ya bareek.',
    summaryUrdu:
      '۷ حروفِ مستعلیہ (خُصَّ ضَغْطٍ قِظْ) ہمیشہ موٹے پڑھے جاتے ہیں، جبکہ ۳ حروف (الف، لام، را) کبھی موٹے اور کبھی باریک پڑھے جاتے ہیں۔',
    examples: [
      { arabic: 'خُصَّ ضَغْطٍ قِظْ', note: 'Always heavy (7)' },
      { arabic: 'ا • ل • ر', note: 'Conditional heavy/light (3)' },
    ],
  },
  {
    id: 'at-10',
    lessonNo: 'Lesson 10',
    pages: 'p. 33',
    title: 'Rules of Alif & Laam (in Allah)',
    urduTitle: 'سبق ۱۰ — الف اور لام (اللّٰہ / اللّٰھُمَّ) کے قواعد',
    category: 'Characteristics',
    summaryEnglish:
      'Alif follows the letter before it (heavy after heavy letter, light after light letter). Laam in "Allah/Allahumma" is heavy after Zabar/Pesh and light after Zer.',
    summaryRoman:
      'Alif apne pehle harf ke mutabiq mota ya bareek hota hai. "Allah" ke laam se pehle zabar/pesh ho to mota, zer ho to bareek.',
    summaryUrdu:
      'الف سے پہلے موٹا حرف ہو تو الف موٹا اور باریک حرف ہو تو باریک پڑھا جاتا ہے۔ لفظ اللّٰہ اور اللّٰھم کے لام سے پہلے زبر یا پیش ہو تو موٹا، اور زیر ہو تو باریک پڑھیں۔',
    examples: [
      { arabic: 'قَالَ', note: 'Heavy Alif after Qaaf' },
      { arabic: 'كَانَ', note: 'Light Alif after Kaaf' },
      { arabic: 'قُلْ هُوَ اللّٰهُ', note: 'Heavy Laam in Allah' },
      { arabic: 'بِسْمِ اللّٰهِ', note: 'Light Laam in Allah' },
    ],
  },
  {
    id: 'at-11',
    lessonNo: 'Lesson 11',
    pages: 'pp. 34–36',
    title: 'Rules of Heavy & Light Raa (+ Exercise 2)',
    urduTitle: 'سبق ۱۱ — را کو موٹا اور باریک پڑھنے کے قواعد اور مشق نمبر ۲',
    category: 'Characteristics',
    summaryEnglish:
      'Rule 1: Raa with Zabar/Pesh is heavy; with Zer is light. Rule 2: Raa Sakin follows the vowel before it (exception: original Zer followed by heavy letter = heavy). Rule 3: At Waqf, look at the vowel before the last silent letter (Yaa Sakin before Raa makes it light).',
    summaryRoman:
      'Zabar/pesh wali Raa moti, zer wali bareek. Sakin Raa mein pehli harkat dekhein. Yaa sakin ke baad waqf mein Raa bareek.',
    summaryUrdu:
      'قاعدہ ۱: زبر/پیش والی را موٹی، زیر والی باریک۔ قاعدہ ۲: را ساکن سے پہلے زبر/پیش ہو تو موٹی، اصلی زیر ہو تو باریک (بشرطیکہ بعد میں حرفِ مستعلیہ نہ ہو)۔ قاعدہ ۳: یا ساکن کے بعد وقف پر را باریک۔',
    examples: [
      { arabic: 'رَبَّكَ • رُبَمَا • اُرْسِلَ', note: 'Heavy Raa' },
      { arabic: 'رِجَالٌ • فِرْعَوْنَ • مِرْيَةٌ', note: 'Light Raa' },
      { arabic: 'اَلْقَدْرُ • خُسْرٍ', note: 'Heavy at Waqf' },
      { arabic: 'حِجْرٌ • خَيْرٌ • قَدِيْرٌ • بَصِيْرٌ', note: 'Light at Waqf' },
    ],
  },
  {
    id: 'at-12',
    lessonNo: 'Lesson 12',
    pages: 'pp. 37–42',
    title: 'Similar-Sounding Letters (All 6 Groups)',
    urduTitle: 'سبق ۱۲ — ملتی جلتی آوازوں والے حروف کے اوصاف و مشق',
    category: 'Makharij',
    summaryEnglish:
      'Master the 6 tricky Arabic letter pairs/groups that often change word meanings if confused in Salah or Tilawah.',
    summaryRoman:
      '6 aham groups jin ki aawaz milti-julti lagti hai — inhein ghalat padhne se maani badal sakte hain.',
    summaryUrdu:
      'نماز اور تلاوت میں معانی کی حفاظت کے لیے ان ۶ گروپوں کے حروف کا فرق واضح رکھیں۔',
    points: [
      { label: 'ء vs ع', urdu: 'ہمزہ سخت اور جھٹکے والا (يَاْلَمُوْنَ)، عین نرم بغیر جھٹکے کے (يَعْلَمُوْنَ)۔', roman: 'Hamzah sharp & stopped; Ayn soft from mid-throat.' },
      { label: 'ت vs ط', urdu: 'ت باریک (يَتْلُوْنَ، تَابَ، تِيْنٌ)، ط موٹی (مَطْلَعُ، طَابَ، طِيْنٌ)۔', roman: 'Taa light; Taa (ط) heavy & full.' },
      { label: 'ث vs س vs ص', urdu: 'ث نرم (نَثْرٌ)، س باریک سیٹی (نَسْرٌ)، ص موٹی سیٹی (نَصْرٌ)۔', roman: 'Thaa soft no whistle; Seen light whistle; Saad heavy whistle.' },
      { label: 'ح vs ہ', urdu: 'ح درمیانِ حلق سے رگڑ کر (بَحْرٌ، حَلَالٌ)، ہ سینے کی طرف سے (شَهْرٌ، هِلَالٌ)۔', roman: 'Haa (ح) crisp mid-throat; Haa (ہ) airy chest-side.' },
      { label: 'ذ vs ز vs ظ vs ض', urdu: 'ذ باریک نرم (يَذْكُرُوْنَ)، ز باریک سیٹی (زِيْنَةٌ)، ظ موٹی نرم (يَظْلِمُوْنَ)، ض موٹی داڑھوں سے (يَضْرِبُوْنَ)۔', roman: 'Distinguish soft (ذ), whistle (ز), heavy soft (ظ), molar edge (ض).' },
      { label: 'ق vs ك', urdu: 'ق موٹا جھٹکے والا (قَلْبٌ، قُلْ)، ك باریک (كَلْبٌ، كُلْ)۔', roman: 'Qaaf heavy (heart / say); Kaaf light (dog / all).' },
    ],
    examples: [
      { arabic: 'تَابَ / طَابَ', note: 'Repented / Became pleasant' },
      { arabic: 'نَثْرٌ / نَسْرٌ / نَصْرٌ', note: 'Thaa / Seen / Saad' },
      { arabic: 'حَلَالٌ / هِلَالٌ', note: 'Haa / Haa' },
      { arabic: 'قَلْبٌ / كَلْبٌ', note: 'Qaaf / Kaaf' },
    ],
  },
  {
    id: 'at-13',
    lessonNo: 'Lesson 13',
    pages: 'pp. 43–45',
    title: 'Madd — Rules of Elongation',
    urduTitle: 'سبق ۱۳ — مد یعنی کھینچ کر پڑھنے کے قاعدے',
    category: 'Elongation',
    summaryEnglish:
      'Rule 1: Natural Madd (Alif/Waw/Yaa Maddah & standing vowels). Rule 2: Big Madd (~ thick sign) stretch strongly; Small Madd or stopping allows medium or long stretch.',
    summaryRoman:
      'Qaida 1: Huroof-e-Maddah aur khadi harakat. Qaida 2: Badi Madd ko khoob kheenchein, chhoti madd ya waqf par darmiyana ya lamba dono sahih.',
    summaryUrdu:
      'قاعدہ ۱: حروفِ مدہ اور کھڑی زبر/زیر/الٹا پیش کو کھینچیں۔ قاعدہ ۲: جس حرف پر بڑی مد ہو اسے خوب کھینچیں، اور چھوٹی مد یا وقف کی صورت میں کچھ یا زیادہ کھینچنا دونوں درست ہیں۔',
    examples: [
      { arabic: 'عَادٍ • دَاوٗدُ • قِيْلَ • يَرَهٗ', note: 'Natural Madd (2 counts)' },
      { arabic: 'جَآءَ • اَلْـٰٔنَ • دَآبَّةٍ • الٓمّ • عٓسٓقٓ', note: 'Big Madd' },
      { arabic: 'اَلْعٰلَمِيْنَ • يُنْفِقُوْنَ • صَيْفٌ • خَوْفٌ', note: 'Small / Waqf Madd' },
      { arabic: 'حَآجَّةً • كَآفَّةً • وَلَا الضَّآلِّيْنَ', note: 'Book drill words' },
    ],
  },
  {
    id: 'at-14',
    lessonNo: 'Lesson 14',
    pages: 'p. 46',
    title: 'Shaddah Delivery & Difficult Practice Words',
    urduTitle: 'سبق ۱۴ — شد کی ادائیگی اور مشکل الفاظ کی مشق',
    category: 'Joining',
    summaryEnglish:
      'Hold firmly on the doubled letter without breaking the sound in the middle. Practice back-to-back Shaddah words directly from the book.',
    summaryRoman:
      'Mushaddad harf par sakhti se thoda rukein magar aawaz na toote.',
    summaryUrdu:
      'شد تین شوشے والی علامت ہے؛ مشدد حرف دو بار پڑھا جاتا ہے اور درمیان میں آواز نہیں توڑنی چاہیے۔',
    examples: [
      { arabic: 'ضُرٌّ مَّسَّهٗ', note: 'Double Shaddah drill' },
      { arabic: 'مَدَّ الظِّلَّ', note: 'Book drill' },
      { arabic: 'لَيَمَسَّنَّ الَّذِيْنَ', note: 'Book drill' },
      { arabic: 'كُلًّا لَّمَّا', note: 'Book drill' },
      { arabic: 'زَيَّنَّا السَّمَآءَ', note: 'Book drill' },
      { arabic: 'دُرِّيٌّ يُّوْقَدُ', note: 'Book drill' },
      { arabic: 'بَحْرٍ لُّجِّيٍّ يَّغْشٰهُ', note: 'Book drill' },
    ],
  },
  {
    id: 'at-15',
    lessonNo: 'Lesson 15',
    pages: 'pp. 47–48',
    title: 'Qamari & Shamsi Letters',
    urduTitle: 'سبق ۱۵ — حروفِ قمری اور حروفِ شمسی',
    category: 'Tajweed Rules',
    summaryEnglish:
      '14 Shamsi letters merge the Laam of "Al-" (Laam is silent): ت ث د ذ ر ز س ش ص ض ط ظ ل ن. 14 Qamari letters pronounce the Laam clearly: ء ب ج ح خ ع غ ف ق ك م و ه ی.',
    summaryRoman:
      'Shamsi (14): "Al" ka laam nahi padha jaata. Qamari (14): laam saaf padha jaata hai.',
    summaryUrdu:
      'لامِ تعریف (ال) کے بعد حروفِ شمسی آئیں تو لام کا ادغام ہوگا، اور حروفِ قمری آئیں تو لام کا ادغام نہیں ہوگا بلکہ واضح پڑھا جائے گا۔',
    examples: [
      { arabic: 'اَلشَّمْسُ • اَلزَّيْتُوْنَ • وَالسَّلَامُ', note: 'Shamsi (silent Laam)' },
      { arabic: 'فِي التَّابُوْتِ • عَمِلُوا الصّٰلِحٰتِ', note: 'Shamsi examples' },
      { arabic: 'اَلْكَوْثَرُ • اَلْقَارِعَةُ • اَلْحَمْدُ', note: 'Qamari (clear Laam)' },
    ],
  },
  {
    id: 'at-16',
    lessonNo: 'Lesson 16',
    pages: 'p. 49',
    title: 'Rules of Ghunnah (Nasal Sound)',
    urduTitle: 'سبق ۱۶ — غنہ یعنی گنگی آواز کے ساتھ پڑھنے کے قاعدے',
    category: 'Tajweed Rules',
    summaryEnglish:
      'Rule 1: Always make Ghunnah on Noon Mushaddad (نّ) and Meem Mushaddad (مّ). Rule 2: Meem Sakin has Ghunnah only before م or ب. Rule 3: Noon Sakin/Tanween has NO Ghunnah before the 6 throat letters, ل, or ر; Ghunnah applies on the other 20 letters.',
    summaryRoman:
      'Noon/Meem mushaddad par hamesha ghunnah. Meem sakin par sirf م/ب ke aage ghunnah. Noon sakin/tanween par 6 halqi + ل + ر ke alawa ghunnah.',
    summaryUrdu:
      'قاعدہ ۱: نّ اور مّ پر ہمیشہ غنہ ہوگا۔ قاعدہ ۲: م ساکن پر صرف م اور ب سے پہلے غنہ۔ قاعدہ ۳: نون ساکن و تنوین کے بعد ۶ حروفِ حلقی، ل اور ر آئیں تو غنہ نہیں ہوگا، باقی ۲۰ حروف میں غنہ ہوگا۔',
    examples: [
      { arabic: 'اِنَّ الَّذِيْنَ • عَمَّ يَتَسَآءَلُوْنَ • اُمُّ الْكِتَابِ', note: 'Noon / Meem Mushaddad' },
      { arabic: 'وَلَكُمْ مَّا كَسَبْتُمْ • يَعْتَصِمْ بِاللّٰهِ', note: 'Meem Sakin + Ghunnah' },
      { arabic: 'لَمْ يَلِدْ وَلَمْ يُوْلَدْ وَلَمْ يَكُنْ لَّهٗ', note: 'No Ghunnah' },
    ],
  },
  {
    id: 'at-17',
    lessonNo: 'Lesson 17',
    pages: 'pp. 50–53',
    title: '4 Rules of Noon Sakinah & Tanween',
    urduTitle: 'سبق ۱۷ — نون ساکن اور تنوین کے چار حال',
    category: 'Tajweed Rules',
    summaryEnglish:
      'All 28 letters divide cleanly: 6 Izhar (throat: ء ه ع ح غ خ), 6 Idgham (ي ر م ل و ن — 4 with Ghunnah, ل/ر without), 1 Iqlab (ب → Meem), and 15 Ikhfa. Note the 7 Idgham exceptions!',
    summaryRoman:
      '6 Izhar + 6 Idgham + 1 Iqlab + 15 Ikhfa = 28 huroof (Alif sakin ke baad nahi aata). 7 jagahon par Idgham nahi hota.',
    summaryUrdu:
      '۲۸ حروف کی تقسیم: ۶ اظہار (حروفِ حلقی)، ۶ ادغام (یرملون)، ۱ اقلاب (ب)، اور ۱۵ اخفاء۔ نوٹ: الف حرفِ ساکن کے بعد نہیں آتا، اور ۷ مقامات پر ادغام نہیں ہوتا۔',
    points: [
      { label: 'Izhar (6 Throat)', urdu: 'ء، ہ، ع، ح، غ، خ — بغیر غنہ کے واضح پڑھیں۔', roman: 'No Ghunnah — clear sound.' },
      { label: 'Idgham Ma‘al Ghunnah (4)', urdu: 'ی، و، م، ن — ملا کر غنہ کے ساتھ۔', roman: 'Merge with nasal Ghunnah.' },
      { label: 'Idgham Bila Ghunnah (2)', urdu: 'ل، ر — ملا کر بغیر غنہ کے۔', roman: 'Merge without Ghunnah.' },
      { label: '7 Idgham Exceptions', urdu: 'صِنْوَانٌ، قِنْوَانٌ، بُنْيَانٌ، دُنْيَا، يٰسٓ وَالْقُرْاٰنِ، نٓ وَالْقَلَمِ، مَنْ رَاقٍ (سکتہ)', roman: 'Do NOT merge these 7 words/places.' },
      { label: 'Iqlab (1: ب)', urdu: 'نون ساکن یا تنوین کو میم سے بدل کر غنہ کے ساتھ۔', roman: 'Change Noon/Tanween into Meem before Baa.' },
      { label: 'Ikhfa Haqiqi (15)', urdu: 'ت ث ج د ذ ز س ش ص ض ط ظ ف ق ك — نرم غنہ کے ساتھ۔', roman: 'Soft nasal concealment.' },
    ],
    examples: [
      { arabic: 'مِنْ اَخِيْهِ • مَنْ حَرَّمَ • رَبٌّ غَفُوْرٌ', note: 'Izhar Halqi' },
      { arabic: 'مِنْ يَّقُوْلُ • مِنْ مَّآءٍ • مِنْ لَّدُنْهُ', note: 'Idgham' },
      { arabic: 'مِنْ بَعْدِ • كِرَامٍ بَرَرَةٍ • سَمِيْعٌ بَصِيْرٌ', note: 'Iqlab (→ m)' },
      { arabic: 'اَنْزَلْنَا • كُتُبٌ قَيِّمَةٌ • رَسُوْلٍ كَرِيْمٍ', note: 'Ikhfa Haqiqi' },
    ],
  },
  {
    id: 'at-18',
    lessonNo: 'Lesson 18',
    pages: 'pp. 54–56',
    title: '3 Rules of Meem Sakinah (+ Exercise 3)',
    urduTitle: 'سبق ۱۸ — میم ساکن کی تین حالتیں اور مشق نمبر ۳',
    category: 'Tajweed Rules',
    summaryEnglish:
      'Idgham Shafawi (before 1 letter: م), Ikhfa Shafawi (before 1 letter: ب), and Izhar Shafawi (before the remaining 26 letters).',
    summaryRoman:
      'Idgham Shafawi (م)، Ikhfa Shafawi (ب)، Izhar Shafawi (baqi 26 huroof).',
    summaryUrdu:
      'میم ساکن کے بعد م آئے تو ادغامِ شفوی (غنہ)، ب آئے تو اخفائے شفوی (غنہ)، اور باقی ۲۶ حروف آئیں تو اظہارِ شفوی (بغیر غنہ) ہوگا۔',
    examples: [
      { arabic: 'اِلَيْكُمْ مُّرْسَلُوْنَ', note: 'Idgham Shafawi (م)' },
      { arabic: 'وَمَاهُمْ بِمُؤْمِنِيْنَ', note: 'Ikhfa Shafawi (ب)' },
      { arabic: 'لَمْ يَلِدْ وَلَمْ يُوْلَدْ • اَلَمْ تَرَ', note: 'Izhar Shafawi (26 letters)' },
    ],
  },
  {
    id: 'at-19',
    lessonNo: 'Lesson 19',
    pages: 'p. 57',
    title: 'Rumuz-e-Awqaf & I‘adah (Repeat)',
    urduTitle: 'سبق ۱۹ — رموزِ اوقاف اور اعادہ کا طریقہ',
    category: 'Waqf',
    summaryEnglish:
      'Learn the 6 core stopping symbols and the Q&A rule on repeating (I‘adah) when pausing mid-verse for breath.',
    summaryRoman:
      '6 aham waqf nishaan aur beech ayat mein saans tootne par peeche se mila kar padhne (I‘adah) ka qaidah.',
    summaryUrdu:
      'قرآن میں ٹھہرنے کے رموز (○، م، ط، ج، ز، لا) اور سانس ٹوٹنے پر پچھلے مناسب لفظ سے دوبارہ ملا کر پڑھنے (اعادہ) کا طریقہ۔',
    points: [
      { label: '○ (Ayah End)', urdu: 'آیت کے ختم پر ٹھہرنا مسنون ہے۔', roman: 'Stop at end of verse.' },
      { label: 'م (Waqf Lazim)', urdu: 'یہاں ٹھہرنا ضروری ہے۔', roman: 'Compulsory stop.' },
      { label: 'ط (Waqf Mutlaq)', urdu: 'یہاں ٹھہرنا بہتر ہے۔', roman: 'Better to stop.' },
      { label: 'ج (Waqf Jaiz)', urdu: 'ٹھہرنا اور نہ ٹھہرنا دونوں جائز۔', roman: 'Stop or continue — both allowed.' },
      { label: 'ز (Waqf Mujawwaz)', urdu: 'نہ ٹھہرنا بہتر، سانس ٹوٹے تو ٹھہر سکتے ہیں۔', roman: 'Better to continue.' },
      { label: 'لا (Do Not Stop)', urdu: 'یہاں نہ ٹھہریں؛ ٹھہرنا پڑے تو اعادہ کریں۔', roman: 'Do not stop; if out of breath, repeat back.' },
    ],
  },
  {
    id: 'at-20',
    lessonNo: 'Lesson 20',
    pages: 'p. 58',
    title: 'Huroof-e-Mawquf Alayh (How to Stop)',
    urduTitle: 'سبق ۲۰ — حروفِ موقوف علیہ (وقف کی حالت میں تبدیلی)',
    category: 'Waqf',
    summaryEnglish:
      'Exact table comparing Wasl (joining) vs Waqf (stopping) across short vowels, Tanween, standing vowels, round Taa (ة), long Taa (ت), and Shaddah.',
    summaryRoman:
      'Waqf karte waqt aakhiri harf kaise padhein: zabar/zer/pesh/do zer/do pesh sakin, gol taa "h", aur do zabar alif ban jaata hai.',
    summaryUrdu:
      'وقف کرتے وقت حروفِ مدہ یا ساکن حرف میں تبدیلی نہیں آتی۔ زبر، زیر، پیش، دو زیر، دو پیش ساکن ہو جاتے ہیں۔ گول ة ہاء ساکن، اور دو زبر ایک الف میں بدل جاتا ہے۔',
    examples: [
      { arabic: 'ذٰلِكَ ← ذٰلِكْ', note: 'Zabar → Sukoon' },
      { arabic: 'يَوْمِ ← يَوْمْ', note: 'Zer → Sukoon' },
      { arabic: 'نَعْبُدُ ← نَعْبُدْ', note: 'Pesh → Sukoon' },
      { arabic: 'مَخْتُوْمٍ ← مَخْتُوْمْ', note: 'Do Zer → Sukoon' },
      { arabic: 'قُرْاٰنٌ ← قُرْاٰنْ', note: 'Do Pesh → Sukoon' },
      { arabic: 'مُسْفِرَةٌ ← مُسْفِرَهْ', note: 'Round Taa → Haa Sakin' },
      { arabic: 'اَبْوَابًا ← اَبْوَابَا', note: 'Do Zabar → Alif' },
      { arabic: 'يَظُنُّ ← يَظُنّْ', note: 'Hold doubled letter' },
      { arabic: 'مَعْدُوْدَاتٍ ← مَعْدُوْدَاتْ', note: 'Long Taa → Taa Sakin' },
    ],
  },
  {
    id: 'at-21',
    lessonNo: 'Lesson 21',
    pages: 'p. 59',
    title: 'Huroof-e-Muqatta‘at Pronunciation Table',
    urduTitle: 'سبق ۲۱ — حروفِ مقطعات کا تلفظ',
    category: 'Special Topics',
    summaryEnglish:
      'Exact recitation spellings for all combinations of Quranic disjointed opening letters, including joined forms like الٓمّ اللّٰهُ and نٓ وَالْقَلَمِ.',
    summaryRoman:
      'Tamam Muqatta‘at ki sahi adaayegi aur unke jodne ke khaas qawaid (maslan Alif Laam Meem Allah).',
    summaryUrdu:
      'قرآن کی ۲۹ سورتوں کے شروع میں آنے والے تمام حروفِ مقطعات کے ہجے اور صحیح تلفظ۔',
    examples: [
      { arabic: 'صٓ • قٓ • نٓ', note: 'Single letter (strong Madd)' },
      { arabic: 'طٰهٰ • يٰسٓ • حٰمٓ', note: '2 letters' },
      { arabic: 'الٓمّ • الٓرٰ • طٰسٓمّ', note: '3 letters' },
      { arabic: 'الٓمّصٓ • الٓمّرٰ', note: '4 letters' },
      { arabic: 'حٰمٓ عٓسٓقٓ • كٰهٰيٰعٓصٓ', note: '5 letters' },
      { arabic: 'الٓمّ اللّٰهُ', note: 'Meem joins with Fathah' },
      { arabic: 'نٓ وَالْقَلَمِ', note: 'Izhar (Noon sound stays clear)' },
    ],
  },
  {
    id: 'at-22',
    lessonNo: 'Lesson 22',
    pages: 'pp. 60–66',
    title: 'Signs, Benefits, Zaid Alif & 7 Waqf Alifs',
    urduTitle: 'سبق ۲۲ — علامات، ضروری فوائد اور زائد الف (رسم الخط)',
    category: 'Special Topics',
    summaryEnglish:
      'Words written with an extra Alif (marked with a small circle ○) are NOT read either when continuing or stopping. Also learn the 7 special words whose final Alif is dropped when continuing (Wasl) but read when stopping (Waqf).',
    summaryRoman:
      'Zaid Alif (gol nishaan wala) wasl aur waqf dono mein nahi padha jaata. 7 khaas kalmaat ka Alif sirf waqf mein padha jaata hai.',
    summaryUrdu:
      'قرآن میں بعض جگہ الف پر گول نشان ہوتا ہے جو وصل اور وقف دونوں میں نہیں پڑھا جاتا۔ نیز ۷ کلمات ایسے ہیں جن کا آخری الف وصل میں نہیں بلکہ صرف وقف میں پڑھا جاتا ہے۔',
    points: [
      { label: 'Zaid Alif Examples', urdu: 'لِتَتْلُوْا (13:30)، لَنْ نَّدْعُوَا (18:14)، لِيَرْبُوَا (30:39)، لَاَ نْتُمْ (59:13)', roman: 'Do NOT pronounce the extra Alif.' },
      { label: '7 Words (Alif read ONLY at Waqf)', urdu: 'اَنَا (ہر جگہ)، لٰكِنَّا (18:38)، الظُّنُوْنَا (33:10)، الرَّسُوْلَا (33:66)، السَّبِيْلَا (33:67)، سَلَاسِلَا (76:4)، قَوَارِيْرَا پہلا (76:15)', roman: 'Short when continuing; Alif read only if stopping.' },
      { label: 'Exception Note (Always read)', urdu: 'اَنَامِلَ، اَنَاسِيَّ، اَنَابَ، اَنَابُوْا، لِلْاَنَامِ میں الف ہمیشہ پڑھا جائے گا۔', roman: 'Always pronounce the Alif in these words.' },
    ],
    examples: [
      { arabic: 'بَصْطَةً (س) • يَبْصُطُ (س)', note: 'Al-A‘raf 7:69 & Al-Baqarah 2:245' },
      { arabic: 'اَنَا • لٰكِنَّا • الرَّسُوْلَا', note: 'Read Alif only on stopping' },
    ],
  },
  {
    id: 'at-sajdah-adab',
    lessonNo: 'Bonus 1',
    pages: 'pp. 66–69',
    title: 'Sajdah Tilawah & Adab-e-Tilawat',
    urduTitle: 'سجدہ تلاوت اور آدابِ تلاوت',
    category: 'Etiquettes',
    summaryEnglish:
      'When reading or hearing an Ayah of Sajdah, perform 1 prostration saying Allahu Akbar, recite the Sajdah Tilawah dua 3 times, and rise with Allahu Akbar. Always begin with sincerity, Wudu (best), Ta‘awwudh, and Tasmiyah (except Surah At-Tawbah).',
    summaryRoman:
      'Sajdah Tilawah ki ayat par ek sajda karein aur ye dua 3 baar padhein. Tilawat se pehle Ta‘awwudh aur Surah ke shuru mein Bismillah (Siwaye At-Tawbah) padhein.',
    summaryUrdu:
      'قرآن میں جہاں "السجدہ" کی علامت آئے تو پڑھنے اور سننے والے کو ایک سجدہ کرنا چاہیے۔ تلاوت کے آداب میں اخلاص، باوضو ہونا، تعوذ اور تسمیہ پڑھنا (سورۃ التوبہ کے سوا) اور آہستہ ترتیل سے پڑھنا شامل ہے۔',
    examples: [
      {
        arabic: 'سَجَدَ وَجْهِيَ لِلَّذِيْ خَلَقَهٗ وَصَوَّرَهٗ وَشَقَّ سَمْعَهٗ وَبَصَرَهٗ بِحَوْلِهٖ وَقُوَّتِهٖ فَتَبَارَكَ اللّٰهُ اَحْسَنُ الْخٰلِقِيْنَ',
        note: 'Recite 3× in Sajdah Tilawah (p. 67)',
      },
      { arabic: 'اَعُوْذُ بِاللّٰهِ مِنَ الشَّيْطٰنِ الرَّجِيْمِ', note: 'Ta‘awwudh / Isti‘adhah' },
      { arabic: 'بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ', note: 'Tasmiyah / Basmalah' },
    ],
  },
  {
    id: 'at-responses',
    lessonNo: 'Bonus 2',
    pages: 'pp. 70–72',
    title: 'Responses to Specific Quranic Verses',
    urduTitle: 'مختلف آیات کے جوابات اور تلاوت کے بعد کی دعا',
    category: 'Etiquettes',
    summaryEnglish:
      'Sunnah responses when reciting verses of mercy, punishment, Surah Ar-Rahman, Al-Waqi‘ah, Al-Mulk, Al-A‘la (87), and At-Tin (95). (Note: printed book p.70 lists 94/98 for Al-A‘la/At-Tin; canonical Surah numbers are 87 and 95.)',
    summaryRoman:
      'Rehmat, Azaab aur khaas suraton ki ayaton par maasoor jawab dena aur tilawat ke baad Surah As-Saffat ki aakhiri 3 ayatein padhna.',
    summaryUrdu:
      'تلاوت کے دوران رحمت، عذاب، اور مخصوص آیات پر سنت جوابات دیں اور ختمِ مجلس پر سورۃ الصافات کی آخری تین آیات پڑھیں۔',
    points: [
      { label: 'Mercy / Paradise verses', urdu: 'اَللّٰهُمَّ إِنَّا نَسْأَلُكَ الْجَنَّةَ', roman: 'Ask Allah for Jannah.' },
      { label: 'Punishment verses', urdu: 'اَللّٰهُمَّ إِنَّا نَعُوْذُ بِكَ مِنَ النَّارِ', roman: 'Seek refuge from the Fire.' },
      { label: 'Surah Al-A‘la (87) / Al-Waqi‘ah (56:96)', urdu: 'سُبْحَانَ رَبِّيَ الْأَعْلٰى / سُبْحَانَ رَبِّيَ الْعَظِيْمِ', roman: 'Respond quietly with Tasbih.' },
      { label: 'Surah At-Tin (95:8)', urdu: 'بَلٰى وَأَنَا عَلٰى ذٰلِكَ مِنَ الشَّاهِدِيْنَ', roman: 'Balaa wa ana alaa dhaalika minash-shaahideen.' },
      { label: 'After Al-Fatihah / Al-Baqarah', urdu: 'آمین کہنا سنت ہے۔', roman: 'Say Ameen.' },
    ],
    examples: [
      {
        arabic: 'سُبْحٰنَ رَبِّكَ رَبِّ الْعِزَّةِ عَمَّا يَصِفُوْنَ ۝ وَسَلٰمٌ عَلَى الْمُرْسَلِيْنَ ۝ وَالْحَمْدُ لِلّٰهِ رَبِّ الْعٰلَمِيْنَ',
        note: 'Closing verses (Surah As-Saffat 37:180–182)',
      },
    ],
  },
  {
    id: 'at-hijjay',
    lessonNo: 'Bonus 3',
    pages: 'pp. 74–82',
    title: 'Compound Letters, Hijjay Method & Exercise 4',
    urduTitle: 'مرکب حروف اور ہجے کرنے کا طریقہ (+ مشق نمبر ۴)',
    category: 'Special Topics',
    summaryEnglish:
      'Practical teaching guide from the end of the book showing step-by-step Hijjay (spelling out letters + harakat) for beginners and children.',
    summaryRoman:
      'Bachon aur naye sikhne walon ke liye har lafz ko tod kar (Hijjay karke) padhne ka aasaan tariqa.',
    summaryUrdu:
      'ابتدائی طلبہ کے لیے مرکب حروف پڑھانے اور الفاظ کے درست ہجے کر کے جوڑنے کا عملی طریقہ (کتاب کا صفحہ ۸۲)۔',
    points: [
      { label: 'اَبَدًا', urdu: 'ہمزہ زبر اَ، با زبر بَ، اَبَ — دال دو زبر دًا (اَبَدًا)۔ الف نہیں پڑھا جائے گا۔', roman: 'Hamzah zabar a, baa zabar ba, daal do zabar dan = Abadan.' },
      { label: 'بَرَرَةٍ', urdu: 'با زبر بَ، را زبر رَ، بَرَ — را زبر رَ، بَرَرَ — تا دو زیر تٍ = بَرَرَةٍ۔', roman: 'Ba-ra-ra-tin step-by-step spelling.' },
      { label: 'بَا • بُوْ • بِيْ', urdu: 'با زبر الف = بَا، با پیش واو = بُوْ، با زیر یا = بِيْ۔', roman: 'How to spell Maddah syllables.' },
      { label: 'يَزَّكّٰى', urdu: 'یا زبر زا يَزْ — زا زبر کاف زَكْ — کاف کھڑی زبر كٰى = يَزَّكّٰى۔', roman: 'How to spell doubled (Shaddah) words.' },
    ],
  },
];

export const NOORANI_ARABIC_FONT_STORAGE_KEY = 'noorani_arabic_font_v1';
export const NOORANI_COMPLETED_STORAGE_KEY = 'noorani_completed_lessons_v1';
