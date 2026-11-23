// Authentic Bikram Sambat (BS) <-> Gregorian (AD) Calendar Engine & Nepal Holidays Dataset

export interface BsDate {
  year: number;
  month: number; // 1 = Baisakh ... 12 = Chaitra
  day: number;
  weekday: number; // 0 = Sunday ... 6 = Saturday
}

export interface NepaliHolidayEvent {
  id: string;
  titleEn: string;
  titleNp: string;
  description: string;
  category: 'public_holiday' | 'festival' | 'cultural' | 'observance';
  isPublicHoliday: boolean;
  bsYear?: number; // undefined means repeats every BS year on bsMonth/bsDay
  bsMonth: number;
  bsDay: number;
}

export interface NepaliMonthMeta {
  number: number;
  nameEn: string;
  nameNp: string;
  approxAd: string;
}

export const NEPALI_MONTHS: NepaliMonthMeta[] = [
  { number: 1, nameEn: 'Baisakh', nameNp: 'बैशाख', approxAd: 'Apr / May' },
  { number: 2, nameEn: 'Jestha', nameNp: 'जेठ', approxAd: 'May / Jun' },
  { number: 3, nameEn: 'Ashadh', nameNp: 'असार', approxAd: 'Jun / Jul' },
  { number: 4, nameEn: 'Shrawan', nameNp: 'साउन', approxAd: 'Jul / Aug' },
  { number: 5, nameEn: 'Bhadra', nameNp: 'भदौ', approxAd: 'Aug / Sep' },
  { number: 6, nameEn: 'Ashwin', nameNp: 'असोज', approxAd: 'Sep / Oct' },
  { number: 7, nameEn: 'Kartik', nameNp: 'कार्तिक', approxAd: 'Oct / Nov' },
  { number: 8, nameEn: 'Mangsir', nameNp: 'मंसिर', approxAd: 'Nov / Dec' },
  { number: 9, nameEn: 'Poush', nameNp: 'पुष', approxAd: 'Dec / Jan' },
  { number: 10, nameEn: 'Magh', nameNp: 'माघ', approxAd: 'Jan / Feb' },
  { number: 11, nameEn: 'Falgun', nameNp: 'फागुन', approxAd: 'Feb / Mar' },
  { number: 12, nameEn: 'Chaitra', nameNp: 'चैत', approxAd: 'Mar / Apr' },
];

export const NEPALI_WEEKDAYS = [
  { index: 0, shortEn: 'Sun', fullEn: 'Sunday', shortNp: 'आइत', fullNp: 'आइतबार' },
  { index: 1, shortEn: 'Mon', fullEn: 'Monday', shortNp: 'सोम', fullNp: 'सोमबार' },
  { index: 2, shortEn: 'Tue', fullEn: 'Tuesday', shortNp: 'मंगल', fullNp: 'मंगलबार' },
  { index: 3, shortEn: 'Wed', fullEn: 'Wednesday', shortNp: 'बुध', fullNp: 'बुधबार' },
  { index: 4, shortEn: 'Thu', fullEn: 'Thursday', shortNp: 'बिहि', fullNp: 'बिहिबार' },
  { index: 5, shortEn: 'Fri', fullEn: 'Friday', shortNp: 'शुक्र', fullNp: 'शुक्रबार' },
  { index: 6, shortEn: 'Sat', fullEn: 'Saturday', shortNp: 'शनि', fullNp: 'शनिबार' },
];

// Official BS month day counts (2080 - 2085 BS), anchored at 2080-01-01 BS = 2023-04-14 AD
export const BS_MONTH_DAYS: Record<number, number[]> = {
  2080: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30], // 366 days -> 2081 starts 2024-04-13
  2081: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31], // 366 days -> 2082 starts 2025-04-14
  2082: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30], // 365 days -> 2083 starts 2026-04-14
  2083: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30], // 365 days -> 2084 starts 2027-04-14
  2084: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31], // 366 days -> 2085 starts 2028-04-13
  2085: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 30], // 365 days
};

export const SUPPORTED_BS_YEARS = Object.keys(BS_MONTH_DAYS).map(Number);

const ANCHOR_BS_YEAR = 2080;
const ANCHOR_AD_UTC = Date.UTC(2023, 3, 14); // 2023-04-14 (month is 0-indexed)
const MS_PER_DAY = 86400000;

const NEPALI_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];

export function toNepaliDigits(val: number | string): string {
  return String(val).replace(/[0-9]/g, (d) => NEPALI_DIGITS[Number(d)]);
}

export function formatAdIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDaysInBsMonth(bsYear: number, bsMonth: number): number {
  const arr = BS_MONTH_DAYS[bsYear];
  if (!arr || bsMonth < 1 || bsMonth > 12) return 30;
  return arr[bsMonth - 1];
}

