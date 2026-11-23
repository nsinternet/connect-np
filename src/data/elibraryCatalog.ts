import { LibraryBook, LibraryBookCategory, LibraryCoverStyle } from '../types';
import coverNepaliLit from '../assets/images/book_cover_nepali_lit_1795157224177.jpg';
import coverSciencePrep from '../assets/images/book_cover_science_prep_1795157225175.jpg';
import coverHeritageNepal from '../assets/images/book_cover_heritage_nepal_1795157224879.jpg';

export const LIBRARY_CATEGORIES: Array<{
  id: LibraryBookCategory;
  label: string;
  nepaliLabel: string;
}> = [
  { id: 'literature', label: 'Literature', nepaliLabel: 'साहित्य' },
  { id: 'exam_prep', label: 'SEE & +2 Prep', nepaliLabel: 'परीक्षा तयारी' },
  { id: 'lok_sewa', label: 'Lok Sewa (PSC)', nepaliLabel: 'लोक सेवा' },
  { id: 'history', label: 'History & Culture', nepaliLabel: 'इतिहास र संस्कृति' },
  { id: 'technology', label: 'Tech & Coding', nepaliLabel: 'प्रविधि' },
  { id: 'science', label: 'Science & Nature', nepaliLabel: 'विज्ञान' },
  { id: 'business', label: 'Finance & Startup', nepaliLabel: 'अर्थशास्त्र' },
  { id: 'language', label: 'Nepali & English', nepaliLabel: 'भाषा सीप' },
];

export const COVER_STYLE_PALETTES: Record<
  LibraryCoverStyle,
  {
    bg: string;
    accent: string;
    border: string;
    label: string;
  }
> = {
  indigo: {
    bg: 'from-[#0c2056] via-[#173276] to-[#0b1637]',
    accent: 'text-amber-300',
    border: 'border-blue-400/20',
    label: 'Himalayan Indigo',
  },
  crimson: {
    bg: 'from-[#6f0d24] via-[#9e1432] to-[#3f0715]',
    accent: 'text-amber-200',
    border: 'border-rose-300/20',
    label: 'Rhododendron Crimson',
  },
  emerald: {
    bg: 'from-[#0d3b2e] via-[#135442] to-[#08241d]',
    accent: 'text-emerald-200',
    border: 'border-emerald-300/20',
    label: 'Pine Forest',
  },
  amber: {
    bg: 'from-[#5c320b] via-[#864b13] to-[#341c06]',
    accent: 'text-amber-200',
    border: 'border-amber-300/25',
    label: 'Temple Terracotta',
  },
  slate: {
    bg: 'from-[#182132] via-[#263248] to-[#0f1623]',
    accent: 'text-sky-200',
    border: 'border-slate-400/20',
    label: 'Archival Slate',
  },
  royal: {
    bg: 'from-[#2d1a59] via-[#452782] to-[#1a0f35]',
    accent: 'text-purple-200',
    border: 'border-purple-300/20',
    label: 'Royal Velvet',
  },
};

