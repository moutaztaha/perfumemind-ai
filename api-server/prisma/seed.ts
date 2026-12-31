import { PrismaClient, CategoryType, SourceType, Language } from '@prisma/client';

const prisma = new PrismaClient();

// ─── Brand Seed Data ─────────────────────────────────────────────────────────

interface BrandSeed {
  name: string;
  slug: string;
  country: string;
  description: string;
  isArabic: boolean;
}

const brands: BrandSeed[] = [
  // Western / International Brands
  { name: 'Dior', slug: 'dior', country: 'France', description: 'French luxury fashion house known for iconic fragrances like Sauvage and Miss Dior.', isArabic: false },
  { name: 'Chanel', slug: 'chanel', country: 'France', description: 'Legendary French fashion house, creator of Chanel No. 5 and Bleu de Chanel.', isArabic: false },
  { name: 'Versace', slug: 'versace', country: 'Italy', description: 'Italian luxury fashion company known for bold, vibrant fragrances.', isArabic: false },
  { name: 'Tom Ford', slug: 'tom-ford', country: 'USA', description: 'American luxury brand known for sophisticated, daring private blend fragrances.', isArabic: false },
  { name: 'Creed', slug: 'creed', country: 'France', description: 'House of Creed, a multi-generational fragrance dynasty known for Aventus and Green Irish Tweed.', isArabic: false },
  { name: 'Parfums de Marly', slug: 'parfums-de-marly', country: 'France', description: 'French niche house inspired by the perfumery of King Louis XV court at Versailles.', isArabic: false },
  { name: 'Yves Saint Laurent', slug: 'yves-saint-laurent', country: 'France', description: 'French luxury fashion house with iconic fragrances like La Nuit de l\'Homme.', isArabic: false },
  { name: 'Giorgio Armani', slug: 'giorgio-armani', country: 'Italy', description: 'Italian fashion house known for Acqua di Gio and Armani Code.', isArabic: false },
  { name: 'Dolce & Gabbana', slug: 'dolce-gabbana', country: 'Italy', description: 'Italian luxury fashion house known for The One and Light Blue.', isArabic: false },
  { name: 'Jean Paul Gaultier', slug: 'jean-paul-gaultier', country: 'France', description: 'French haute couture fashion house known for Le Male and Scandal.', isArabic: false },
  { name: 'Maison Francis Kurkdjian', slug: 'maison-francis-kurkdjian', country: 'France', description: 'French niche perfume house founded by master perfumer Francis Kurkdjian.', isArabic: false },
  { name: 'Initio Parfums Prives', slug: 'initio-parfums-prives', country: 'France', description: 'French niche house focused on the power of scent to influence mood and attraction.', isArabic: false },
  { name: 'Xerjoff', slug: 'xerjoff', country: 'Italy', description: 'Italian ultra-luxury niche house known for artistic, high-quality compositions.', isArabic: false },
  { name: 'Amouage', slug: 'amouage', country: 'Oman', description: 'Omani luxury perfume house blending Middle Eastern and Western perfumery traditions.', isArabic: false },
  // Arabic Brands
  { name: 'Lattafa', slug: 'lattafa', country: 'UAE', description: 'Leading UAE-based perfume house offering high-quality fragrances inspired by luxury scents at accessible prices.', isArabic: true },
  { name: 'Afnan', slug: 'afnan', country: 'UAE', description: 'UAE perfume house known for premium Arabian fragrances blending traditional and modern styles.', isArabic: true },
  { name: 'Armaf', slug: 'armaf', country: 'UAE', description: 'UAE-based fragrance house known for affordable luxury-inspired scents like Club de Nuit Intense.', isArabic: true },
  { name: 'Maison Alhambra', slug: 'maison-alhambra', country: 'UAE', description: 'UAE perfume house creating high-quality inspired fragrances with Arabian craftsmanship.', isArabic: true },
  { name: 'Fragrance World', slug: 'fragrance-world', country: 'UAE', description: 'UAE-based house producing inspired fragrances with excellent longevity and projection.', isArabic: true },
  { name: 'Paris Corner', slug: 'paris-corner', country: 'UAE', description: 'UAE perfume house blending French perfumery art with Arabian oud traditions.', isArabic: true },
  { name: 'Swiss Arabian', slug: 'swiss-arabian', country: 'UAE', description: 'One of the oldest perfume houses in the Middle East, blending Swiss precision with Arabian heritage.', isArabic: true },
  { name: 'Rasasi', slug: 'rasasi', country: 'UAE', description: 'Established UAE perfume house known for traditional Arabian and modern Western-style fragrances.', isArabic: true },
  { name: 'Al Haramain', slug: 'al-haramain', country: 'UAE', description: 'UAE-based perfume house with a rich heritage in Arabian perfumery and oud-based compositions.', isArabic: true },
  { name: 'Ajmal', slug: 'ajmal', country: 'UAE', description: 'One of the oldest and most respected perfume houses in the Middle East, known for premium oud.', isArabic: true },
];

