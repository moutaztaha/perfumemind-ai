'use client';

import { useAppStore, type Language } from './store';

export type TranslationKey = keyof typeof translations.en;

const translations = {
  en: {
    // Navigation
    'nav.home': 'Home',
    'nav.search': 'Search',
    'nav.brands': 'Brands',
    'nav.categories': 'Categories',
    'nav.cloneFinder': 'Clone Finder',
    'nav.aiRecommendations': 'AI Recommendations',
    'nav.admin': 'Admin Dashboard',

    // Common buttons
    'btn.search': 'Search',
    'btn.filter': 'Filter',
    'btn.clear': 'Clear',
    'btn.apply': 'Apply',
    'btn.cancel': 'Cancel',
    'btn.save': 'Save',
    'btn.delete': 'Delete',
    'btn.retry': 'Retry',
    'btn.viewAll': 'View All',
    'btn.loadMore': 'Load More',
    'btn.back': 'Back',

    // Labels
    'label.language': 'Language',
    'label.brand': 'Brand',
    'label.gender': 'Gender',
    'label.concentration': 'Concentration',
    'label.season': 'Season',
    'label.priceRange': 'Price Range',
    'label.notes': 'Notes',
    'label.accords': 'Accords',
    'label.topNotes': 'Top Notes',
    'label.middleNotes': 'Middle Notes',
    'label.baseNotes': 'Base Notes',
    'label.longevity': 'Longevity',
    'label.projection': 'Projection',
    'label.sillage': 'Sillage',
    'label.similarPerfumes': 'Similar Perfumes',
    'label.clones': 'Clones',
    'label.reviews': 'Reviews',
    'label.perfumeDna': 'Perfume DNA',
    'label.personality': 'Personality',
    'label.scentTags': 'Scent Tags',
    'label.aiSummary': 'AI Summary',

    // Page titles
    'page.home': 'PerfumeMind AI',
    'page.search': 'Search Perfumes',
    'page.perfumeDetail': 'Perfume Details',
    'page.brands': 'Brands',
    'page.categories': 'Categories',
    'page.cloneFinder': 'Clone Finder',
    'page.aiRecommendations': 'AI Recommendations',
    'page.admin': 'Admin Dashboard',

    // Homepage sections
    'section.trending': 'Trending Perfumes',
    'section.latestAdded': 'Latest Added',
    'section.bestClones': 'Best Clone Perfumes',
    'section.luxuryAlternatives': 'Luxury Alternatives',
    'section.topRated': 'Top Rated',
    'section.arabicHouses': 'Arabic Perfume Houses',
    'section.nicheDiscoveries': 'Niche Discoveries',

    // Gender
    'gender.masculine': 'Masculine',
    'gender.feminine': 'Feminine',
    'gender.unisex': 'Unisex',

    // Seasons
    'season.spring': 'Spring',
    'season.summer': 'Summer',
    'season.fall': 'Fall',
    'season.winter': 'Winter',

    // Concentration
    'concentration.edt': 'Eau de Toilette',
    'concentration.edp': 'Eau de Parfum',
    'concentration.parfum': 'Parfum',
    'concentration.cologne': 'Cologne',
    'concentration.other': 'Other',

    // Messages
    'msg.noResults': 'No results found',
    'msg.noData': 'No data available',
    'msg.loading': 'Loading...',
    'msg.error': 'Something went wrong',
    'msg.serviceUnavailable': 'Service is currently unavailable. Please try again.',
    'msg.perfumeNotFound': 'Perfume not found',
    'msg.searchPlaceholder': 'Search perfumes, brands, notes...',
    'msg.aiSearchPlaceholder': 'Describe what you\'re looking for...',

    // Admin
    'admin.totalPerfumes': 'Total Perfumes',
    'admin.totalImages': 'Total Images',
    'admin.pendingJobs': 'Pending Jobs',
    'admin.failedJobs': 'Failed Jobs',
    'admin.lastCrawl': 'Last Crawl',
    'admin.triggerCrawl': 'Trigger Crawl',
    'admin.triggerSimilarity': 'Recalculate Similarity',
    'admin.triggerReprocess': 'Reprocess Images',
  },
  ar: {
    // Navigation
    'nav.home': 'الرئيسية',
    'nav.search': 'البحث',
    'nav.brands': 'العلامات التجارية',
    'nav.categories': 'التصنيفات',
    'nav.cloneFinder': 'مكتشف البدائل',
    'nav.aiRecommendations': 'توصيات الذكاء الاصطناعي',
    'nav.admin': 'لوحة التحكم',

    // Common buttons
    'btn.search': 'بحث',
    'btn.filter': 'تصفية',
    'btn.clear': 'مسح',
    'btn.apply': 'تطبيق',
    'btn.cancel': 'إلغاء',
    'btn.save': 'حفظ',
    'btn.delete': 'حذف',
    'btn.retry': 'إعادة المحاولة',
    'btn.viewAll': 'عرض الكل',
    'btn.loadMore': 'تحميل المزيد',
    'btn.back': 'رجوع',

    // Labels
    'label.language': 'اللغة',
    'label.brand': 'العلامة التجارية',
    'label.gender': 'الجنس',
    'label.concentration': 'التركيز',
    'label.season': 'الموسم',
    'label.priceRange': 'نطاق السعر',
    'label.notes': 'النوتات',
    'label.accords': 'الأكوردات',
    'label.topNotes': 'النوتات العليا',
    'label.middleNotes': 'نوتات القلب',
    'label.baseNotes': 'نوتات القاعدة',
    'label.longevity': 'الثبات',
    'label.projection': 'الانتشار',
    'label.sillage': 'الأثر',
    'label.similarPerfumes': 'عطور مشابهة',
    'label.clones': 'البدائل',
    'label.reviews': 'المراجعات',
    'label.perfumeDna': 'الحمض النووي للعطر',
    'label.personality': 'الشخصية',
    'label.scentTags': 'وسوم الرائحة',
    'label.aiSummary': 'ملخص الذكاء الاصطناعي',

    // Page titles
    'page.home': 'بيرفيوم مايند',
    'page.search': 'البحث عن العطور',
    'page.perfumeDetail': 'تفاصيل العطر',
    'page.brands': 'العلامات التجارية',
    'page.categories': 'التصنيفات',
    'page.cloneFinder': 'مكتشف البدائل',
    'page.aiRecommendations': 'توصيات الذكاء الاصطناعي',
    'page.admin': 'لوحة التحكم',

    // Homepage sections
    'section.trending': 'العطور الرائجة',
    'section.latestAdded': 'أحدث الإضافات',
    'section.bestClones': 'أفضل البدائل',
    'section.luxuryAlternatives': 'بدائل فاخرة',
    'section.topRated': 'الأعلى تقييماً',
    'section.arabicHouses': 'دور العطور العربية',
    'section.nicheDiscoveries': 'اكتشافات نيش',

    // Gender
    'gender.masculine': 'رجالي',
    'gender.feminine': 'نسائي',
    'gender.unisex': 'للجنسين',

    // Seasons
    'season.spring': 'الربيع',
    'season.summer': 'الصيف',
    'season.fall': 'الخريف',
    'season.winter': 'الشتاء',

    // Concentration
    'concentration.edt': 'أو دي تواليت',
    'concentration.edp': 'أو دي بارفان',
    'concentration.parfum': 'بارفان',
    'concentration.cologne': 'كولونيا',
    'concentration.other': 'أخرى',

    // Messages
    'msg.noResults': 'لا توجد نتائج',
    'msg.noData': 'لا توجد بيانات',
    'msg.loading': 'جاري التحميل...',
    'msg.error': 'حدث خطأ ما',
    'msg.serviceUnavailable': 'الخدمة غير متاحة حالياً. يرجى المحاولة مرة أخرى.',
    'msg.perfumeNotFound': 'العطر غير موجود',
    'msg.searchPlaceholder': 'ابحث عن العطور، العلامات التجارية، النوتات...',
    'msg.aiSearchPlaceholder': 'صف ما تبحث عنه...',

    // Admin
    'admin.totalPerfumes': 'إجمالي العطور',
    'admin.totalImages': 'إجمالي الصور',
    'admin.pendingJobs': 'المهام المعلقة',
    'admin.failedJobs': 'المهام الفاشلة',
    'admin.lastCrawl': 'آخر زحف',
    'admin.triggerCrawl': 'بدء الزحف',
    'admin.triggerSimilarity': 'إعادة حساب التشابه',
    'admin.triggerReprocess': 'إعادة معالجة الصور',
  },
} as const;

/**
 * Get a translation for the given key and language.
 */
export function t(key: TranslationKey, language: Language): string {
  return translations[language][key] ?? key;
}

/**
 * React hook that provides translation function bound to the current language.
 * Reads language from Zustand store.
 */
export function useTranslation() {
  const language = useAppStore((state) => state.language);
  const direction = useAppStore((state) => state.direction);

  const translate = (key: TranslationKey): string => {
    return translations[language][key] ?? key;
  };

  return {
    t: translate,
    language,
    direction,
    isRTL: direction === 'rtl',
  };
}

export { translations };