export const CURATED_LIBRARY_BOOKS: LibraryBook[] = [
  {
    id: 'curated_muna_madan_companion',
    title: 'Muna Madan — Literary Study Companion',
    subtitle: 'Themes, meter (Jhyaure Chhanda), and cultural analysis of Nepal’s beloved epic',
    authorName: 'CONNECT NEPAL Editorial Desk',
    uploaderId: 'curated_editorial',
    uploaderName: 'CONNECT NEPAL Editorial',
    category: 'literature',
    language: 'Bilingual',
    description:
      'A structured literary companion to Mahakavi Laxmi Prasad Devkota’s classic khandakavya Muna Madan (1936). Explores the humanist philosophy, the folk Jhyaure meter, character studies of Muna, Madan, and the Bhote savior, and key examination questions.',
    coverStyle: 'indigo',
    coverImageUrl: coverNepaliLit,
    chapters: [
      {
        title: 'Chapter 1: Historical Context & Mahakavi Devkota',
        content: `Published in 1936 (1992 BS), Muna Madan transformed Nepali literature by breaking away from strict Sanskrit meters and embracing the musical folk rhythm known as Jhyaure Chhanda (झ्याउरे छन्द).

Laxmi Prasad Devkota chose the language of everyday villages, hill trails, and heartfelt conversation. Rather than writing for royal courts alone, he gave voice to ordinary families navigating economic hardship, migration to Lhasa, and unconditional devotion.

Key takeaway for readers and students:
• Literary form: Khandakavya (episodic narrative poem) written in folk rhythm.
• Core conflict: Material pursuit (gold in Lhasa) versus emotional presence and human compassion.
• Enduring legacy: Devkota famously remarked that even if all his other works vanished, Muna Madan alone would carry his soul forward.`,
      },
      {
        title: 'Chapter 2: The Departure to Lhasa & Muna’s Plea',
        content: `Madan prepares to journey across the treacherous Himalayan passes to Lhasa, Tibet, hoping to earn enough gold to rebuild his modest household and honor his aging mother.

Muna begs him to stay, reminding him that wealth cannot replace time spent together. Her famous warning compares material riches to fleeting dust on the hands ("हातका मैला सुनका थैला, के गर्नु धनले? साग र सिस्नु खाएको बेस आनन्दी मनले").

Reading reflection:
Muna’s dialogue is not passive grief; it is a clear philosophical argument. She contrasts inner peace (आनन्दी मन) with restless ambition, setting up the moral compass that governs the entire narrative.`,
      },
      {
        title: 'Chapter 3: Humanity Beyond Borders (The Bhote Episode)',
        content: `On the arduous return journey from Lhasa, Madan falls gravely ill with cholera and is abandoned by his traveling companions on a desolate mountain ridge.

A Tibetan traveler (referred to in the poem as the Bhote) discovers Madan dying by the trail, carries him to shelter, nurses him back to health with yak milk and herbal care, and refuses monetary payment.

It is here that Devkota delivers one of the most celebrated lines in South Asian poetry:
"मानिस ठूलो दिलले हुन्छ, जातले हुँदैन" — Greatness is measured by the size of one’s heart, never by caste, creed, or origin.

In 1930s Nepal, this radical egalitarian humanism challenged rigid social hierarchies and remains a cornerstone of civic literature today.`,
      },
      {
        title: 'Chapter 4: Return Home & Study Questions',
        content: `When Madan finally reaches Kathmandu carrying hard-won gold, he learns that both his mother and Muna have passed away during his absence. The gold that cost him everything suddenly turns meaningless beside empty walls.

Practice Questions for Students:
1. Why did Devkota select Jhyaure Chhanda instead of classical Sanskrit meters for Muna Madan?
2. Compare Madan’s outlook before leaving for Lhasa and after returning home.
3. Explain the symbolic role of the Tibetan stranger in expressing Devkota’s philosophy of universal brotherhood.
4. How does Muna’s opening plea foreshadow the tragic resolution?`,
      },
    ],
    readTimeMinutes: 14,
    readsCount: 1420,
    likesCount: 318,
    likedBy: [],
    isPublished: true,
    isCurated: true,
    createdAt: '2026-01-10T08:00:00.000Z',
  },
  {
    id: 'curated_see_plus2_science_essentials',
    title: 'SEE & +2 Science Essentials Handbook',
    subtitle: 'High-yield Physics formulas, Chemistry equations, and NEB exam checklists',
    authorName: 'Prof. Ramesh Adhikari & Contributors',
    uploaderId: 'curated_editorial',
    uploaderName: 'CONNECT NEPAL Academic',
    category: 'exam_prep',
    language: 'English',
    description:
      'Designed for Nepali Grade 10 (SEE) and Grade 11–12 (NEB) science students. Consolidates mechanics, electricity, optics, organic nomenclature, and practical numerical problem-solving habits into quick revision chapters.',
    coverStyle: 'slate',
    coverImageUrl: coverSciencePrep,
    chapters: [
      {
        title: 'Chapter 1: Mechanics, Gravitation & Pressure',
        content: `1. Newton’s Law of Universal Gravitation:
   F = G · (m₁ · m₂) / d²
   where G = 6.67 × 10⁻¹¹ N·m²/kg².

2. Acceleration due to Gravity (g):
   g = G · M / R²
   At Earth’s surface, g ≈ 9.8 m/s² (slightly higher at poles than equator because Earth is flattened at the poles).
   At height h above surface: g' = g · (R / (R + h))².

3. Liquid Pressure & Archimedes’ Principle:
   P = h · d · g
   Upthrust (U) = Weight of displaced fluid = V · d · g.
   Law of Flotation: A floating body displaces a weight of liquid equal to its own weight.

Exam Tip: Always convert mass into kilograms (kg), distance into meters (m), and density into kg/m³ before substituting values.`,
      },
      {
        title: 'Chapter 2: Electricity, Magnetism & Transformers',
        content: `1. Ohm’s Law & Electrical Power:
   V = I · R
   Power: P = V · I = I² · R = V² / R
   Electrical Energy (in kWh / Units) = (Power in Watts × Hours) / 1000.

2. Domestic Wiring in Nepal:
   • Standard supply: 220V AC at 50 Hz.
   • Appliances are connected in parallel so each receives full voltage and operates independently.
   • Fuse / MCB is always wired in series on the live wire.

3. Ideal Transformer Relation:
   Vₛ / Vₚ = Nₛ / Nₚ = Iₚ / Iₛ
   Step-up transformer: Nₛ > Nₚ (increases voltage, decreases current for long-distance hydropower transmission).
   Step-down transformer: Nₛ < Nₚ (reduces voltage safely for homes and chargers).`,
      },
      {
        title: 'Chapter 3: Optics & Modern Physics Quick Review',
        content: `1. Mirror & Lens Formula:
   1 / f = 1 / u + 1 / v  (use standard New Cartesian sign convention carefully!)
   Power of a lens: P = 1 / f (where f is in meters; unit is Dioptre, D).
   Convex lens has positive power (+D); concave lens has negative power (-D).

2. Human Eye Defects:
   • Myopia (short-sightedness): Distant objects look blurry; image forms in front of retina → corrected by concave lens.
   • Hypermetropia (long-sightedness): Near objects look blurry; image forms behind retina → corrected by convex lens.

3. Snell’s Law of Refraction:
   μ = sin(i) / sin(r) = c / v
   Total Internal Reflection occurs when light travels from denser to rarer medium at an angle greater than the critical angle (basis of optical fibers).`,
      },
      {
        title: 'Chapter 4: Chemistry Reactions & Periodic Trends',
        content: `1. Periodic Table Trends:
   • Across a period (left to right): Atomic radius decreases, electronegativity increases, metallic character decreases.
   • Down a group (top to bottom): Atomic radius increases, metallic character increases, reactivity of alkali metals increases while halogens decrease.

2. Essential Gas Preparation Equations:
   • Carbon dioxide: CaCO₃ + 2HCl → CaCl₂ + H₂O + CO₂↑
   • Ammonia (lab): 2NH₄Cl + Ca(OH)₂ → CaCl₂ + 2H₂O + 2NH₃↑
   • Hydrogen: Zn + H₂SO₄ (dil.) → ZnSO₄ + H₂↑

3. Organic Hydrocarbons:
   • Alkanes (saturated, single bond): CₙH₂ₙ₊₂
   • Alkenes (double bond): CₙH₂ₙ
   • Alkynes (triple bond): CₙH₂ₙ₋₂

Revision Habit: Spend 15 minutes every evening balancing 5 chemical equations without looking at answers.`,
      },
    ],
    readTimeMinutes: 18,
    readsCount: 2150,
    likesCount: 486,
    likedBy: [],
    isPublished: true,
    isCurated: true,
    createdAt: '2026-01-18T10:00:00.000Z',
  },
  {
    id: 'curated_nepal_history_heritage',
    title: 'History & Architectural Heritage of Nepal',
    subtitle: 'From the Licchavi inscriptions to Malla courtyards and modern federal Nepal',
    authorName: 'Dr. Sujan Shrestha',
    uploaderId: 'curated_editorial',
    uploaderName: 'CONNECT NEPAL Heritage',
    category: 'history',
    language: 'English',
    description:
      'A concise historical survey tracing Nepal’s major eras — Kirat, Licchavi, Malla, Shah unification, the 1951 democratic transition, and UNESCO World Heritage monuments across Kathmandu Valley, Lumbini, and beyond.',
    coverStyle: 'amber',
    coverImageUrl: coverHeritageNepal,
    chapters: [
      {
        title: 'Chapter 1: Early Valley Civilizations — Kirat & Licchavi Eras',
        content: `Ancient chronicles (Vamshavalis) describe the Kathmandu Valley as a primordial lake drained by Manjushri through the Chobhar gorge, creating fertile alluvial soil that supported thriving agrarian towns.

The Kirat dynasty established early administrative centers around Patan and Shankhamul, while the Licchavi period (c. 400–750 CE) ushered in Nepal’s classical golden age of epigraphy, trade, and sculpture.

Notable Licchavi milestones:
• King Manadeva erected the Changu Narayan pillar inscription (464 CE), Nepal’s oldest dated stone inscription.
• Amshuvarma strengthened diplomatic links with Tibet and India and built the legendary Kailashkut Bhawan.
• Artisans pioneered multi-tiered pagoda architecture and copper-plate trade coinage.`,
      },
      {
        title: 'Chapter 2: The Malla Period & Newari Craftsmanship',
        content: `From the 13th to 18th centuries, the Malla kingdoms of Kantipur (Kathmandu), Lalitpur (Patan), and Bhaktapur engaged in a spirited artistic rivalry. Every square meter of their royal Durbar Squares became an open-air gallery.

Hallmarks of Malla urban design:
• Bahals and Chowks: Courtyard architecture fostering community craft guilds and safe neighborhood gathering spaces.
• Hiti (Dhunge Dhara): Gravity-fed stone water spouts engineered with underground brick conduits and natural gravel filtration.
• Woodcarving & Metalwork: Intricately carved Ankhi Jhyal (lattice windows), the Peacock Window of Bhaktapur, and five-tiered Nyatapola Temple (1702 CE).`,
      },
      {
        title: 'Chapter 3: Unification & Modern Political Milestones',
        content: `In the mid-18th century, King Prithvi Narayan Shah of Gorkha unified dozens of Baise and Chaubise principalities into a single Himalayan state, famously describing Nepal as "a yam between two boulders" and "a common garden of four castes and thirty-six sub-castes" (चार जात छत्तीस वर्णको साझा फूलबारी).

Key turning points in modern history:
• 1816 CE: Treaty of Sugauli defined Nepal’s modern international borders while preserving national sovereignty.
• 1951 CE (2007 BS): End of the 104-year Rana oligarchy and dawn of democratic reforms.
• 1990 CE (2046 BS): Restoration of multiparty democracy (Jana Andolan I).
• 2008 CE (2065 BS) & 2015 CE (2072 BS): Establishment of the Federal Democratic Republic of Nepal and promulgation of the Constitution of Nepal 2072 with seven provinces and 753 local levels.`,
      },
      {
        title: 'Chapter 4: UNESCO World Heritage Sites of Nepal',
        content: `Nepal is home to four UNESCO World Heritage entries spanning ten iconic sites:

1. Kathmandu Valley (7 Monument Zones):
   Kathmandu Durbar Square, Patan Durbar Square, Bhaktapur Durbar Square, Swayambhunath Stupa, Boudhanath Stupa, Pashupatinath Temple, and Changu Narayan Temple.

2. Lumbini — Birthplace of Siddhartha Gautama (Lord Buddha):
   Located in Rupandehi district, anchored by the Ashoka Pillar (249 BCE) and Maya Devi Temple.

3. Chitwan National Park:
   Sub-tropical Terai sanctuary protecting the Greater One-Horned Rhinoceros, Bengal Tiger, and Gharial crocodile.

4. Sagarmatha National Park:
   High-altitude Sherpa homeland encompassing Mount Everest (8,848.86 m), Lhotse, and Cho Oyu.`,
      },
    ],
    readTimeMinutes: 16,
    readsCount: 1690,
    likesCount: 392,
    likedBy: [],
    isPublished: true,
    isCurated: true,
    createdAt: '2026-01-24T09:30:00.000Z',
  },
  {
    id: 'curated_lok_sewa_gk_digest',
    title: 'Lok Sewa Aayog (PSC) General Knowledge Digest',
    subtitle: 'Constitution of Nepal 2072, Geography, Provincial Facts & IQ Revision',
    authorName: 'Lok Sewa Study Circle Nepal',
    uploaderId: 'curated_editorial',
    uploaderName: 'CONNECT NEPAL PSC Prep',
    category: 'lok_sewa',
    language: 'Bilingual',
    description:
      'Focused preparation guide for Kharidar, Nayab Subba, and Section Officer aspirants. Covers Nepal’s federal structure, fundamental rights, major rivers, national parks, and high-frequency objective facts.',
    coverStyle: 'crimson',
    chapters: [
      {
        title: 'Chapter 1: Constitution of Nepal 2072 — Core Structure',
        content: `Promulgated on Ashoj 3, 2072 BS (September 20, 2015) by the Constituent Assembly, the Constitution of Nepal contains:
• 35 Parts (भाग)
• 308 Articles (धारा)
• 9 Schedules (अनुसूची)

Fundamental Rights (Part 3, Articles 16–46):
Includes 31 distinct fundamental rights — among them Right to Live with Dignity (Art. 16), Right to Freedom (Art. 17), Right to Equality (Art. 18), Right to Information (Art. 27), Right to Clean Environment (Art. 30), Right to Education (Art. 31), and Right to Food & Housing (Art. 36–37).

Three Tiers of Government:
1. Federal Government (संघ)
2. 7 Provincial Governments (प्रदेश): Koshi, Madhesh, Bagmati, Gandaki, Lumbini, Karnali, Sudurpashchim
3. 753 Local Levels (स्थानीय तह): 6 Metropolitan Cities, 11 Sub-Metropolitan Cities, 276 Municipalities, and 460 Rural Municipalities.`,
      },
      {
        title: 'Chapter 2: Geography & River Systems of Nepal',
        content: `Total area: 147,516 sq. km (approx. 885 km East–West length, average 193 km North–South width).

Three Ecological Belts:
• Himalayan Region (हिमाली क्षेत्र): ~15% of land area; home to 8 of the world’s 14 peaks above 8,000 meters (Sagarmatha 8,848.86 m, Kanchenjunga, Lhotse, Makalu, Cho Oyu, Dhaulagiri, Manaslu, Annapurna).
• Hilly Region (पहाडी क्षेत्र): ~68% of land area; Mahabharat and Chure ranges, major valleys like Kathmandu and Pokhara.
• Terai Region (तराई क्षेत्र): ~17% of land area; fertile alluvial plains known as the granary of Nepal.

Three Major River Basins:
1. Sapta Koshi (Eastern Nepal) — Largest river system; tributaries: Indrawati, Sunkoshi, Tama Koshi, Likhu, Dudh Koshi, Arun, Tamor.
2. Sapta Gandaki / Narayani (Central Nepal) — Deepest river basin; tributaries: Kali Gandaki, Budhi Gandaki, Marsyangdi, Trishuli, Seti, Madi, Daraundi.
3. Karnali (Western Nepal) — Longest river of Nepal (507 km inside Nepal); tributaries: Humla Karnali, Mugu Karnali, Tila, Seti, Bheri.`,
      },
      {
        title: 'Chapter 3: Public Administration & Governance Basics',
        content: `Public Service Commission (लोक सेवा आयोग — Art. 242):
Constitutional body responsible for conducting fair, merit-based examinations for federal civil service, Nepal Army, Nepal Police, Armed Police Force, and public enterprises.

Good Governance Pillars (सुशासन):
• Rule of Law (कानूनको शासन)
• Transparency & Right to Information (पारदर्शिता)
• Accountability & Responsiveness (जवाफदेहिता)
• Inclusiveness & Equity (समावेशीता)
• Efficiency & Citizen Charter (नागरिक बडापत्र)

Exam Strategy for First Paper (GK + IQ):
Aim to solve verbal & numerical reasoning questions cleanly in under 45 seconds each, eliminate two wrong choices on multi-statement GK questions, and keep a separate flashcard list for dates in BS and AD.`,
      },
    ],
    readTimeMinutes: 15,
    readsCount: 2840,
    likesCount: 612,
    likedBy: [],
    isPublished: true,
    isCurated: true,
    createdAt: '2026-02-02T07:45:00.000Z',
  },
  {
    id: 'curated_modern_typescript_web',
    title: 'Modern TypeScript & React Engineering Handbook',
    subtitle: 'Practical patterns for building fast, reliable web applications from Nepal to the world',
    authorName: 'Nepal Dev Collective',
    uploaderId: 'curated_editorial',
    uploaderName: 'CONNECT NEPAL Tech',
    category: 'technology',
    language: 'English',
    description:
      'A crisp engineering reference for CSIT, BCA, and self-taught Nepali developers. Covers strict TypeScript modeling, React hooks architecture, API security, and performance optimization.',
    coverStyle: 'royal',
    chapters: [
      {
        title: 'Chapter 1: Thinking in Strict Types',
        content: `TypeScript shines when types model your domain states accurately so impossible bugs cannot compile.

Prefer discriminated unions over loose boolean flags:
  type RequestState<T> =
    | { status: 'idle' }
    | { status: 'loading' }
    | { status: 'success'; data: T }
    | { status: 'error'; message: string };

With this pattern, TypeScript automatically narrows 'data' when status === 'success' and 'message' when status === 'error', eliminating null-pointer surprises at runtime.

Golden Rules:
• Avoid 'any' at API boundaries; validate incoming JSON with runtime guards.
• Keep interfaces small and composable rather than giant 50-field god objects.
• Use readonly arrays and literal unions ('draft' | 'published') for predictable state transitions.`,
      },
      {
        title: 'Chapter 2: Clean React State & Component Composition',
        content: `Before reaching for global state libraries, ask three questions:
1. Can this value be derived during render via useMemo or plain computation? (If yes, do NOT duplicate it in useState!)
2. Does this state belong strictly inside one component, or must siblings share it?
3. Is this server/database state that should stay synchronized via real-time subscriptions?

Effect Hygiene:
• Every useEffect that subscribes to Firestore, timers, or DOM events MUST return a cleanup function.
• Keep event logic inside event handlers (onClick, onSubmit) rather than daisy-chaining multiple useEffects.
• Use stable keys (database IDs, never array indices) when rendering dynamic lists.`,
      },
      {
        title: 'Chapter 3: Production Security & Deployment Checklist',
        content: `Shipping software globally from Kathmandu, Pokhara, or Biratnagar requires strong engineering hygiene:

1. Never expose private API secrets in client bundles — route sensitive API calls through a server endpoint.
2. Validate both on the client (for instant UX feedback) and in database security rules / backend handlers (for true protection).
3. Optimize for mobile networks: lazy-load heavy views, compress images, cache static assets responsibly, and provide graceful offline/loading states.
4. Measure Accessibility: ensure 4.5:1 text contrast, semantic <button> elements, and clear keyboard focus rings.`,
      },
    ],
    readTimeMinutes: 12,
    readsCount: 1180,
    likesCount: 274,
    likedBy: [],
    isPublished: true,
    isCurated: true,
    createdAt: '2026-02-09T11:20:00.000Z',
  },
  {
    id: 'curated_himalayan_biodiversity_geography',
    title: 'Himalayan Biodiversity & Eco-Regions of Nepal',
    subtitle: 'Exploring vertical climate zones from 60m Terai wetlands to 8,848m alpine glaciers',
    authorName: 'Prakriti Conservation Notes',
    uploaderId: 'curated_editorial',
    uploaderName: 'CONNECT NEPAL Nature',
    category: 'science',
    language: 'English',
    description:
      'Discover how Nepal packs nearly every terrestrial climate zone on Earth within 200 kilometers of latitude — from tropical Sal forests and Ramsar wetlands to rhododendron cloud forests and snow leopard habitats.',
    coverStyle: 'emerald',
    chapters: [
      {
        title: 'Chapter 1: Five Vertical Climate Zones',
        content: `Few countries on Earth rival Nepal’s altitudinal diversity. Traveling north from Kechana Kalan in Jhapa (~60 m elevation) to Sagarmatha (8,848.86 m), you cross five distinct ecological tiers:

1. Tropical & Sub-Tropical (< 1,200 m): Sal (Shorea robusta), Sissoo, Khair, and tall elephant-grass riverine plains.
2. Temperate Zone (1,200 – 2,400 m): Schima-Castanopsis (Chilaune-Katus), oak, and terraced mid-hill agriculture.
3. Sub-Alpine Zone (2,400 – 4,000 m): Fir, birch, blue pine, and dense Lali Gurans (Rhododendron arboreum) forests blooming every Chaitra–Baisakh.
4. Alpine Meadows (4,000 – 5,000 m): High-altitude kharkas (pastures), medicinal herbs such as Yarsagumba, and yak grazing valleys.
5. Nival / Tundra (> 5,000 m): Permanent snowfields, glaciers, and rugged moraines.`,
      },
      {
        title: 'Chapter 2: Flagship Wildlife & Protected Areas',
        content: `Over 23% of Nepal’s total landmass is protected across 12 National Parks, 1 Wildlife Reserve, 1 Hunting Reserve, and 6 Conservation Areas.

Notable conservation triumphs:
• Bengal Tiger (Panthera tigris): Nepal nearly tripled its wild tiger population over the last decade through community buffer-zone forestry.
• Greater One-Horned Rhinoceros: Thriving in Chitwan, Bardia, and Shuklaphanta National Parks.
• Red Panda (Habre): Inhabits bamboo-rich temperate forests in Langtang, Ilam, Taplejung, and Rara.
• Snow Leopard: Apex predator of high Himalayan valleys in Shey Phoksundo, Annapurna, and Kanchenjunga.
• Danphe (Himalayan Monal): Nepal’s iridescent nine-colored national bird.`,
      },
      {
        title: 'Chapter 3: Climate Resilience & Water Towers of Asia',
        content: `Nepal’s glaciers and snowpacks feed perennial river systems vital to hundreds of millions of people across South Asia.

Community Forestry — A Global Model:
Over 22,000 Community Forest User Groups (सामुदायिक वन उपभोक्ता समूह) manage local hillsides across Nepal, dramatically restoring forest cover since the 1980s while supporting rural livelihoods and watershed stability.

Every citizen’s role:
Responsible trekking (carry-in/carry-out waste), protecting wetlands such as Koshi Tappu and Phewa Lake, and adopting clean hydro-electric energy help keep the Himalayas thriving for generations.`,
      },
    ],
    readTimeMinutes: 11,
    readsCount: 920,
    likesCount: 205,
    likedBy: [],
    isPublished: true,
    isCurated: true,
    createdAt: '2026-02-14T06:00:00.000Z',
  },
  {
    id: 'curated_nepal_personal_finance_startups',
    title: 'Personal Finance & Digital Entrepreneurship in Nepal',
    subtitle: 'Budgeting in NPR, NEPSE fundamentals, digital wallets, and launching local ventures',
    authorName: 'Artha Insight Collective',
    uploaderId: 'curated_editorial',
    uploaderName: 'CONNECT NEPAL Finance',
    category: 'business',
    language: 'English',
    description:
      'Practical financial literacy tailored for Nepali students, salaried professionals, and young founders. Learn the 50/30/20 NPR budgeting framework, emergency funds, SIP/IPO basics, and lean startup validation.',
    coverStyle: 'indigo',
    chapters: [
      {
        title: 'Chapter 1: Mastering Monthly Cashflow in NPR',
        content: `Financial freedom starts long before a high salary — it begins with visibility over every rupee earned and spent.

The 50 / 30 / 20 Framework (adapted for Nepal):
• 50% Essentials: Rent/housing, dal-bhat groceries, utilities, internet, commute, family essentials.
• 30% Growth & Lifestyle: Skill courses, books, modest dining, festival savings (Dashain/Tihar buffer).
• 20% Savings & Investments: Emergency fund first, followed by disciplined long-term investing.

Step 1 — Build a 6-Month Emergency Fund:
Keep 3 to 6 months of basic living expenses in a liquid, high-interest commercial bank savings account or short-term fixed deposit before taking equity risk.`,
      },
      {
        title: 'Chapter 2: Understanding IPOs, SIPs & NEPSE Discipline',
        content: `Nepal’s capital market (NEPSE) has welcomed millions of retail investors through Meroshare and C-ASBA.

Smart retail investor principles:
• Never invest money you need within the next 12 months into volatile shares.
• Systematic Investment Plans (SIPs) in open-ended mutual funds allow monthly investing starting from रू 1,000, smoothing out market highs and lows via rupee-cost averaging.
• Read quarterly financial reports: check EPS (Earnings Per Share), P/E ratio, distributable profit, and NPL (Non-Performing Loan ratio) for banks rather than following rumors.`,
      },
      {
        title: 'Chapter 3: Building Sustainable Ventures in Nepal',
        content: `From specialty Ilam tea exports and Pokhara eco-hospitality to SaaS agencies and local agritech, Nepal’s digital economy is growing rapidly thanks to nationwide QR payments (Fonepay, eSewa, Khalti) and 4G/fiber connectivity.

Four steps before spending capital:
1. Validate a painful local problem by interviewing 20 real customers.
2. Launch a minimum viable product (MVP) in 2 weeks and collect real NPR revenue early.
3. Register properly (OCR / local ward / PAN) and keep business finances strictly separate from personal accounts.
4. Obsess over customer trust, reliable delivery, and word-of-mouth referrals.`,
      },
    ],
    readTimeMinutes: 13,
    readsCount: 1540,
    likesCount: 349,
    likedBy: [],
    isPublished: true,
    isCurated: true,
    createdAt: '2026-02-20T12:15:00.000Z',
  },
  {
    id: 'curated_nepali_byakaran_writing',
    title: 'Nepali Grammar (व्याकरण) & Clear Writing Guide',
    subtitle: 'Essential Devanagari spelling rules (ह्रस्व-दीर्घ), sentence clarity, and formal applications',
    authorName: 'Bhasha Sathi Editorial',
    uploaderId: 'curated_editorial',
    uploaderName: 'CONNECT NEPAL Language',
    category: 'language',
    language: 'Bilingual',
    description:
      'A handy everyday guide to writing crisp, error-free Nepali and English. Reviews key hraswa-dirgha spelling conventions, formal letter (निवेदन) structure, and clear essay paragraphs.',
    coverStyle: 'crimson',
    chapters: [
      {
        title: 'Chapter 1: Core Hraswa-Dirgha (ह्रस्व र दीर्घ) Guidelines',
        content: `Accurate spelling elevates essays, applications, and official communication in Nepali.

Practical rules to remember:
• सुरु र बिचमा सामान्यतया ह्रस्व इकार/उकार प्रयोग गरिन्छ (जस्तै: दिन, किसान, फुलबारी, मुस्कान)।
• स्त्रीलिङ्ग जनाउने शब्दको अन्त्यमा दीर्घ ईकार हुन्छ (जस्तै: दिदी, बहिनी, छोरी, नानी, केटी)।
• पेसा वा विशेषण जनाउने अन्त्यका ईकार सामान्यतया दीर्घ हुन्छन् (जस्तै: नेपाली, विद्यार्थी, व्यापारी, धनी)।
• क्रियापदको अन्त्यमा बहुवचन वा आदरार्थी प्रयोग गर्दा शुद्ध रूप ध्यान दिनुपर्छ (जस्तै: जानुहुन्छ, पढ्नुभयो, गर्नुहोस्)।`,
      },
      {
        title: 'Chapter 2: Writing Formal Applications (निवेदन) & Letters',
        content: `A well-structured Nepali official application (निवेदन) follows a clear visual hierarchy:

1. Date (मिति) at the top-right corner in BS (e.g., २०८३/०२/१५).
2. Recipient Address (श्रीमान् प्रमुख ज्यू / प्रधानाध्यापक ज्यू, संस्थाको नाम र ठेगाना) on the top-left.
3. Concise Subject Line (विषय: छात्रवृत्ति / बिदा / सिफारिस सम्बन्धमा).
4. Salutation (महोदय,) followed by 2 short paragraphs stating the purpose clearly and politely.
5. Closing (निवेदक, नाम, ठेगाना, सम्पर्क नम्बर, र हस्ताक्षर) at the bottom-right.`,
      },
      {
        title: 'Chapter 3: Crafting High-Scoring Bilingual Essays',
        content: `Whether writing in Nepali (निबन्ध) or English, great essays share one timeless architecture:

• Introduction (परिचय): Open with a concrete image, question, or concise thesis statement — avoid generic clichés.
• Body Paragraphs (मुख्य भाग): Dedicate one clear idea per paragraph supported by a Nepali example, fact, or quote.
• Conclusion (निष्कर्ष): Summarize the core insight and end with a forward-looking call to action.

Habit: Read your draft aloud once before submitting; awkward phrasing becomes immediately obvious to the ear.`,
      },
    ],
    readTimeMinutes: 10,
    readsCount: 1090,
    likesCount: 241,
    likedBy: [],
    isPublished: true,
    isCurated: true,
    createdAt: '2026-02-26T14:00:00.000Z',
  },
];