export function bsToAd(bsYear: number, bsMonth: number, bsDay: number): Date {
  let totalDays = 0;

  if (bsYear >= ANCHOR_BS_YEAR) {
    for (let y = ANCHOR_BS_YEAR; y < bsYear; y++) {
      const months = BS_MONTH_DAYS[y];
      if (!months) break;
      totalDays += months.reduce((a, b) => a + b, 0);
    }
    const currMonths = BS_MONTH_DAYS[bsYear];
    if (currMonths) {
      for (let m = 0; m < bsMonth - 1; m++) {
        totalDays += currMonths[m];
      }
    }
    totalDays += bsDay - 1;
  }

  const utc = ANCHOR_AD_UTC + totalDays * MS_PER_DAY;
  const d = new Date(utc);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

export function adToBs(adDate: Date): BsDate {
  const targetUtc = Date.UTC(adDate.getFullYear(), adDate.getMonth(), adDate.getDate());
  let diffDays = Math.floor((targetUtc - ANCHOR_AD_UTC) / MS_PER_DAY);

  // Clamp gracefully if outside supported range
  if (diffDays < 0) {
    return { year: ANCHOR_BS_YEAR, month: 1, day: 1, weekday: adDate.getDay() };
  }

  for (const year of SUPPORTED_BS_YEARS) {
    const months = BS_MONTH_DAYS[year];
    for (let m = 0; m < 12; m++) {
      const daysInMonth = months[m];
      if (diffDays < daysInMonth) {
        return {
          year,
          month: m + 1,
          day: diffDays + 1,
          weekday: adDate.getDay(),
        };
      }
      diffDays -= daysInMonth;
    }
  }

  const lastYear = SUPPORTED_BS_YEARS[SUPPORTED_BS_YEARS.length - 1];
  return {
    year: lastYear,
    month: 12,
    day: getDaysInBsMonth(lastYear, 12),
    weekday: adDate.getDay(),
  };
}

// Approximate Lunar Tithi & Paksha based on known New Moon epoch (2024-01-11 11:57 UTC)
const TITHI_NAMES = [
  { np: 'प्रतिपदा', en: 'Pratipada' },
  { np: 'द्वितीया', en: 'Dwitiya' },
  { np: 'तृतीया', en: 'Tritiya' },
  { np: 'चतुर्थी', en: 'Chaturthi' },
  { np: 'पञ्चमी', en: 'Panchami' },
  { np: 'षष्ठी', en: 'Shashthi' },
  { np: 'सप्तमी', en: 'Saptami' },
  { np: 'अष्टमी', en: 'Ashtami' },
  { np: 'नवमी', en: 'Navami' },
  { np: 'दशमी', en: 'Dashami' },
  { np: 'एकादशी', en: 'Ekadashi' },
  { np: 'द्वादशी', en: 'Dwadashi' },
  { np: 'त्रयोदशी', en: 'Trayodashi' },
  { np: 'चतुर्दशी', en: 'Chaturdashi' },
];

export function getLunarPanchanga(adDate: Date): {
  pakshaNp: string;
  pakshaEn: string;
  tithiNp: string;
  tithiEn: string;
  isFullMoon: boolean;
  isNewMoon: boolean;
} {
  const NEW_MOON_EPOCH = Date.UTC(2024, 0, 11, 11, 57, 0);
  const SYNODIC_MONTH = 29.53058867;
  // Evaluate at noon Nepal Time (UTC+5:45 => 06:15 UTC)
  const targetUtc = Date.UTC(adDate.getFullYear(), adDate.getMonth(), adDate.getDate(), 6, 15, 0);
  const daysSince = (targetUtc - NEW_MOON_EPOCH) / MS_PER_DAY;
  const age = ((daysSince % SYNODIC_MONTH) + SYNODIC_MONTH) % SYNODIC_MONTH;
  const tithiIndex = Math.floor((age / SYNODIC_MONTH) * 30); // 0..29

  if (tithiIndex === 14) {
    return {
      pakshaNp: 'शुक्ल पक्ष',
      pakshaEn: 'Shukla Paksha',
      tithiNp: 'पूर्णिमा',
      tithiEn: 'Purnima',
      isFullMoon: true,
      isNewMoon: false,
    };
  }
  if (tithiIndex === 29) {
    return {
      pakshaNp: 'कृष्ण पक्ष',
      pakshaEn: 'Krishna Paksha',
      tithiNp: 'औँसी',
      tithiEn: 'Aunsi (New Moon)',
      isFullMoon: false,
      isNewMoon: true,
    };
  }
  if (tithiIndex < 14) {
    const t = TITHI_NAMES[tithiIndex];
    return {
      pakshaNp: 'शुक्ल पक्ष',
      pakshaEn: 'Shukla Paksha',
      tithiNp: t.np,
      tithiEn: t.en,
      isFullMoon: false,
      isNewMoon: false,
    };
  }
  const t = TITHI_NAMES[tithiIndex - 15] || TITHI_NAMES[0];
  return {
    pakshaNp: 'कृष्ण पक्ष',
    pakshaEn: 'Krishna Paksha',
    tithiNp: t.np,
    tithiEn: t.en,
    isFullMoon: false,
    isNewMoon: false,
  };
}

// Recurring Solar Nepal Holidays & National Days (same BS month & day every year)
const RECURRING_BS_EVENTS: NepaliHolidayEvent[] = [
  {
    id: 'nava-barsha',
    bsMonth: 1,
    bsDay: 1,
    titleEn: 'Nepali New Year (Nava Barsha)',
    titleNp: 'नयाँ वर्ष / मेष संक्रान्ति',
    description: 'National public holiday celebrating the start of the Bikram Sambat New Year across Nepal.',
    category: 'public_holiday',
    isPublicHoliday: true,
  },
  {
    id: 'loktantra-diwas',
    bsMonth: 1,
    bsDay: 11,
    titleEn: 'Loktantra Diwas (Democracy Movement Day)',
    titleNp: 'लोकतन्त्र दिवस',
    description: 'Commemorating the historic people’s movement for democracy in Nepal.',
    category: 'observance',
    isPublicHoliday: false,
  },
  {
    id: 'labour-day',
    bsMonth: 1,
    bsDay: 18,
    titleEn: 'International Workers’ Day (May Day)',
    titleNp: 'अन्तर्राष्ट्रिय श्रमिक दिवस',
    description: 'Nationwide public holiday honoring workers and labor rights.',
    category: 'public_holiday',
    isPublicHoliday: true,
  },
  {
    id: 'ganatantra-diwas',
    bsMonth: 2,
    bsDay: 15,
    titleEn: 'Republic Day (Ganatantra Diwas)',
    titleNp: 'गणतन्त्र दिवस',
    description: 'National public holiday celebrating the Federal Democratic Republic of Nepal.',
    category: 'public_holiday',
    isPublicHoliday: true,
  },
  {
    id: 'dhan-diwas',
    bsMonth: 3,
    bsDay: 15,
    titleEn: 'National Paddy Day (Asar 15 · Dahi Chiura)',
    titleNp: 'राष्ट्रिय धान दिवस / दही चिउरा खाने दिन',
    description: 'Traditional monsoon rice-planting festival celebrated with dahi-chiura and folk songs.',
    category: 'cultural',
    isPublicHoliday: false,
  },
  {
    id: 'bhanu-jayanti',
    bsMonth: 3,
    bsDay: 29,
    titleEn: 'Bhanu Jayanti',
    titleNp: 'भानु जयन्ती',
    description: 'Birth anniversary of Adikavi Bhanubhakta Acharya, pioneer of Nepali literature.',
    category: 'cultural',
    isPublicHoliday: false,
  },
  {
    id: 'saune-sankranti',
    bsMonth: 4,
    bsDay: 1,
    titleEn: 'Saune Sankranti (Luto Phalne Din)',
    titleNp: 'साउने संक्रान्ति',
    description: 'First day of Shrawan, marking lush monsoon traditions and green chura/mehendi.',
    category: 'cultural',
    isPublicHoliday: false,
  },
  {
    id: 'kheer-khane-din',
    bsMonth: 4,
    bsDay: 15,
    titleEn: 'Shrawan 15 (Kheer Khane Din)',
    titleNp: 'साउन १५ / खिर खाने दिन',
    description: 'Traditional day for preparing and sharing sweet Nepali kheer with family.',
    category: 'cultural',
    isPublicHoliday: false,
  },
  {
    id: 'constitution-day',
    bsMonth: 6,
    bsDay: 3,
    titleEn: 'Constitution Day (Samvidhan Diwas)',
    titleNp: 'संविधान दिवस (राष्ट्रिय दिवस)',
    description: 'National public holiday celebrating the promulgation of the Constitution of Nepal.',
    category: 'public_holiday',
    isPublicHoliday: true,
  },
  {
    id: 'tamu-lhosar',
    bsMonth: 9,
    bsDay: 15,
    titleEn: 'Tamu Lhosar',
    titleNp: 'तमु ल्होसार',
    description: 'Public holiday celebrating the Gurung New Year with cultural dances and feasts.',
    category: 'public_holiday',
    isPublicHoliday: true,
  },
  {
    id: 'prithvi-jayanti',
    bsMonth: 9,
    bsDay: 27,
    titleEn: 'Prithvi Jayanti & National Unity Day',
    titleNp: 'पृथ्वी जयन्ती तथा राष्ट्रिय एकता दिवस',
    description: 'Public holiday honoring King Prithvi Narayan Shah and the unification of Nepal.',
    category: 'public_holiday',
    isPublicHoliday: true,
  },
  {
    id: 'maghe-sankranti',
    bsMonth: 10,
    bsDay: 1,
    titleEn: 'Maghe Sankranti / Maghi Parva',
    titleNp: 'माघे संक्रान्ति / माघी पर्व',
    description: 'Public holiday celebrating Makar Sankranti & Tharu New Year with ghee, chaku, til ko laddu, and tarul.',
    category: 'public_holiday',
    isPublicHoliday: true,
  },
  {
    id: 'shahid-diwas',
    bsMonth: 10,
    bsDay: 16,
    titleEn: 'Martyrs’ Day (Shahid Diwas)',
    titleNp: 'शहीद दिवस',
    description: 'Public holiday paying tribute to the brave martyrs of Nepal.',
    category: 'public_holiday',
    isPublicHoliday: true,
  },
  {
    id: 'prajatantra-diwas',
    bsMonth: 11,
    bsDay: 7,
    titleEn: 'National Democracy Day (Prajatantra Diwas)',
    titleNp: 'राष्ट्रिय प्रजातन्त्र दिवस',
    description: 'Public holiday marking the historic establishment of democracy in 2007 BS.',
    category: 'public_holiday',
    isPublicHoliday: true,
  },
  {
    id: 'womens-day',
    bsMonth: 11,
    bsDay: 24,
    titleEn: 'International Women’s Day (Nari Diwas)',
    titleNp: 'अन्तर्राष्ट्रिय महिला दिवस',
    description: 'Public holiday celebrating women’s achievements and equality.',
    category: 'public_holiday',
    isPublicHoliday: true,
  },
];

// Year-specific Lunar Festivals & Major Public Holidays (2081, 2082, 2083, 2084 BS)
const YEAR_SPECIFIC_EVENTS: NepaliHolidayEvent[] = [
  // ================= BS 2082 (2025 - 2026) =================
  { id: '2082-buddha', bsYear: 2082, bsMonth: 1, bsDay: 29, titleEn: 'Buddha Jayanti & Ubhauli Parva', titleNp: 'बुद्ध जयन्ती / उभौली पर्व', description: 'Public holiday celebrating the birth, enlightenment, and Mahaparinirvana of Lord Gautam Buddha.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2082-janai', bsYear: 2082, bsMonth: 4, bsDay: 24, titleEn: 'Janai Purnima / Raksha Bandhan', titleNp: 'जनै पूर्णिमा / रक्षा बन्धन', description: 'Public holiday for sacred thread renewal, Kwati feast, and Raksha Bandhan.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2082-gaijatra', bsYear: 2082, bsMonth: 4, bsDay: 25, titleEn: 'Gai Jatra', titleNp: 'गाईजात्रा', description: 'Vibrant cultural festival in Kathmandu Valley honoring departed loved ones.', category: 'festival', isPublicHoliday: true },
  { id: '2082-krishna', bsYear: 2082, bsMonth: 4, bsDay: 31, titleEn: 'Shree Krishna Janmashtami', titleNp: 'श्रीकृष्ण जन्माष्टमी', description: 'Public holiday celebrating the birth of Lord Krishna.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2082-teej', bsYear: 2082, bsMonth: 5, bsDay: 10, titleEn: 'Haritalika Teej', titleNp: 'हरितालिका तीज', description: 'Major Nepali women’s festival celebrated with red attire, songs, dancing, and devotion.', category: 'festival', isPublicHoliday: true },
  { id: '2082-indra', bsYear: 2082, bsMonth: 5, bsDay: 21, titleEn: 'Indra Jatra (Yenya Punhi)', titleNp: 'इन्द्रजात्रा', description: 'Historic Kathmandu festival featuring Kumari Rath Yatra and Lakhey dances.', category: 'festival', isPublicHoliday: true },
  { id: '2082-ghata', bsYear: 2082, bsMonth: 6, bsDay: 6, titleEn: 'Ghatasthapana (Dashain Begins)', titleNp: 'घटस्थापना', description: 'First day of Bada Dashain — sowing sacred Jamara.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2082-fulpati', bsYear: 2082, bsMonth: 6, bsDay: 13, titleEn: 'Fulpati (Dashain Holiday)', titleNp: 'फूलपाती', description: 'Seventh day of Dashain — nationwide holiday begins.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2082-ashtami', bsYear: 2082, bsMonth: 6, bsDay: 14, titleEn: 'Maha Ashtami', titleNp: 'महाअष्टमी', description: 'Eighth day of Bada Dashain.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2082-navami', bsYear: 2082, bsMonth: 6, bsDay: 15, titleEn: 'Maha Navami', titleNp: 'महानवमी', description: 'Ninth day of Bada Dashain — Taleju Temple opens.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2082-dashami', bsYear: 2082, bsMonth: 6, bsDay: 16, titleEn: 'Vijaya Dashami (Tika)', titleNp: 'विजया दशमी (टीका)', description: 'Main day of Bada Dashain — receiving Tika, Jamara, and elders’ blessings.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2082-laxmi', bsYear: 2082, bsMonth: 7, bsDay: 3, titleEn: 'Laxmi Puja (Tihar)', titleNp: 'लक्ष्मी पूजा', description: 'Festival of lights honoring Goddess Laxmi with diyas, rangoli, and Bhailo.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2082-mhapuja', bsYear: 2082, bsMonth: 7, bsDay: 5, titleEn: 'Govardhan Puja · Mha Puja · Nepal Sambat', titleNp: 'गोवर्धन पूजा / म्हः पूजा / नेपाल संवत्', description: 'Public holiday celebrating Mha Puja and Newar New Year.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2082-bhaitika', bsYear: 2082, bsMonth: 7, bsDay: 6, titleEn: 'Bhai Tika (Tihar)', titleNp: 'भाइटीका', description: 'Public holiday celebrating the sacred bond between brothers and sisters.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2082-chhath', bsYear: 2082, bsMonth: 7, bsDay: 10, titleEn: 'Chhath Parva', titleNp: 'छठ पर्व', description: 'Public holiday dedicated to Surya Dev (Sun God) celebrated widely across Terai and Nepal.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2082-udhauli', bsYear: 2082, bsMonth: 8, bsDay: 18, titleEn: 'Udhauli Parva & Yomari Punhi', titleNp: 'उधौली पर्व / योमरी पुन्ही', description: 'Public holiday celebrating Kirat harvest festival and Newar Yomari delicacy.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2082-sonam', bsYear: 2082, bsMonth: 10, bsDay: 5, titleEn: 'Sonam Lhosar', titleNp: 'सोनाम ल्होसार', description: 'Public holiday celebrating the Tamang New Year.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2082-shivaratri', bsYear: 2082, bsMonth: 11, bsDay: 3, titleEn: 'Maha Shivaratri', titleNp: 'महाशिवरात्रि', description: 'Major public holiday honoring Lord Shiva with grand gatherings at Pashupatinath.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2082-gyalpo', bsYear: 2082, bsMonth: 11, bsDay: 6, titleEn: 'Gyalpo Lhosar', titleNp: 'ग्याल्पो ल्होसार', description: 'Public holiday celebrating the Sherpa & Himalayan Tibetan New Year.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2082-holi-hill', bsYear: 2082, bsMonth: 11, bsDay: 18, titleEn: 'Fagu Purnima (Holi – Hilly Regions)', titleNp: 'फागु पूर्णिमा (होली पहाडी जिल्ला)', description: 'Festival of colors celebrated in Kathmandu Valley and hilly districts.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2082-holi-terai', bsYear: 2082, bsMonth: 11, bsDay: 19, titleEn: 'Fagu Purnima (Holi – Terai Regions)', titleNp: 'फागु पूर्णिमा (होली तराई जिल्ला)', description: 'Festival of colors celebrated across the Terai plains.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2082-ramnawami', bsYear: 2082, bsMonth: 12, bsDay: 13, titleEn: 'Ram Nawami', titleNp: 'राम नवमी', description: 'Public holiday celebrating the birth of Lord Rama.', category: 'public_holiday', isPublicHoliday: true },

  // ================= BS 2083 (2026 - 2027) =================
  { id: '2083-mata', bsYear: 2083, bsMonth: 1, bsDay: 4, titleEn: 'Mata Tirtha Aunsi (Mother’s Day)', titleNp: 'मातातीर्थ औँसी (आमाको मुख हेर्ने दिन)', description: 'Nepali Mother’s Day honoring mothers with sweets, gifts, and gratitude.', category: 'cultural', isPublicHoliday: false },
  { id: '2083-buddha', bsYear: 2083, bsMonth: 1, bsDay: 18, titleEn: 'Buddha Jayanti & Ubhauli Parva', titleNp: 'बुद्ध जयन्ती / उभौली पर्व', description: 'Public holiday honoring Lord Gautam Buddha (born in Lumbini, Nepal) and Kirat Ubhauli festival.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2083-guru', bsYear: 2083, bsMonth: 4, bsDay: 13, titleEn: 'Guru Purnima', titleNp: 'गुरु पूर्णिमा', description: 'Day to honor teachers, mentors, and spiritual guides.', category: 'cultural', isPublicHoliday: false },
  { id: '2083-nag', bsYear: 2083, bsMonth: 5, bsDay: 2, titleEn: 'Nag Panchami', titleNp: 'नाग पञ्चमी', description: 'Traditional day of worshipping Nag Devata and posting Nag images above doorways.', category: 'cultural', isPublicHoliday: false },
  { id: '2083-janai', bsYear: 2083, bsMonth: 5, bsDay: 12, titleEn: 'Janai Purnima / Raksha Bandhan', titleNp: 'जनै पूर्णिमा / रक्षा बन्धन', description: 'Public holiday for Janai thread renewal, Kwati soup feast, and Raksha Bandhan.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2083-gaijatra', bsYear: 2083, bsMonth: 5, bsDay: 13, titleEn: 'Gai Jatra', titleNp: 'गाईजात्रा', description: 'Iconic cultural festival of Kathmandu Valley with processions, satire, and remembrance.', category: 'festival', isPublicHoliday: true },
  { id: '2083-krishna', bsYear: 2083, bsMonth: 5, bsDay: 19, titleEn: 'Shree Krishna Janmashtami', titleNp: 'श्रीकृष्ण जन्माष्टमी', description: 'Public holiday celebrating Lord Krishna’s birth with midnight prayers at Patan Krishna Mandir.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2083-kuse', bsYear: 2083, bsMonth: 5, bsDay: 25, titleEn: 'Kushe Aunsi (Father’s Day)', titleNp: 'कुशे औँसी (बुबाको मुख हेर्ने दिन)', description: 'Nepali Father’s Day celebrating fathers with sweets and blessings.', category: 'cultural', isPublicHoliday: false },
  { id: '2083-teej', bsYear: 2083, bsMonth: 5, bsDay: 29, titleEn: 'Haritalika Teej', titleNp: 'हरितालिका तीज', description: 'Joyful festival celebrated by women across Nepal with traditional songs, dances, and Pashupatinath darshan.', category: 'festival', isPublicHoliday: true },
  { id: '2083-indra', bsYear: 2083, bsMonth: 6, bsDay: 9, titleEn: 'Indra Jatra (Yenya Punhi)', titleNp: 'इन्द्रजात्रा', description: 'Grand Kathmandu Valley street festival celebrating Lord Indra and Living Goddess Kumari.', category: 'festival', isPublicHoliday: true },
  { id: '2083-ghata', bsYear: 2083, bsMonth: 6, bsDay: 25, titleEn: 'Ghatasthapana (Dashain Begins)', titleNp: 'घटस्थापना', description: 'Public holiday marking the auspicious start of Bada Dashain 2083.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2083-fulpati', bsYear: 2083, bsMonth: 7, bsDay: 1, titleEn: 'Fulpati (Dashain Holiday)', titleNp: 'फूलपाती', description: 'Seventh day of Bada Dashain — royal Fulpati procession and nationwide vacation.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2083-ashtami', bsYear: 2083, bsMonth: 7, bsDay: 2, titleEn: 'Maha Ashtami', titleNp: 'महाअष्टमी', description: 'Eighth day of Bada Dashain dedicated to Goddess Durga & Kalratri.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2083-navami', bsYear: 2083, bsMonth: 7, bsDay: 3, titleEn: 'Maha Navami', titleNp: 'महानवमी', description: 'Ninth day of Dashain — Taleju Bhawani Temple opens once a year.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2083-dashami', bsYear: 2083, bsMonth: 7, bsDay: 4, titleEn: 'Vijaya Dashami (Dashain Tika)', titleNp: 'विजया दशमी (टीका)', description: 'Nepal’s biggest festival day — family reunions, Tika, Jamara, and blessings.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2083-ekadashi', bsYear: 2083, bsMonth: 7, bsDay: 5, titleEn: 'Dashain Tika (Ekadashi)', titleNp: 'दशैँ टीका (एकादशी)', description: 'Continuation of Dashain Tika visits with relatives and elders.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2083-kojagrat', bsYear: 2083, bsMonth: 7, bsDay: 9, titleEn: 'Kojagrat Purnima', titleNp: 'कोजाग्रत पूर्णिमा', description: 'Final full-moon day concluding the 15-day Bada Dashain celebration.', category: 'festival', isPublicHoliday: false },
  { id: '2083-kag-tihar', bsYear: 2083, bsMonth: 7, bsDay: 20, titleEn: 'Kag Tihar (Tihar Begins)', titleNp: 'काग तिहार', description: 'First day of Yamapanchak (Tihar) honoring crows as messengers.', category: 'festival', isPublicHoliday: false },
  { id: '2083-kukur-tihar', bsYear: 2083, bsMonth: 7, bsDay: 21, titleEn: 'Kukur Tihar', titleNp: 'कुकुर तिहार', description: 'Beloved Nepali festival honoring dogs with marigold garlands, tika, and treats.', category: 'festival', isPublicHoliday: false },
  { id: '2083-laxmi-puja', bsYear: 2083, bsMonth: 7, bsDay: 22, titleEn: 'Laxmi Puja (Deepawali)', titleNp: 'लक्ष्मी पूजा (दीपावली)', description: 'Public holiday illuminating homes with oil lamps, rangoli, and Deusi-Bhailo.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2083-mhapuja', bsYear: 2083, bsMonth: 7, bsDay: 24, titleEn: 'Govardhan Puja · Mha Puja · Nepal Sambat 1147', titleNp: 'गोवर्धन पूजा / म्हः पूजा / नेपाल संवत् ११४७', description: 'Public holiday celebrating self-worship (Mha Puja) and Nepal Sambat New Year.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2083-bhaitika', bsYear: 2083, bsMonth: 7, bsDay: 25, titleEn: 'Bhai Tika (Tihar)', titleNp: 'भाइटीका', description: 'Public holiday featuring Saptarangi Tika, makhamali garlands, and sibling celebration.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2083-chhath', bsYear: 2083, bsMonth: 7, bsDay: 29, titleEn: 'Chhath Parva', titleNp: 'छठ पर्व', description: 'Public holiday offering Sandhya and Usha Arghya to the Sun God.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2083-balachaturdashi', bsYear: 2083, bsMonth: 8, bsDay: 22, titleEn: 'Bala Chaturdashi', titleNp: 'बाला चतुर्दशी', description: 'Sacred night vigil and scattering Satbeej (seven seeds) at Pashupatinath.', category: 'cultural', isPublicHoliday: false },
  { id: '2083-vivaha', bsYear: 2083, bsMonth: 8, bsDay: 28, titleEn: 'Vivaha Panchami (Janakpur)', titleNp: 'विवाह पञ्चमी', description: 'Grand celebration in Janakpurdham commemorating the wedding of Ram and Sita.', category: 'festival', isPublicHoliday: false },
  { id: '2083-udhauli', bsYear: 2083, bsMonth: 9, bsDay: 8, titleEn: 'Udhauli Parva · Yomari Punhi · Dhanya Purnima', titleNp: 'उधौली पर्व / योमरी पुन्ही / धान्य पूर्णिमा', description: 'Public holiday celebrating Sakela dance, Yomari feast, and winter harvest gratitude.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2083-christmas', bsYear: 2083, bsMonth: 9, bsDay: 10, titleEn: 'Christmas Day', titleNp: 'क्रिसमस डे', description: 'Public holiday celebrating Christmas across Nepal.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2083-swasthani', bsYear: 2083, bsMonth: 10, bsDay: 8, titleEn: 'Shree Swasthani Brata Begins', titleNp: 'श्री स्वस्थानी व्रत आरम्भ', description: 'Month-long sacred storytelling and devotion beginning on Poush Shukla Purnima.', category: 'cultural', isPublicHoliday: false },
  { id: '2083-sonam', bsYear: 2083, bsMonth: 10, bsDay: 24, titleEn: 'Sonam Lhosar', titleNp: 'सोनाम ल्होसार', description: 'Public holiday celebrating the Tamang New Year with Damphu music and Selo dances.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2083-saraswati', bsYear: 2083, bsMonth: 10, bsDay: 28, titleEn: 'Basanta Panchami (Saraswati Puja)', titleNp: 'बसन्त पञ्चमी (सरस्वती पूजा)', description: 'Auspicious day of Goddess Saraswati — celebrating learning, music, arts, and spring arrival.', category: 'festival', isPublicHoliday: false },
  { id: '2083-gyalpo', bsYear: 2083, bsMonth: 11, bsDay: 24, titleEn: 'Gyalpo Lhosar', titleNp: 'ग्याल्पो ल्होसार', description: 'Public holiday celebrating the Sherpa New Year in Himalayan communities.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2083-shivaratri', bsYear: 2083, bsMonth: 11, bsDay: 22, titleEn: 'Maha Shivaratri', titleNp: 'महाशिवरात्रि', description: 'National public holiday honoring Lord Shiva with bonfires and Pashupatinath celebrations.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2083-holi-hill', bsYear: 2083, bsMonth: 12, bsDay: 8, titleEn: 'Fagu Purnima (Holi – Hilly Districts)', titleNp: 'फागु पूर्णिमा (होली पहाडी जिल्ला)', description: 'Public holiday celebrating the festival of colors in Kathmandu & hills.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2083-holi-terai', bsYear: 2083, bsMonth: 12, bsDay: 9, titleEn: 'Fagu Purnima (Holi – Terai Districts)', titleNp: 'फागु पूर्णिमा (होली तराई जिल्ला)', description: 'Public holiday celebrating Holi across Terai districts.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2083-ghodejatra', bsYear: 2083, bsMonth: 12, bsDay: 23, titleEn: 'Ghode Jatra', titleNp: 'घोडेजात्रा', description: 'Traditional horse parade festival at Tundikhel (Kathmandu Valley holiday).', category: 'festival', isPublicHoliday: true },
  { id: '2083-chaite', bsYear: 2083, bsMonth: 12, bsDay: 30, titleEn: 'Chaite Dashain', titleNp: 'चैते दशैँ', description: 'Spring Dashain celebration across Nepal.', category: 'festival', isPublicHoliday: false },

  // ================= BS 2084 (2027 - 2028) =================
  { id: '2084-ramnawami', bsYear: 2084, bsMonth: 1, bsDay: 2, titleEn: 'Ram Nawami', titleNp: 'राम नवमी', description: 'Public holiday celebrating Lord Rama’s birth.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2084-buddha', bsYear: 2084, bsMonth: 2, bsDay: 6, titleEn: 'Buddha Jayanti & Ubhauli Parva', titleNp: 'बुद्ध जयन्ती / उभौली पर्व', description: 'Public holiday celebrating Lord Gautam Buddha’s birth and Kirat Ubhauli.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2084-janai', bsYear: 2084, bsMonth: 5, bsDay: 1, titleEn: 'Janai Purnima / Raksha Bandhan', titleNp: 'जनै पूर्णिमा / रक्षा बन्धन', description: 'Public holiday for Janai Purnima & Raksha Bandhan.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2084-krishna', bsYear: 2084, bsMonth: 5, bsDay: 8, titleEn: 'Shree Krishna Janmashtami', titleNp: 'श्रीकृष्ण जन्माष्टमी', description: 'Public holiday celebrating Lord Krishna.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2084-teej', bsYear: 2084, bsMonth: 5, bsDay: 18, titleEn: 'Haritalika Teej', titleNp: 'हरितालिका तीज', description: 'Major festival celebrated by Nepali women.', category: 'festival', isPublicHoliday: true },
  { id: '2084-dashami', bsYear: 2084, bsMonth: 6, bsDay: 23, titleEn: 'Vijaya Dashami (Dashain Tika)', titleNp: 'विजया दशमी (टीका)', description: 'Main day of Bada Dashain 2084.', category: 'public_holiday', isPublicHoliday: true },
  { id: '2084-bhaitika', bsYear: 2084, bsMonth: 7, bsDay: 14, titleEn: 'Bhai Tika (Tihar)', titleNp: 'भाइटीका', description: 'Main day of Tihar celebrating brothers and sisters.', category: 'public_holiday', isPublicHoliday: true },
];

export function getEventsForBsDate(bsYear: number, bsMonth: number, bsDay: number): NepaliHolidayEvent[] {
  const recurring = RECURRING_BS_EVENTS.filter(
    (e) => e.bsMonth === bsMonth && e.bsDay === bsDay
  );
  const specific = YEAR_SPECIFIC_EVENTS.filter(
    (e) => e.bsYear === bsYear && e.bsMonth === bsMonth && e.bsDay === bsDay
  );
  return [...specific, ...recurring];
}

export function getEventsForBsMonth(bsYear: number, bsMonth: number): NepaliHolidayEvent[] {
  const recurring = RECURRING_BS_EVENTS.filter((e) => e.bsMonth === bsMonth);
  const specific = YEAR_SPECIFIC_EVENTS.filter(
    (e) => e.bsYear === bsYear && e.bsMonth === bsMonth
  );
  return [...specific, ...recurring].sort((a, b) => a.bsDay - b.bsDay);
}

export function getAllEventsForBsYear(bsYear: number): NepaliHolidayEvent[] {
  const recurring = RECURRING_BS_EVENTS.map((e) => ({ ...e, bsYear }));
  const specific = YEAR_SPECIFIC_EVENTS.filter((e) => e.bsYear === bsYear);
  return [...specific, ...recurring].sort((a, b) =>
    a.bsMonth !== b.bsMonth ? a.bsMonth - b.bsMonth : a.bsDay - b.bsDay
  );
}

export interface CalendarCell {
  bsYear: number;
  bsMonth: number;
  bsDay: number;
  adDate: Date;
  adIso: string;
  weekday: number;
  isSaturday: boolean;
  isToday: boolean;
  events: NepaliHolidayEvent[];
  hasPublicHoliday: boolean;
  tithiNp: string;
  tithiEn: string;
}

export function buildBsMonthGrid(bsYear: number, bsMonth: number, todayAd: Date): {
  leadingEmpty: number;
  cells: CalendarCell[];
} {
  const daysCount = getDaysInBsMonth(bsYear, bsMonth);
  const firstAd = bsToAd(bsYear, bsMonth, 1);
  const leadingEmpty = firstAd.getDay(); // 0=Sun .. 6=Sat
  const todayIso = formatAdIso(todayAd);

  const cells: CalendarCell[] = [];
  for (let day = 1; day <= daysCount; day++) {
    const adDate = bsToAd(bsYear, bsMonth, day);
    const adIso = formatAdIso(adDate);
    const weekday = adDate.getDay();
    const events = getEventsForBsDate(bsYear, bsMonth, day);
    const panchanga = getLunarPanchanga(adDate);

    cells.push({
      bsYear,
      bsMonth,
      bsDay: day,
      adDate,
      adIso,
      weekday,
      isSaturday: weekday === 6,
      isToday: adIso === todayIso,
      events,
      hasPublicHoliday: weekday === 6 || events.some((e) => e.isPublicHoliday),
      tithiNp: panchanga.tithiNp,
      tithiEn: panchanga.tithiEn,
    });
  }

  return { leadingEmpty, cells };
}