// ─── Note Seed Data ──────────────────────────────────────────────────────────

interface NoteSeed {
  name: string;
  nameAr: string | null;
  category: string;
}

const notes: NoteSeed[] = [
  // Citrus
  { name: 'Bergamot', nameAr: 'برغموت', category: 'citrus' },
  { name: 'Lemon', nameAr: 'ليمون', category: 'citrus' },
  { name: 'Orange', nameAr: 'برتقال', category: 'citrus' },
  { name: 'Grapefruit', nameAr: 'جريب فروت', category: 'citrus' },
  { name: 'Mandarin', nameAr: 'يوسفي', category: 'citrus' },
  { name: 'Lime', nameAr: 'ليمون أخضر', category: 'citrus' },
  { name: 'Yuzu', nameAr: 'يوزو', category: 'citrus' },
  // Floral
  { name: 'Rose', nameAr: 'ورد', category: 'floral' },
  { name: 'Jasmine', nameAr: 'ياسمين', category: 'floral' },
  { name: 'Iris', nameAr: 'سوسن', category: 'floral' },
  { name: 'Lavender', nameAr: 'لافندر', category: 'floral' },
  { name: 'Tuberose', nameAr: 'مسك الليل', category: 'floral' },
  { name: 'Lily of the Valley', nameAr: 'زنبق الوادي', category: 'floral' },
  { name: 'Violet', nameAr: 'بنفسج', category: 'floral' },
  { name: 'Peony', nameAr: 'فاوانيا', category: 'floral' },
  { name: 'Magnolia', nameAr: 'ماغنوليا', category: 'floral' },
  // Woody
  { name: 'Sandalwood', nameAr: 'صندل', category: 'woody' },
  { name: 'Cedar', nameAr: 'أرز', category: 'woody' },
  { name: 'Vetiver', nameAr: 'فيتيفر', category: 'woody' },
  { name: 'Oud', nameAr: 'عود', category: 'woody' },
  { name: 'Patchouli', nameAr: 'باتشولي', category: 'woody' },
  { name: 'Birch', nameAr: 'بتولا', category: 'woody' },
  { name: 'Guaiac Wood', nameAr: 'خشب الغاياك', category: 'woody' },
  { name: 'Teak', nameAr: 'خشب الساج', category: 'woody' },
  // Spicy
  { name: 'Black Pepper', nameAr: 'فلفل أسود', category: 'spicy' },
  { name: 'Cardamom', nameAr: 'هيل', category: 'spicy' },
  { name: 'Cinnamon', nameAr: 'قرفة', category: 'spicy' },
  { name: 'Saffron', nameAr: 'زعفران', category: 'spicy' },
  { name: 'Nutmeg', nameAr: 'جوزة الطيب', category: 'spicy' },
  { name: 'Ginger', nameAr: 'زنجبيل', category: 'spicy' },
  { name: 'Pink Pepper', nameAr: 'فلفل وردي', category: 'spicy' },
  { name: 'Clove', nameAr: 'قرنفل', category: 'spicy' },
  // Musky
  { name: 'White Musk', nameAr: 'مسك أبيض', category: 'musky' },
  { name: 'Ambroxan', nameAr: 'أمبروكسان', category: 'musky' },
  { name: 'Cashmeran', nameAr: 'كشميران', category: 'musky' },
  { name: 'Musk', nameAr: 'مسك', category: 'musky' },
  { name: 'Ambergris', nameAr: 'عنبر', category: 'musky' },
  // Aquatic
  { name: 'Sea Salt', nameAr: 'ملح البحر', category: 'aquatic' },
  { name: 'Marine Accord', nameAr: 'أكورد بحري', category: 'aquatic' },
  { name: 'Water Lily', nameAr: 'زنبق الماء', category: 'aquatic' },
  { name: 'Seaweed', nameAr: 'أعشاب بحرية', category: 'aquatic' },
  { name: 'Ozonic Notes', nameAr: 'نوتات أوزونية', category: 'aquatic' },
  // Gourmand
  { name: 'Vanilla', nameAr: 'فانيلا', category: 'gourmand' },
  { name: 'Tonka Bean', nameAr: 'حبة التونكا', category: 'gourmand' },
  { name: 'Caramel', nameAr: 'كراميل', category: 'gourmand' },
  { name: 'Cocoa', nameAr: 'كاكاو', category: 'gourmand' },
  { name: 'Coffee', nameAr: 'قهوة', category: 'gourmand' },
  { name: 'Honey', nameAr: 'عسل', category: 'gourmand' },
  { name: 'Almond', nameAr: 'لوز', category: 'gourmand' },
  { name: 'Praline', nameAr: 'برالين', category: 'gourmand' },
  // Aromatic / Green
  { name: 'Mint', nameAr: 'نعناع', category: 'aromatic' },
  { name: 'Basil', nameAr: 'ريحان', category: 'aromatic' },
  { name: 'Rosemary', nameAr: 'إكليل الجبل', category: 'aromatic' },
  { name: 'Sage', nameAr: 'ميرمية', category: 'aromatic' },
  { name: 'Green Tea', nameAr: 'شاي أخضر', category: 'aromatic' },
  // Fruity
  { name: 'Apple', nameAr: 'تفاح', category: 'fruity' },
  { name: 'Pineapple', nameAr: 'أناناس', category: 'fruity' },
  { name: 'Peach', nameAr: 'خوخ', category: 'fruity' },
  { name: 'Blackcurrant', nameAr: 'كشمش أسود', category: 'fruity' },
  { name: 'Raspberry', nameAr: 'توت', category: 'fruity' },
  // Resinous / Balsamic
  { name: 'Frankincense', nameAr: 'لبان', category: 'resinous' },
  { name: 'Myrrh', nameAr: 'مر', category: 'resinous' },
  { name: 'Benzoin', nameAr: 'بنزوين', category: 'resinous' },
  { name: 'Labdanum', nameAr: 'لبدانوم', category: 'resinous' },
  // Leather / Animalic
  { name: 'Leather', nameAr: 'جلد', category: 'leather' },
  { name: 'Suede', nameAr: 'شمواه', category: 'leather' },
  { name: 'Civet', nameAr: 'زباد', category: 'animalic' },
];

// ─── Accord Seed Data ────────────────────────────────────────────────────────

interface AccordSeed {
  name: string;
  nameAr: string | null;
  color: string;
}

const accords: AccordSeed[] = [
  { name: 'Fresh', nameAr: 'منعش', color: '#7FDBFF' },
  { name: 'Woody', nameAr: 'خشبي', color: '#8B4513' },
  { name: 'Sweet', nameAr: 'حلو', color: '#FF69B4' },
  { name: 'Spicy', nameAr: 'حار', color: '#FF4500' },
  { name: 'Musky', nameAr: 'مسكي', color: '#DEB887' },
  { name: 'Powdery', nameAr: 'بودري', color: '#FFF0F5' },
  { name: 'Citrus', nameAr: 'حمضي', color: '#FFD700' },
  { name: 'Aquatic', nameAr: 'مائي', color: '#00CED1' },
  { name: 'Floral', nameAr: 'زهري', color: '#FF1493' },
  { name: 'Oriental', nameAr: 'شرقي', color: '#8B0000' },
  { name: 'Gourmand', nameAr: 'حلويات', color: '#D2691E' },
  { name: 'Aromatic', nameAr: 'عطري', color: '#228B22' },
  { name: 'Leather', nameAr: 'جلدي', color: '#654321' },
  { name: 'Smoky', nameAr: 'دخاني', color: '#696969' },
  { name: 'Amber', nameAr: 'عنبري', color: '#FFBF00' },
  { name: 'Warm Spicy', nameAr: 'حار دافئ', color: '#CD853F' },
  { name: 'Green', nameAr: 'أخضر', color: '#32CD32' },
  { name: 'Fruity', nameAr: 'فاكهي', color: '#FF6347' },
  { name: 'Balsamic', nameAr: 'بلسمي', color: '#800020' },
  { name: 'Oud', nameAr: 'عودي', color: '#4B0082' },
  { name: 'Rose', nameAr: 'وردي', color: '#FF007F' },
  { name: 'Vanilla', nameAr: 'فانيلي', color: '#F3E5AB' },
  { name: 'Earthy', nameAr: 'ترابي', color: '#5C4033' },
  { name: 'Animalic', nameAr: 'حيواني', color: '#3D2B1F' },
  { name: 'Ozonic', nameAr: 'أوزوني', color: '#87CEEB' },
];

// ─── Category Seed Data ──────────────────────────────────────────────────────

interface CategorySeed {
  name: string;
  nameAr: string | null;
  type: CategoryType;
  slug: string;
}

const categories: CategorySeed[] = [
  // Scent Families (Requirement 7.1)
  { name: 'Woody', nameAr: 'خشبي', type: 'SCENT_FAMILY' as CategoryType, slug: 'woody' },
  { name: 'Oriental', nameAr: 'شرقي', type: 'SCENT_FAMILY' as CategoryType, slug: 'oriental' },
  { name: 'Aquatic', nameAr: 'مائي', type: 'SCENT_FAMILY' as CategoryType, slug: 'aquatic' },
  { name: 'Fresh', nameAr: 'منعش', type: 'SCENT_FAMILY' as CategoryType, slug: 'fresh' },
  { name: 'Gourmand', nameAr: 'حلويات', type: 'SCENT_FAMILY' as CategoryType, slug: 'gourmand' },
  { name: 'Leather', nameAr: 'جلدي', type: 'SCENT_FAMILY' as CategoryType, slug: 'leather' },
  { name: 'Aromatic', nameAr: 'عطري', type: 'SCENT_FAMILY' as CategoryType, slug: 'aromatic' },
  { name: 'Floral', nameAr: 'زهري', type: 'SCENT_FAMILY' as CategoryType, slug: 'floral' },
  // Styles (Requirement 7.2)
  { name: 'Niche', nameAr: 'نيش', type: 'STYLE' as CategoryType, slug: 'niche' },
  { name: 'Designer', nameAr: 'ديزاينر', type: 'STYLE' as CategoryType, slug: 'designer' },
  { name: 'Clone', nameAr: 'كلون', type: 'STYLE' as CategoryType, slug: 'clone' },
  { name: 'Arabic', nameAr: 'عربي', type: 'STYLE' as CategoryType, slug: 'arabic' },
  { name: 'Luxury', nameAr: 'فاخر', type: 'STYLE' as CategoryType, slug: 'luxury' },
  // Moods (Requirement 7.3)
  { name: 'Sexy', nameAr: 'مثير', type: 'MOOD' as CategoryType, slug: 'sexy' },
  { name: 'Office', nameAr: 'مكتبي', type: 'MOOD' as CategoryType, slug: 'office' },
  { name: 'Elegant', nameAr: 'أنيق', type: 'MOOD' as CategoryType, slug: 'elegant' },
  { name: 'Loud', nameAr: 'قوي', type: 'MOOD' as CategoryType, slug: 'loud' },
  { name: 'Mature', nameAr: 'ناضج', type: 'MOOD' as CategoryType, slug: 'mature' },
];

// ─── Review Source Seed Data ─────────────────────────────────────────────────

interface ReviewSourceSeed {
  name: string;
  baseUrl: string;
  type: SourceType;
  language: Language;
}

const reviewSources: ReviewSourceSeed[] = [
  { name: 'Fragrantica', baseUrl: 'https://www.fragrantica.com', type: 'WEBSITE' as SourceType, language: 'EN' as Language },
  { name: 'Parfumo', baseUrl: 'https://www.parfumo.com', type: 'WEBSITE' as SourceType, language: 'EN' as Language },
  { name: 'Basenotes', baseUrl: 'https://www.basenotes.net', type: 'FORUM' as SourceType, language: 'EN' as Language },
  { name: 'Reddit Fragrance', baseUrl: 'https://www.reddit.com/r/fragrance', type: 'REDDIT' as SourceType, language: 'EN' as Language },
  { name: 'Reddit FragDecants', baseUrl: 'https://www.reddit.com/r/FragDecants', type: 'REDDIT' as SourceType, language: 'EN' as Language },
  { name: 'YouTube Fragrance Community', baseUrl: 'https://www.youtube.com', type: 'YOUTUBE' as SourceType, language: 'EN' as Language },
  // Arabic Sources
  { name: 'عطور عربية', baseUrl: 'https://www.arabicperfumes.com', type: 'BLOG' as SourceType, language: 'AR' as Language },
  { name: 'مجتمع العطور العربي', baseUrl: 'https://www.arabfragcommunity.com', type: 'FORUM' as SourceType, language: 'AR' as Language },
  { name: 'عالم العطور', baseUrl: 'https://www.perfumeworld-ar.com', type: 'WEBSITE' as SourceType, language: 'AR' as Language },
  { name: 'YouTube Arabic Fragrance', baseUrl: 'https://www.youtube.com', type: 'YOUTUBE' as SourceType, language: 'AR' as Language },
];

// ─── Main Seed Function ──────────────────────────────────────────────────────

async function main(): Promise<void> {
  console.log('🌱 Starting PerfumeMind AI database seed...\n');

  // Seed Brands
  console.log('📦 Seeding brands...');
  for (const brand of brands) {
    await prisma.brand.upsert({
      where: { name: brand.name },
      update: {
        slug: brand.slug,
        country: brand.country,
        description: brand.description,
        isArabic: brand.isArabic,
      },
      create: {
        name: brand.name,
        slug: brand.slug,
        country: brand.country,
        description: brand.description,
        isArabic: brand.isArabic,
      },
    });
  }
  console.log(`  ✓ ${brands.length} brands seeded`);

  // Seed Notes
  console.log('🎵 Seeding notes...');
  for (const note of notes) {
    await prisma.note.upsert({
      where: { name: note.name },
      update: {
        nameAr: note.nameAr,
        category: note.category,
      },
      create: {
        name: note.name,
        nameAr: note.nameAr,
        category: note.category,
      },
    });
  }
  console.log(`  ✓ ${notes.length} notes seeded`);

  // Seed Accords
  console.log('🎨 Seeding accords...');
  for (const accord of accords) {
    await prisma.accord.upsert({
      where: { name: accord.name },
      update: {
        nameAr: accord.nameAr,
        color: accord.color,
      },
      create: {
        name: accord.name,
        nameAr: accord.nameAr,
        color: accord.color,
      },
    });
  }
  console.log(`  ✓ ${accords.length} accords seeded`);

  // Seed Categories
  console.log('📂 Seeding categories...');
  for (const category of categories) {
    await prisma.category.upsert({
      where: { name: category.name },
      update: {
        nameAr: category.nameAr,
        type: category.type,
        slug: category.slug,
      },
      create: {
        name: category.name,
        nameAr: category.nameAr,
        type: category.type,
        slug: category.slug,
      },
    });
  }
  console.log(`  ✓ ${categories.length} categories seeded`);

  // Seed Review Sources
  console.log('📰 Seeding review sources...');
  for (const source of reviewSources) {
    await prisma.reviewSource.upsert({
      where: { name: source.name },
      update: {
        baseUrl: source.baseUrl,
        type: source.type,
        language: source.language,
      },
      create: {
        name: source.name,
        baseUrl: source.baseUrl,
        type: source.type,
        language: source.language,
      },
    });
  }
  console.log(`  ✓ ${reviewSources.length} review sources seeded`);

  console.log('\n✅ Database seed completed successfully!');
  console.log(`   Brands: ${brands.length} (${brands.filter(b => b.isArabic).length} Arabic)`);
  console.log(`   Notes: ${notes.length}`);
  console.log(`   Accords: ${accords.length}`);
  console.log(`   Categories: ${categories.length}`);
  console.log(`   Review Sources: ${reviewSources.length}`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error('❌ Seed failed:', e);
    await prisma.$disconnect();
    process.exit(1);
  });
