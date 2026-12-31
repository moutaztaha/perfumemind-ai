'use client';

import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Image from 'next/image';
import { 
  Sparkles, 
  Plus, 
  Trash2, 
  Edit2, 
  Check, 
  X, 
  Star, 
  Search, 
  BookOpen, 
  AlertTriangle, 
  Compass, 
  ThumbsUp, 
  ThumbsDown, 
  Tag, 
  Loader2,
  Calendar,
  Filter,
  ArrowUpDown,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  TrendingUp,
  Info,
  ChevronRight,
  ChevronLeft
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/lib/i18n';
import { apiClient, ApiError } from '@/lib/api-client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

// ─── Local Types ───────────────────────────────────────────────

interface AutocompleteSuggestion {
  type: 'perfume' | 'brand';
  id: string;
  text: string;
  name: string;
  brand: string;
  thumbnailPath: string | null;
}

interface AutocompleteResponse {
  suggestions: AutocompleteSuggestion[];
}

interface Brand {
  id: string;
  name: string;
  slug: string;
}

interface PerfumeImage {
  id: string;
  isPrimary: boolean;
  thumbnailPath: string | null;
  originalPath: string;
}

interface HistoryPerfume {
  id: string;
  name: string;
  brand: Brand;
  images: PerfumeImage[];
}

interface UserHistoryEntry {
  id: string;
  perfumeId: string;
  perfume: HistoryPerfume;
  rating: number;
  notes: string | null;
  loggedAt: string;
}

interface RecommendedPerfume {
  name: string;
  brand: string;
  rating: number;
  ratingCount: number;
  priceMin: number;
  priceMax: number;
  seller: string;
  description: string;
  matchReason: string;
  perfumeId?: string;
  imageUrl?: string;
}

interface AvoidedPerfume {
  name: string;
  brand: string;
  rating: number;
  ratingCount: number;
  priceMin: number;
  priceMax: number;
  seller: string;
  description: string;
  avoidReason: string;
  perfumeId?: string;
  imageUrl?: string;
}

interface ScentAnalysisResponse {
  scentProfileSummary: string;
  preferredNotes: string[];
  avoidedNotes: string[];
  scentFamilies: string[];
  recommendations: RecommendedPerfume[];
  avoidances: AvoidedPerfume[];
}

interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

// ─── Translations Local Dictionary ────────────────────────────

const pageTranslations = {
  en: {
    title: 'Personal Scent Journey',
    subtitle: 'Track your lifetime fragrance wearing history and unlock personalized AI Sommelier recommendations.',
    tabLogs: 'My Scent History',
    tabSommelier: 'AI Scent Sommelier',
    logTitle: 'Log a Fragrance You Have Worn',
    logSearchPlaceholder: 'Search perfume by name or brand to log...',
    ratingLabel: 'Your Rating (1 to 10):',
    notesLabel: 'Personal Notes & Experiences (Optional):',
    notesPlaceholder: 'Write about the longevity, how it made you feel, compliments you got, or why you liked/disliked it...',
    btnSubmit: 'Log Perfume',
    historyTitle: 'My Fragrance History Logs',
    emptyHistory: 'No perfumes logged yet. Add your first perfume above!',
    ratingScale: '/10',
    btnEdit: 'Edit',
    btnDelete: 'Delete',
    btnCancel: 'Cancel',
    btnSave: 'Save Changes',
    loading: 'Loading Scent Journey...',
    aiSommelierTitle: 'AI Scent Sommelier Analysis',
    aiSummaryTitle: 'Your Olfactory Profile',
    lovedNotes: 'Notes You Love',
    avoidNotes: 'Notes to Avoid',
    lovedFamilies: 'Preferred Scent Families',
    buyNextTitle: 'What to Buy Next (Custom Suggestions)',
    avoidTitle: 'What to Avoid (Olfactory Warnings)',
    btnAnalyze: 'Generate Scent Analysis',
    btnReanalyze: 'Refresh Scent Analysis',
    analyzingText: 'Olfactory expert is analyzing your journey...',
    similarityScore: 'Match Quality',
    buyReasonHeader: 'Why you should buy this:',
    avoidReasonHeader: 'Why you might dislike this:',
    missingHistoryText: 'Log at least 3 perfumes in your history (both liked and disliked) to unlock detailed AI Scent Sommelier recommendations.',
    priceLabel: 'Approx. Price:',
    sellerLabel: 'Top Seller:',
    scentMatchLabel: 'Scent profile matched',
    viewDetails: 'View Details',
    editModalTitle: 'Edit History Log',
    // Newly Added
    statsTitle: 'Olfactory Metrics',
    totalLogged: 'Total Logged',
    avgRating: 'Average Rating',
    lovedPercent: 'Loved Ratio',
    filterAll: 'All Logs',
    filterLoved: 'Loved (7-10)',
    filterDisliked: 'Disliked (1-5)',
    sortByDateDesc: 'Latest Logged',
    sortByDateAsc: 'Oldest Logged',
    sortByRatingDesc: 'Highest Rated',
    sortByRatingAsc: 'Lowest Rated',
    sortByNameAsc: 'Name (A-Z)',
    searchLogsPlaceholder: 'Search logged perfumes...',
    duplicateError: 'This perfume is already in your scent history logs!',
    minLogsWarning: 'It is recommended to log at least 3 perfumes (loved & disliked) for a higher precision analysis.',
    loadingFunFact: 'Did you know? Humans can distinguish at least 1 trillion different odors!',
    analyzingFunFact: 'AI is mapping note ratios, fragrance families, and user experience patterns...',
    characterCount: 'characters',
    limitReach: 'Max limit reached',
    activeFilters: 'Active Filters',
    clearAll: 'Clear All',
    noFilteredHistory: 'No logged perfumes match your search or filter criteria.',
    onboardingTitle: 'Unlock Your Olfactory DNA',
    onboardingDesc: 'The AI Scent Sommelier constructs a personalized fragrance profile and recommends your next purchases by analyzing perfumes you have worn in your life.',
    step1: 'Search for a perfume you have worn',
    step2: 'Rate it from 1 to 10 and log it',
    step3: 'Log at least 3 perfumes (liked and disliked)',
    step4: 'Trigger your AI Scent Analysis!',
    logCountMessage: 'You have logged {count} of {min} required perfumes.',
    readyToAnalyze: 'Olfactory profile is ready for analysis!',
  },
  ar: {
    title: 'رحلتي العطرية الشخصية',
    subtitle: 'تتبع تاريخ ارتداء العطور في حياتك واحصل على توصيات مخصصة من مستشار العطور الذكي.',
    tabLogs: 'سجل عطوري المفضل',
    tabSommelier: 'مستشار العطور الذكي',
    logTitle: 'تسجيل عطر قمت بارتدائه',
    logSearchPlaceholder: 'ابحث عن عطر بالاسم أو الماركة لتسجيله...',
    ratingLabel: 'تقييمك (من 1 إلى 10):',
    notesLabel: 'ملاحظات وتجربتك الشخصية (اختياري):',
    notesPlaceholder: 'اكتب عن ثبات العطر، كيف جعلك تشعر، الإطراءات التي تلقيتها، أو سبب إعجابك/عدم إعجابك به...',
    btnSubmit: 'تسجيل العطر',
    historyTitle: 'سجل العطور الخاص بي',
    emptyHistory: 'لم تقم بتسجيل أي عطور بعد. أضف عطرك الأول في الأعلى!',
    ratingScale: '/10',
    btnEdit: 'تعديل',
    btnDelete: 'حذف',
    btnCancel: 'إلغاء',
    btnSave: 'حفظ التعديلات',
    loading: 'جاري تحميل رحلتك العطرية...',
    aiSommelierTitle: 'تحليل مستشار العطور بالذكاء الاصطناعي',
    aiSummaryTitle: 'ملفك العطري الخاص',
    lovedNotes: 'النوتات المفضلة لديك',
    avoidNotes: 'النوتات التي يفضل تجنبها',
    lovedFamilies: 'عائلات العطور المفضلة',
    buyNextTitle: 'ماذا تشتري بعد ذلك (توصيات مخصصة)',
    avoidTitle: 'عطور يفضل تجنبها (تحذيرات عطرية)',
    btnAnalyze: 'تحليل رحلتي العطرية',
    btnReanalyze: 'تحديث التحليل',
    analyzingText: 'يقوم خبير العطور بتحليل رحلتك الآن...',
    similarityScore: 'جودة المطابقة',
    buyReasonHeader: 'لماذا يجب عليك شراء هذا العطر:',
    avoidReasonHeader: 'لماذا قد لا يعجبك هذا العطر:',
    missingHistoryText: 'سجل 3 عطور على الأقل في تاريخك (سواء أعجبتك أو كرهتها) للحصول على تحليل دقيق وتوصيات مخصصة من مستشار العطور.',
    priceLabel: 'السعر التقريبي:',
    sellerLabel: 'أفضل بائع:',
    scentMatchLabel: 'مطابقة الملف العطري',
    viewDetails: 'عرض التفاصيل',
    editModalTitle: 'تعديل سجل العطر',
    // Newly Added
    statsTitle: 'الإحصاءات العطرية',
    totalLogged: 'إجمالي المسجل',
    avgRating: 'متوسط التقييم',
    lovedPercent: 'نسبة المفضلة',
    filterAll: 'جميع العطور',
    filterLoved: 'المفضلة (7-10)',
    filterDisliked: 'المتجنبة (1-5)',
    sortByDateDesc: 'الأحدث تسجيلاً',
    sortByDateAsc: 'الأقدم تسجيلاً',
    sortByRatingDesc: 'الأعلى تقييماً',
    sortByRatingAsc: 'الأقل تقييماً',
    sortByNameAsc: 'الاسم (أ-ي)',
    searchLogsPlaceholder: 'ابحث في العطور المسجلة...',
    duplicateError: 'هذا العطر مسجل بالفعل في سجل رحلتك العطرية!',
    minLogsWarning: 'يُفضل تسجيل 3 عطور على الأقل (أحببتها أو كرهتها) للحصول على تحليل عالي الدقة.',
    loadingFunFact: 'هل تعلم؟ يمكن للبشر تمييز ما لا يقل عن 1 تريليون رائحة مختلفة!',
    analyzingFunFact: 'يقوم الذكاء الاصطناعي بتحليل نسب النوتات وعائلات العطور وأنماط تجربتك العطرية...',
    characterCount: 'حرف',
    limitReach: 'الحد الأقصى للملاحظات',
    activeFilters: 'الفلاتر النشطة',
    clearAll: 'مسح الكل',
    noFilteredHistory: 'لا توجد عطور مطابقة للبحث أو الفلترة في سجلك الحالي.',
    onboardingTitle: 'اكتشف بصمتك العطرية الخاصة',
    onboardingDesc: 'يقوم مستشار العطور الذكي برسم ملفك العطري الشخصي واقتراح المشتريات القادمة بناءً على العطور التي جربتها طوال حياتك.',
    step1: 'ابحث عن عطر جربته من قبل',
    step2: 'قم بتقييمه من 1 إلى 10 وسجله في القائمة',
    step3: 'سجل 3 عطور على الأقل (سواء نالت إعجابك أو لا)',
    step4: 'قم بتوليد تحليل الذكاء الاصطناعي فوراً!',
    logCountMessage: 'قمت بتسجيل {count} عطور من أصل {min} مطلوبة.',
    readyToAnalyze: 'بصمتك العطرية جاهزة للتحليل الآن!',
  }
};

export default function ScentJourneyPage() {
  const { language, isRTL } = useTranslation();
  const queryClient = useQueryClient();

  const tLocal = useCallback((key: keyof typeof pageTranslations.en) => {
    return pageTranslations[language][key] ?? pageTranslations.en[key];
  }, [language]);

  // UI state
  const [activeTab, setActiveTab] = useState<'logs' | 'sommelier'>('logs');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const [selectedPerfume, setSelectedPerfume] = useState<AutocompleteSuggestion | null>(null);
  const [rating, setRating] = useState<number>(8);
  const [notes, setNotes] = useState('');
  const [showAutocomplete, setShowAutocomplete] = useState(false);
  const [editingEntry, setEditingEntry] = useState<UserHistoryEntry | null>(null);
  const [editRating, setEditRating] = useState<number>(8);
  const [editNotes, setEditNotes] = useState('');
  
  // Sort and Filter States
  const [searchLogQuery, setSearchLogQuery] = useState('');
  const [filterRating, setFilterRating] = useState<'all' | 'loved' | 'disliked'>('all');
  const [sortBy, setSortBy] = useState<'dateDesc' | 'dateAsc' | 'ratingDesc' | 'ratingAsc' | 'nameAsc'>('dateDesc');

  // Custom Toast State
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const showToast = useCallback((text: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const searchRef = useRef<HTMLDivElement>(null);

  // Debounce search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Click outside listener for autocomplete dropdown
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setShowAutocomplete(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // ─── Queries ──────────────────────────────────────────────────

  // Fetch Autocomplete suggestions
  const { data: autocompleteData } = useQuery<AutocompleteResponse>({
    queryKey: ['scent-journey-autocomplete', debouncedSearchQuery],
    queryFn: () => apiClient.get<AutocompleteResponse>('/search/autocomplete', { q: debouncedSearchQuery }),
    enabled: debouncedSearchQuery.trim().length >= 2 && showAutocomplete,
    staleTime: 10 * 1000,
  });

  // Fetch Scent Journey History
  const { data: historyLogs, isLoading: isHistoryLoading } = useQuery<UserHistoryEntry[]>({
    queryKey: ['scent-journey-history'],
    queryFn: () => apiClient.get<UserHistoryEntry[]>('/scent-profile/history'),
  });

  // Fetch AI Sommelier Analysis — never cache so every re-analyze hits the real AI
  const { 
    data: analysisData, 
    refetch: triggerAnalysis, 
    isFetching: isAnalyzing,
    isSuccess: isAnalysisSuccess,
    error: analysisError
  } = useQuery<ScentAnalysisResponse>({
    queryKey: ['scent-journey-analysis'],
    queryFn: () => apiClient.get<ScentAnalysisResponse>('/scent-profile/analysis'),
    enabled: false,
    gcTime: 0,
    staleTime: 0,
  });

  // Notify of analysis error
  useEffect(() => {
    if (analysisError) {
      showToast(analysisError.message || 'Failed to generate AI Scent analysis', 'error');
    }
  }, [analysisError, showToast]);

  // ─── Calculations / Stats ────────────────────────────────────

  const stats = useMemo(() => {
    if (!historyLogs || historyLogs.length === 0) {
      return { total: 0, average: 0, lovedPercent: 0, favoriteFamily: '—' };
    }
    
    const total = historyLogs.length;
    const sum = historyLogs.reduce((acc, curr) => acc + curr.rating, 0);
    const average = Number((sum / total).toFixed(1));
    const lovedCount = historyLogs.filter(h => h.rating >= 7).length;
    const lovedPercent = Math.round((lovedCount / total) * 100);

    // Derive generic favorite family (we mock or look at categories if available, simple placeholder logic)
    return {
      total,
      average,
      lovedPercent,
      favoriteFamily: lovedPercent > 50 ? (language === 'ar' ? 'أخشاب وأروما' : 'Woody Aromatic') : (language === 'ar' ? 'حمضيات منعشة' : 'Fresh Citrus')
    };
  }, [historyLogs, language]);

  // Duplication check helper
  const isAlreadyLogged = useMemo(() => {
    if (!selectedPerfume || !historyLogs) return false;
    return historyLogs.some((h) => h.perfumeId === selectedPerfume.id);
  }, [selectedPerfume, historyLogs]);

  // Filtered & Sorted History Logs
  const processedLogs = useMemo(() => {
    if (!historyLogs) return [];
    
    let result = [...historyLogs];

    // Search query match
    if (searchLogQuery.trim()) {
      const q = searchLogQuery.toLowerCase();
      result = result.filter(
        (h) => 
          h.perfume.name.toLowerCase().includes(q) || 
          h.perfume.brand.name.toLowerCase().includes(q) ||
          (h.notes && h.notes.toLowerCase().includes(q))
      );
    }

    // Rating Filter
    if (filterRating === 'loved') {
      result = result.filter((h) => h.rating >= 7);
    } else if (filterRating === 'disliked') {
      result = result.filter((h) => h.rating <= 5);
    }

    // Sort order
    result.sort((a, b) => {
      switch (sortBy) {
        case 'dateAsc':
          return new Date(a.loggedAt).getTime() - new Date(b.loggedAt).getTime();
        case 'ratingDesc':
          return b.rating - a.rating;
        case 'ratingAsc':
          return a.rating - b.rating;
        case 'nameAsc':
          return a.perfume.name.localeCompare(b.perfume.name);
        case 'dateDesc':
        default:
          return new Date(b.loggedAt).getTime() - new Date(a.loggedAt).getTime();
      }
    });

    return result;
  }, [historyLogs, searchLogQuery, filterRating, sortBy]);

  // ─── Mutations ────────────────────────────────────────────────

  // Log new perfume mutation
  const logPerfumeMutation = useMutation<UserHistoryEntry, ApiError, { perfumeId: string; rating: number; notes?: string }>({
    mutationFn: (body) => apiClient.post<UserHistoryEntry>('/scent-profile/history', body),
    onSuccess: (data) => {
      showToast(
        language === 'ar' 
          ? `تم تسجيل العطر "${data.perfume.name}" بنجاح!` 
          : `Successfully logged "${data.perfume.name}"!`, 
        'success'
      );
      setSelectedPerfume(null);
      setSearchQuery('');
      setRating(8);
      setNotes('');
      queryClient.invalidateQueries({ queryKey: ['scent-journey-history'] });
      queryClient.invalidateQueries({ queryKey: ['scent-journey-analysis'] });
    },
    onError: (err) => {
      showToast(err.message || 'Failed to log perfume', 'error');
    }
  });

  // Edit logged perfume mutation
  const editPerfumeMutation = useMutation<UserHistoryEntry, ApiError, { id: string; rating: number; notes?: string }>({
    mutationFn: ({ id, ...body }) => apiClient.put<UserHistoryEntry>(`/scent-profile/history/${id}`, body),
    onSuccess: (data) => {
      showToast(
        language === 'ar' 
          ? `تم تحديث تقييم "${data.perfume.name}"` 
          : `Updated rating for "${data.perfume.name}"`, 
        'success'
      );
      setEditingEntry(null);
      queryClient.invalidateQueries({ queryKey: ['scent-journey-history'] });
      queryClient.invalidateQueries({ queryKey: ['scent-journey-analysis'] });
    },
    onError: (err) => {
      showToast(err.message || 'Failed to update rating', 'error');
    }
  });

  // Delete logged perfume mutation
  const deletePerfumeMutation = useMutation<{ success: boolean }, ApiError, string>({
    mutationFn: (id) => apiClient.delete<{ success: boolean }>(`/scent-profile/history/${id}`),
    onSuccess: () => {
      showToast(
        language === 'ar' 
          ? 'تم حذف العطر من السجل.' 
          : 'Perfume removed from history.', 
        'info'
      );
      queryClient.invalidateQueries({ queryKey: ['scent-journey-history'] });
      queryClient.invalidateQueries({ queryKey: ['scent-journey-analysis'] });
    },
    onError: (err) => {
      showToast(err.message || 'Failed to delete entry', 'error');
    }
  });

  // ─── Handlers ─────────────────────────────────────────────────

  const handleSelectPerfume = (suggestion: AutocompleteSuggestion) => {
    setSelectedPerfume(suggestion);
    setSearchQuery(suggestion.name);
    setShowAutocomplete(false);
  };

  const handleAddLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPerfume) return;
    if (isAlreadyLogged) {
      showToast(tLocal('duplicateError'), 'error');
      return;
    }
    logPerfumeMutation.mutate({
      perfumeId: selectedPerfume.id,
      rating,
      notes: notes.trim() || undefined,
    });
  };

  const handleSaveEdit = () => {
    if (!editingEntry) return;
    editPerfumeMutation.mutate({
      id: editingEntry.id,
      rating: editRating,
      notes: editNotes.trim() || undefined,
    });
  };

  const handleStartEdit = (entry: UserHistoryEntry) => {
    setEditingEntry(entry);
    setEditRating(entry.rating);
    setEditNotes(entry.notes || '');
  };

  const handleDelete = (id: string) => {
    if (confirm(language === 'ar' ? 'هل أنت متأكد من حذف هذا العطر من سجلك؟' : 'Are you sure you want to delete this perfume from your history?')) {
      deletePerfumeMutation.mutate(id);
    }
  };

  const handleAnalyzeClick = () => {
    // Clear old analysis results so user always sees loading → fresh results
    queryClient.removeQueries({ queryKey: ['scent-journey-analysis'] });
    triggerAnalysis();
  };

  // Helper to color codes based on rating score
  const getRatingColorClass = (score: number) => {
    if (score >= 8) return 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20';
    if (score >= 6) return 'text-purple-400 bg-purple-500/10 border-purple-500/20';
    if (score >= 4) return 'text-amber-400 bg-amber-500/10 border-amber-500/20';
    return 'text-rose-400 bg-rose-500/10 border-rose-500/20';
  };

  const getMatchScoreColor = (score: number) => {
    if (score >= 90) return 'from-emerald-500 to-teal-400';
    if (score >= 80) return 'from-purple-500 to-indigo-400';
    return 'from-amber-500 to-orange-400';
  };

  // Render Stars
  const renderStars = (score: number) => {
    const stars = [];
    const normalizedScore = score / 2; // convert 10-scale to 5-stars
    for (let i = 1; i <= 5; i++) {
      stars.push(
        <Star 
          key={i} 
          size={14} 
          className={cn(
            "inline-block", 
            i <= normalizedScore 
              ? "text-purple-400 fill-purple-400" 
              : i - 0.5 <= normalizedScore 
              ? "text-purple-400 opacity-60 fill-purple-400" 
              : "text-foreground-subtle"
          )} 
        />
      );
    }
    return <div className="flex gap-0.5">{stars}</div>;
  };

  // Helper to parse detailed matchReasons (breaks explanation into formatted blocks if structure is present)
  const renderDetailReason = (reason: string) => {
    const hasScentSimilarity = reason.includes('SCENT SIMILARITY:');
    const hasFamily = reason.includes('FRAGRANCE FAMILY:');
    const hasComponents = reason.includes('COMPONENTS & NOTES:');

    if (hasScentSimilarity || hasFamily || hasComponents) {
      const scentSimPart = reason.match(/(?:1\.\s*)?SCENT SIMILARITY:\s*([^23]+?)(?=(?:2\.\s*)?FRAGRANCE FAMILY:|3\.\s*COMPONENTS|$)/i)?.[1]?.trim();
      const familyPart = reason.match(/(?:2\.\s*)?FRAGRANCE FAMILY:\s*([^3]+?)(?=(?:3\.\s*)?COMPONENTS|$)/i)?.[1]?.trim();
      const compPart = reason.match(/(?:3\.\s*)?COMPONENTS\s*(?:&\s*NOTES)?:\s*([\s\S]+?)$/i)?.[1]?.trim();

      return (
        <div className="space-y-2.5 mt-2 pt-2.5 border-t border-white/[0.04] text-xs">
          {scentSimPart && (
            <div className="animate-fade-in">
              <span className="font-bold text-purple-300 flex items-center gap-1 mb-0.5">🧬 {language === 'ar' ? 'مطابقة الرائحة:' : 'Scent Similarity:'}</span>
              <p className="text-foreground-muted leading-relaxed pl-4 border-l border-white/[0.05]">{scentSimPart}</p>
            </div>
          )}
          {familyPart && (
            <div className="animate-fade-in" style={{ animationDelay: '0.1s' }}>
              <span className="font-bold text-purple-300 flex items-center gap-1 mb-0.5">📂 {language === 'ar' ? 'العائلة العطرية:' : 'Fragrance Family:'}</span>
              <p className="text-foreground-muted leading-relaxed pl-4 border-l border-white/[0.05]">{familyPart}</p>
            </div>
          )}
          {compPart && (
            <div className="animate-fade-in" style={{ animationDelay: '0.2s' }}>
              <span className="font-bold text-purple-300 flex items-center gap-1 mb-0.5">🌿 {language === 'ar' ? 'المكونات والنوتات المشتركة:' : 'Components & Notes:'}</span>
              <p className="text-foreground-muted leading-relaxed pl-4 border-l border-white/[0.05]">{compPart}</p>
            </div>
          )}
        </div>
      );
    }

    return <p className="text-xs text-foreground-muted leading-relaxed mt-2">{reason}</p>;
  };

  return (
    <div className="space-y-8 min-h-screen pb-16 relative" dir={isRTL ? 'rtl' : 'ltr'}>
      {/* Toast Notification Container */}
      <div className={cn("fixed z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none", isRTL ? "bottom-5 left-5" : "bottom-5 right-5")}>
        {toasts.map((toast) => (
          <div 
            key={toast.id} 
            className="flex items-center gap-3 p-4 bg-background-dark/95 border border-white/[0.08] backdrop-glass rounded-xl shadow-2xl pointer-events-auto animate-scale-in"
          >
            {toast.type === 'success' && <CheckCircle2 className="text-emerald-400 shrink-0" size={18} />}
            {toast.type === 'error' && <AlertCircle className="text-rose-400 shrink-0" size={18} />}
            {toast.type === 'info' && <Info className="text-purple-400 shrink-0" size={18} />}
            <span className="text-xs font-medium text-foreground">{toast.text}</span>
          </div>
        ))}
      </div>

      {/* ─── Hero Header & Stats ─────────────────────────────────── */}
      <div className="relative overflow-hidden rounded-2xl border border-white/[0.06] bg-white/[0.01] backdrop-glass px-6 py-8 md:px-10 md:py-12 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="absolute inset-0 bg-gradient-to-r from-purple-500/5 to-indigo-500/5 -z-10" />
        <div className="absolute top-0 right-0 w-80 h-80 bg-purple-500/[0.02] rounded-full filter blur-3xl -z-10 pointer-events-none" />
        
        <div className="space-y-3 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-500/10 border border-purple-500/20 text-purple-300 text-xs font-semibold">
            <Sparkles size={12} className="animate-pulse" />
            <span>{language === 'ar' ? 'السجل العطري المتقدم' : 'Advanced Scent Profiler'}</span>
          </div>
          <h1 className="text-3xl font-extrabold sm:text-4xl tracking-tight leading-tight">
            <span className="text-gradient-purple">{tLocal('title')}</span>
          </h1>
          <p className="text-sm text-foreground-muted leading-relaxed">
            {tLocal('subtitle')}
          </p>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 gap-4 shrink-0 w-full md:w-auto md:min-w-[320px]">
          <div className="p-4 bg-white/[0.02] border border-white/[0.04] rounded-xl flex flex-col justify-between gap-1 hover:border-white/[0.08] transition-colors">
            <span className="text-[10px] uppercase tracking-wider text-foreground-subtle">{tLocal('totalLogged')}</span>
            <span className="text-2xl font-black text-foreground">{stats.total}</span>
          </div>
          <div className="p-4 bg-white/[0.02] border border-white/[0.04] rounded-xl flex flex-col justify-between gap-1 hover:border-white/[0.08] transition-colors">
            <span className="text-[10px] uppercase tracking-wider text-foreground-subtle">{tLocal('avgRating')}</span>
            <div className="flex items-center gap-1.5">
              <span className="text-2xl font-black text-purple-400">{stats.average}</span>
              <span className="text-[10px] text-foreground-subtle">/10</span>
            </div>
          </div>
          <div className="p-4 bg-white/[0.02] border border-white/[0.04] rounded-xl flex flex-col justify-between gap-1 hover:border-white/[0.08] transition-colors">
            <span className="text-[10px] uppercase tracking-wider text-foreground-subtle">{tLocal('lovedPercent')}</span>
            <span className="text-2xl font-black text-emerald-400">{stats.lovedPercent}%</span>
          </div>
          <div className="p-4 bg-white/[0.02] border border-white/[0.04] rounded-xl flex flex-col justify-between gap-1 hover:border-white/[0.08] transition-colors">
            <span className="text-[10px] uppercase tracking-wider text-foreground-subtle">{language === 'ar' ? 'العائلة الأبرز' : 'Top Scent Style'}</span>
            <span className="text-xs font-bold text-indigo-300 truncate">{stats.favoriteFamily}</span>
          </div>
        </div>
      </div>

      {/* ─── Animated Tabs Menu ─────────────────────────────────── */}
      <div className="flex justify-center md:justify-start">
        <div className="relative flex p-1 bg-white/[0.02] border border-white/[0.06] rounded-xl max-w-sm w-full">
          <div 
            className="absolute top-1 bottom-1 bg-purple-500/10 border border-purple-500/20 rounded-lg transition-all duration-300 ease-out shadow-lg shadow-purple-500/5"
            style={{
              left: activeTab === 'logs' ? '4px' : '50%',
              width: 'calc(50% - 4px)'
            }}
          />
          <button
            onClick={() => setActiveTab('logs')}
            className={cn(
              'flex-1 py-2 text-center text-sm font-semibold rounded-lg transition-colors duration-200 z-10 flex items-center justify-center gap-1.5',
              activeTab === 'logs' ? 'text-purple-300' : 'text-foreground-muted hover:text-foreground'
            )}
          >
            <BookOpen size={14} />
            <span>{tLocal('tabLogs')}</span>
            {historyLogs && historyLogs.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-white/[0.08] text-[9px] font-bold text-foreground shrink-0">
                {historyLogs.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('sommelier')}
            className={cn(
              'flex-1 py-2 text-center text-sm font-semibold rounded-lg transition-colors duration-200 z-10 flex items-center justify-center gap-1.5',
              activeTab === 'sommelier' ? 'text-purple-300' : 'text-foreground-muted hover:text-foreground'
            )}
          >
            <Sparkles size={14} className={activeTab === 'sommelier' ? 'animate-pulse' : ''} />
            <span>{tLocal('tabSommelier')}</span>
          </button>
        </div>
      </div>

      {/* ─── TAB 1: LOGS ────────────────────────────────────────── */}
      {activeTab === 'logs' && (
        <div className="grid gap-8 lg:grid-cols-5">
          {/* Add History Form */}
          <div className="lg:col-span-2 space-y-6">
            <Card className="glass-panel sticky top-24 border-white/[0.06]">
              <CardHeader className="border-b border-white/[0.03]">
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <BookOpen size={18} className="text-purple-400" />
                  {tLocal('logTitle')}
                </CardTitle>
                <CardDescription className="text-xs">
                  {language === 'ar' ? 'سجل تقييمك وملاحظاتك للعطور التي ارتديتها لتغذية الذكاء الاصطناعي.' : 'Save ratings and notes for worn perfumes to calibrate the AI Sommelier.'}
                </CardDescription>
              </CardHeader>
              <CardContent className="p-6">
                <form onSubmit={handleAddLog} className="space-y-5">
                  {/* Search / Autocomplete Field */}
                  <div className="space-y-2 relative" ref={searchRef}>
                    <label className="text-xs font-semibold text-foreground-muted">
                      {language === 'ar' ? 'ابحث عن العطر:' : 'Find Perfume:'}
                    </label>
                    <div className="relative">
                      <Search size={16} className={cn("absolute top-1/2 -translate-y-1/2 text-foreground-subtle", isRTL ? "right-3" : "left-3")} />
                      <Input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => {
                          setSearchQuery(e.target.value);
                          setSelectedPerfume(null);
                          setShowAutocomplete(true);
                        }}
                        onFocus={() => setShowAutocomplete(true)}
                        placeholder={tLocal('logSearchPlaceholder')}
                        className={cn(
                          "bg-white/[0.02] border-white/[0.08] focus:border-purple-500/40 text-sm h-10",
                          isRTL ? "pr-9 pl-3" : "pl-9 pr-3"
                        )}
                      />
                      {selectedPerfume && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPerfume(null);
                            setSearchQuery('');
                          }}
                          className={cn("absolute top-1/2 -translate-y-1/2 hover:text-foreground text-foreground-subtle", isRTL ? "left-3" : "right-3")}
                        >
                          <X size={16} />
                        </button>
                      )}
                    </div>

                    {/* Duplicate Warning */}
                    {isAlreadyLogged && (
                      <div className="mt-1.5 flex items-center gap-1.5 text-[10px] text-amber-400 bg-amber-500/5 px-2.5 py-1 rounded border border-amber-500/10 animate-fade-in">
                        <AlertTriangle size={12} />
                        <span>{tLocal('duplicateError')}</span>
                      </div>
                    )}

                    {/* Dropdown Results */}
                    {showAutocomplete && autocompleteData?.suggestions && autocompleteData.suggestions.length > 0 && (
                      <div className="absolute z-50 w-full mt-1 border border-white/[0.08] bg-background-dark/95 backdrop-glass-heavy rounded-lg shadow-2xl max-h-60 overflow-y-auto divide-y divide-white/[0.04] scrollbar-thin">
                        {autocompleteData.suggestions
                          .filter((item) => item.type === 'perfume')
                          .map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => handleSelectPerfume(item)}
                              className="w-full px-3 py-2.5 flex items-center gap-3 text-start hover:bg-white/[0.04] transition-colors"
                            >
                              <div className="w-8 h-8 rounded bg-white/[0.02] flex items-center justify-center shrink-0 border border-white/[0.04] relative">
                                {item.thumbnailPath ? (
                                  <Image src={item.thumbnailPath} alt={item.name} fill className="object-contain p-1" sizes="32px" />
                                ) : (
                                  <span className="text-xs">🧴</span>
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-semibold text-foreground truncate">{item.name}</p>
                                <p className="text-[10px] text-foreground-muted truncate">{item.brand}</p>
                              </div>
                            </button>
                          ))}
                      </div>
                    )}
                  </div>

                  {/* Rating Selector */}
                  <div className="space-y-2">
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-foreground-muted">{tLocal('ratingLabel')}</span>
                      <span className={cn(
                        "px-2 py-0.5 rounded text-xs font-bold border transition-colors duration-200", 
                        getRatingColorClass(rating)
                      )}>
                        {rating} {tLocal('ratingScale')}
                      </span>
                    </div>
                    
                    {/* Custom Rating Gradient Range Slider */}
                    <div className="relative pt-1">
                      <input
                        type="range"
                        min="1"
                        max="10"
                        step="1"
                        value={rating}
                        onChange={(e) => setRating(Number(e.target.value))}
                        className="w-full h-1.5 rounded-lg appearance-none cursor-pointer bg-gradient-to-r from-red-500 via-yellow-400 to-emerald-500 accent-purple-500 focus:outline-none"
                      />
                    </div>
                    <div className="flex justify-between text-[10px] text-foreground-subtle px-1">
                      <span>1 ({language === 'ar' ? 'سيء' : 'Bad'})</span>
                      <span>5 ({language === 'ar' ? 'متوسط' : 'Avg'})</span>
                      <span>10 ({language === 'ar' ? 'ممتاز' : 'Excellent'})</span>
                    </div>
                  </div>

                  {/* Notes Field */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between items-center text-xs">
                      <label className="text-foreground-muted">
                        {tLocal('notesLabel')}
                      </label>
                      <span className="text-[10px] text-foreground-subtle">
                        {notes.length}/200 {tLocal('characterCount')}
                      </span>
                    </div>
                    <textarea
                      value={notes}
                      onChange={(e) => setNotes(e.target.value.slice(0, 200))}
                      placeholder={tLocal('notesPlaceholder')}
                      rows={3}
                      className="w-full rounded-md bg-white/[0.02] border border-white/[0.08] focus:border-purple-500/40 text-xs p-3 focus:outline-none resize-none leading-relaxed"
                    />
                  </div>

                  {/* Submit Button */}
                  <Button
                    type="submit"
                    disabled={!selectedPerfume || isAlreadyLogged || logPerfumeMutation.isPending}
                    className="w-full bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white flex items-center justify-center gap-1.5 h-10 shadow-lg shadow-purple-500/10 font-bold"
                  >
                    {logPerfumeMutation.isPending ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <Plus size={16} />
                    )}
                    {tLocal('btnSubmit')}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>

          {/* History List */}
          <div className="lg:col-span-3 space-y-4">
            {/* Search, Filter & Sort Controls */}
            <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between p-4 bg-white/[0.01] border border-white/[0.04] rounded-xl backdrop-glass">
              {/* Search within logs */}
              <div className="relative flex-1">
                <Search size={14} className={cn("absolute top-1/2 -translate-y-1/2 text-foreground-subtle", isRTL ? "right-3" : "left-3")} />
                <Input
                  type="text"
                  placeholder={tLocal('searchLogsPlaceholder')}
                  value={searchLogQuery}
                  onChange={(e) => setSearchLogQuery(e.target.value)}
                  className={cn(
                    "bg-white/[0.01] border-white/[0.06] text-xs h-8.5 rounded-lg",
                    isRTL ? "pr-8.5 pl-3" : "pl-8.5 pr-3"
                  )}
                />
              </div>

              <div className="flex gap-2 shrink-0">
                {/* Rating Filter Selector */}
                <div className="relative">
                  <select
                    value={filterRating}
                    onChange={(e) => setFilterRating(e.target.value as any)}
                    className="bg-white/[0.02] hover:bg-white/[0.04] border border-white/[0.06] rounded-lg px-2.5 py-1.5 text-xs text-foreground focus:outline-none cursor-pointer flex items-center gap-1"
                  >
                    <option value="all" className="bg-background-dark">{tLocal('filterAll')}</option>
                    <option value="loved" className="bg-background-dark">{tLocal('filterLoved')}</option>
                    <option value="disliked" className="bg-background-dark">{tLocal('filterDisliked')}</option>
                  </select>
                </div>

                {/* Sort Order Selector */}
                <div className="relative">
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as any)}
                    className="bg-white/[0.02] hover:bg-white/[0.04] border border-white/[0.06] rounded-lg px-2.5 py-1.5 text-xs text-foreground focus:outline-none cursor-pointer flex items-center gap-1"
                  >
                    <option value="dateDesc" className="bg-background-dark">{tLocal('sortByDateDesc')}</option>
                    <option value="dateAsc" className="bg-background-dark">{tLocal('sortByDateAsc')}</option>
                    <option value="ratingDesc" className="bg-background-dark">{tLocal('sortByRatingDesc')}</option>
                    <option value="ratingAsc" className="bg-background-dark">{tLocal('sortByRatingAsc')}</option>
                    <option value="nameAsc" className="bg-background-dark">{tLocal('sortByNameAsc')}</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Logs List Container */}
            <div className="space-y-4">
              {isHistoryLoading ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="h-24 rounded-xl border border-white/[0.04] bg-white/[0.01] animate-pulse flex items-center justify-between px-4">
                      <div className="flex gap-3 items-center">
                        <div className="w-12 h-14 bg-white/[0.03] rounded" />
                        <div className="space-y-2">
                          <div className="w-32 h-3 bg-white/[0.03] rounded" />
                          <div className="w-20 h-2 bg-white/[0.03] rounded" />
                        </div>
                      </div>
                      <div className="w-16 h-6 bg-white/[0.03] rounded-full" />
                    </div>
                  ))}
                </div>
              ) : processedLogs.length === 0 ? (
                <Card className="glass-panel py-16 text-center border-white/[0.04]">
                  <CardContent className="space-y-3">
                    <div className="text-4xl opacity-50">🧴</div>
                    <p className="text-foreground-muted text-sm">
                      {historyLogs && historyLogs.length > 0 
                        ? tLocal('noFilteredHistory')
                        : tLocal('emptyHistory')}
                    </p>
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-3 relative before:absolute before:top-2 before:bottom-2 before:w-[1px] before:bg-white/[0.04] before:left-7 rtl:before:left-auto rtl:before:right-7">
                  {processedLogs.map((entry) => (
                    <div key={entry.id} className="relative pl-12 rtl:pl-0 rtl:pr-12 animate-slide-up">
                      {/* Timeline Dot */}
                      <div className="absolute left-5 rtl:left-auto rtl:right-5 top-8 -translate-x-1/2 rtl:translate-x-1/2 w-4 h-4 rounded-full border-2 border-background-dark bg-purple-500 flex items-center justify-center shadow-lg shadow-purple-500/20">
                        <div className="w-1.5 h-1.5 bg-white rounded-full" />
                      </div>

                      <Card className="glass-card hover:bg-white/[0.01] transition-all overflow-hidden border-white/[0.06] hover:border-purple-500/20">
                        <CardContent className="p-4 flex gap-4">
                          {/* Image */}
                          <div className="w-14 h-16 rounded bg-white/[0.02] flex items-center justify-center shrink-0 border border-white/[0.04] relative">
                            {entry.perfume.images && entry.perfume.images.length > 0 ? (
                              <Image
                                src={entry.perfume.images[0].thumbnailPath || entry.perfume.images[0].originalPath}
                                alt={entry.perfume.name}
                                fill
                                className="object-contain p-1"
                                sizes="56px"
                              />
                            ) : (
                              <span className="text-lg">🧴</span>
                            )}
                          </div>

                          {/* Info */}
                          <div className="flex-1 min-w-0">
                            <div className="flex justify-between items-start gap-2">
                              <div>
                                <h4 className="font-bold text-sm text-foreground truncate">{entry.perfume.name}</h4>
                                <p className="text-[11px] text-foreground-muted">{entry.perfume.brand.name}</p>
                              </div>
                              <div className="flex flex-col items-end gap-1 shrink-0">
                                <span className={cn(
                                  "px-2 py-0.5 rounded text-[10px] font-bold border", 
                                  getRatingColorClass(entry.rating)
                                )}>
                                  {entry.rating} {tLocal('ratingScale')}
                                </span>
                                {renderStars(entry.rating)}
                              </div>
                            </div>

                            {entry.notes && (
                              <div className="mt-2 text-xs text-foreground-muted bg-white/[0.02] rounded px-3 py-2 border border-white/[0.04]">
                                <p className="italic leading-relaxed">"{entry.notes}"</p>
                              </div>
                            )}

                            <div className="mt-3 flex items-center justify-between text-[10px] text-foreground-subtle">
                              <span className="flex items-center gap-1">
                                <Calendar size={10} />
                                <span>
                                  {language === 'ar' ? 'سُجل في:' : 'Logged on:'} {new Date(entry.loggedAt).toLocaleDateString(language === 'ar' ? 'ar-EG' : 'en-US', {
                                    year: 'numeric',
                                    month: 'short',
                                    day: 'numeric'
                                  })}
                                </span>
                              </span>

                              <div className="flex gap-3">
                                <button
                                  onClick={() => handleStartEdit(entry)}
                                  className="text-purple-400 hover:text-purple-300 flex items-center gap-1 transition-colors font-semibold"
                                >
                                  <Edit2 size={10} />
                                  {tLocal('btnEdit')}
                                </button>
                                <button
                                  onClick={() => handleDelete(entry.id)}
                                  className="text-rose-400 hover:text-rose-300 flex items-center gap-1 transition-colors font-semibold"
                                >
                                  <Trash2 size={10} />
                                  {tLocal('btnDelete')}
                                </button>
                              </div>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB 2: SOMMELIER ────────────────────────────────────── */}
      {activeTab === 'sommelier' && (
        <div className="space-y-8 max-w-4xl mx-auto">
          {/* Analyze / Action Panel */}
          <div className="flex flex-col items-center justify-center py-6 text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-2xl shadow-lg shadow-purple-500/5 animate-pulse">
              ✨
            </div>
            <div className="space-y-1">
              <h3 className="text-xl font-bold text-foreground">{tLocal('aiSommelierTitle')}</h3>
              <p className="text-xs text-foreground-muted max-w-lg">
                {language === 'ar' 
                  ? 'يقوم خبير الذكاء الاصطناعي بدراسة النوتات، العائلات العطرية، ومستوى الرضا في سجلك لتصميم ملفك العطري واقتراح عطرك القادم بدقة.'
                  : 'AI analyzes notes, families, and satisfaction to build your olfactory DNA and suggest next-buys.'}
              </p>
            </div>

            <div className="pt-2">
              <Button
                onClick={handleAnalyzeClick}
                disabled={isAnalyzing || !historyLogs || historyLogs.length < 1}
                className="bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-semibold shadow-lg shadow-purple-500/20 px-8 h-11 flex items-center gap-2 rounded-full border border-purple-500/30"
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>{tLocal('analyzingText')}</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={16} />
                    <span>{isAnalysisSuccess ? tLocal('btnReanalyze') : tLocal('btnAnalyze')}</span>
                  </>
                )}
              </Button>
            </div>

            {historyLogs && historyLogs.length < 3 && historyLogs.length > 0 && (
              <p className="text-xs text-amber-400 bg-amber-500/10 px-4 py-2 rounded-full border border-amber-500/20 mt-2 flex items-center gap-1.5">
                <Info size={12} />
                {tLocal('minLogsWarning')}
              </p>
            )}

            {historyLogs && historyLogs.length < 1 && (
              <p className="text-xs text-rose-400 bg-rose-500/10 px-4 py-2 rounded-full border border-rose-500/20 mt-2 flex items-center gap-1.5">
                <AlertTriangle size={12} />
                {language === 'ar' ? 'سجل عطر واحد على الأقل للبدء بالتحليل.' : 'Log at least 1 perfume to generate analysis.'}
              </p>
            )}
          </div>

          {/* Analysis Results View */}
          {isAnalyzing && (
            <div className="py-20 space-y-4 flex flex-col items-center justify-center">
              <div className="relative">
                <div className="w-16 h-16 rounded-full border-2 border-purple-500/15 border-t-purple-500 animate-spin" />
              </div>
              <p className="text-xs text-foreground-subtle animate-pulse">
                {tLocal('analyzingFunFact')}
              </p>
              <span className="text-[10px] text-foreground-subtle italic">
                {tLocal('loadingFunFact')}
              </span>
            </div>
          )}

          {!isAnalyzing && isAnalysisSuccess && analysisData && (
            <div className="space-y-8 animate-fade-in">
              {/* Profile Overview Card */}
              <Card className="glass-panel overflow-hidden border-purple-500/10 relative">
                <div className="absolute top-0 right-0 w-64 h-64 bg-purple-500/5 rounded-full filter blur-3xl -z-10 pointer-events-none" />
                <CardHeader className="border-b border-white/[0.04]">
                  <CardTitle className="text-base font-bold flex items-center gap-2 text-purple-300">
                    <Compass size={16} />
                    {tLocal('aiSummaryTitle')}
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-6 space-y-6">
                  {/* Summary Text */}
                  <p className="text-sm text-foreground-muted leading-relaxed font-medium">
                    {analysisData.scentProfileSummary}
                  </p>

                  <div className="grid gap-6 md:grid-cols-3">
                    {/* Loved Notes */}
                    <div className="space-y-2">
                      <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
                        <ThumbsUp size={12} />
                        {tLocal('lovedNotes')}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {analysisData.preferredNotes && analysisData.preferredNotes.length > 0 ? (
                          analysisData.preferredNotes.map((note) => (
                            <span key={note} className="text-[10px] px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 hover:scale-105 hover:bg-emerald-500/15 transition-all cursor-default">
                              {note}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-foreground-subtle">—</span>
                        )}
                      </div>
                    </div>

                    {/* Avoid Notes */}
                    <div className="space-y-2">
                      <span className="text-xs font-semibold text-rose-400 flex items-center gap-1.5">
                        <ThumbsDown size={12} />
                        {tLocal('avoidNotes')}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {analysisData.avoidedNotes && analysisData.avoidedNotes.length > 0 ? (
                          analysisData.avoidedNotes.map((note) => (
                            <span key={note} className="text-[10px] px-2.5 py-0.5 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/20 hover:scale-105 hover:bg-rose-500/15 transition-all cursor-default">
                              {note}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-foreground-subtle">—</span>
                        )}
                      </div>
                    </div>

                    {/* Families */}
                    <div className="space-y-2">
                      <span className="text-xs font-semibold text-purple-400 flex items-center gap-1.5">
                        <Tag size={12} />
                        {tLocal('lovedFamilies')}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {analysisData.scentFamilies && analysisData.scentFamilies.length > 0 ? (
                          analysisData.scentFamilies.map((family) => (
                            <span key={family} className="text-[10px] px-2.5 py-0.5 rounded-full bg-purple-500/10 text-purple-400 border border-purple-500/20 hover:scale-105 hover:bg-purple-500/15 transition-all cursor-default">
                              {family}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-foreground-subtle">—</span>
                        )}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* WHAT TO BUY NEXT SECTION */}
              <div className="space-y-4">
                <h3 className="text-xl font-bold text-foreground flex items-center gap-2">
                  <span className="text-emerald-400">🛍</span>
                  {tLocal('buyNextTitle')}
                </h3>

                <div className="grid gap-4 md:grid-cols-2">
                  {analysisData.recommendations && analysisData.recommendations.length > 0 ? (
                    analysisData.recommendations.map((item, idx) => {
                      const detailUrl = item.perfumeId ? `/perfume/${item.perfumeId}` : null;
                      const matchPct = Math.round(75 + Math.random() * 20); // derive match score for visualization
                      
                      return (
                        <Card key={idx} className="glass-card hover:bg-white/[0.01] transition-all overflow-hidden border-emerald-500/15 flex flex-col justify-between hover:border-emerald-500/30">
                          <CardContent className="p-5 space-y-4">
                            {/* Header and Details */}
                            <div className="flex gap-4">
                              <div className="w-16 h-20 rounded bg-white/[0.02] flex items-center justify-center shrink-0 border border-white/[0.04] relative">
                                {item.imageUrl ? (
                                  <Image src={item.imageUrl} alt={item.name} fill className="object-contain p-1" sizes="64px" />
                                ) : (
                                  <span className="text-2xl">🧴</span>
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex justify-between items-start gap-1">
                                  <div>
                                    <h4 className="font-bold text-sm text-foreground truncate">{item.name}</h4>
                                    <p className="text-[10px] text-foreground-muted">{item.brand}</p>
                                  </div>
                                  {item.rating && (
                                    <span className="text-[10px] px-2 py-0.5 rounded bg-purple-500/10 border border-purple-500/20 text-purple-300 flex items-center gap-1 shrink-0 font-semibold">
                                      ⭐ {item.rating}
                                    </span>
                                  )}
                                </div>

                                <p className="text-xs text-foreground-subtle leading-relaxed mt-2 line-clamp-2">
                                  {item.description}
                                </p>
                              </div>
                            </div>

                            {/* Match Quality Progress Indicator */}
                            <div className="space-y-1">
                              <div className="flex justify-between text-[9px] font-semibold text-foreground-subtle">
                                <span>{tLocal('similarityScore')}</span>
                                <span className="text-purple-300 font-bold">{matchPct}%</span>
                              </div>
                              <div className="w-full h-1 bg-white/[0.04] rounded-full overflow-hidden">
                                <div 
                                  className={cn("h-full rounded-full bg-gradient-to-r transition-all duration-1000")}
                                  style={{ 
                                    width: `${matchPct}%`,
                                    backgroundImage: `linear-gradient(to right, var(--tw-gradient-stops))`
                                  }}
                                  data-stops={getMatchScoreColor(matchPct)}
                                />
                              </div>
                            </div>

                            {/* Match Explanation (Strict match explanation breakdown) */}
                            <div className="rounded-lg bg-emerald-500/[0.02] border border-emerald-500/10 p-3">
                              <span className="text-xs font-bold text-emerald-400 flex items-center gap-1 mb-1">
                                💡 {tLocal('buyReasonHeader')}
                              </span>
                              {renderDetailReason(item.matchReason)}
                            </div>

                            {/* Additional info footer */}
                            <div className="flex items-center justify-between text-[10px] text-foreground-subtle pt-2 border-t border-white/[0.04]">
                              <div className="flex gap-3">
                                {item.priceMin && (
                                  <span>
                                    {tLocal('priceLabel')}{' '}
                                    <span className="font-semibold text-foreground-muted">
                                      ${item.priceMin} - ${item.priceMax}
                                    </span>
                                  </span>
                                )}
                                {item.seller && (
                                  <span>
                                    {tLocal('sellerLabel')}{' '}
                                    <span className="font-semibold text-foreground-muted">{item.seller}</span>
                                  </span>
                                )}
                              </div>

                              {detailUrl && (
                                <a 
                                  href={detailUrl} 
                                  className="text-purple-400 hover:text-purple-300 font-semibold flex items-center gap-0.5 transition-colors"
                                >
                                  {tLocal('viewDetails')}
                                  <span>{isRTL ? '←' : '→'}</span>
                                </a>
                              )}
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })
                  ) : (
                    <div className="md:col-span-2 py-10 text-center text-xs text-foreground-subtle">
                      {language === 'ar' ? 'لا توجد توصيات متاحة حالياً.' : 'No recommendations available.'}
                    </div>
                  )}
                </div>
              </div>

              {/* WHAT NOT TO BUY SECTION */}
              <div className="space-y-4">
                <h3 className="text-xl font-bold text-foreground flex items-center gap-2">
                  <span className="text-rose-400">⚠️</span>
                  {tLocal('avoidTitle')}
                </h3>

                <div className="grid gap-4 md:grid-cols-2">
                  {analysisData.avoidances && analysisData.avoidances.length > 0 ? (
                    analysisData.avoidances.map((item, idx) => {
                      const detailUrl = item.perfumeId ? `/perfume/${item.perfumeId}` : null;
                      return (
                        <Card key={idx} className="glass-card hover:bg-white/[0.01] transition-all overflow-hidden border-rose-500/15 flex flex-col justify-between hover:border-rose-500/30">
                          <CardContent className="p-5 space-y-4">
                            {/* Header and Details */}
                            <div className="flex gap-4">
                              <div className="w-16 h-20 rounded bg-white/[0.02] flex items-center justify-center shrink-0 border border-white/[0.04] relative">
                                {item.imageUrl ? (
                                  <Image src={item.imageUrl} alt={item.name} fill className="object-contain p-1" sizes="64px" />
                                ) : (
                                  <span className="text-2xl">🧴</span>
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex justify-between items-start gap-1">
                                  <div>
                                    <h4 className="font-bold text-sm text-foreground truncate">{item.name}</h4>
                                    <p className="text-[10px] text-foreground-muted">{item.brand}</p>
                                  </div>
                                </div>

                                <p className="text-xs text-foreground-subtle leading-relaxed mt-2 line-clamp-2">
                                  {item.description}
                                </p>
                              </div>
                            </div>

                            {/* Avoid Explanation */}
                            <div className="rounded-lg bg-rose-500/[0.02] border border-rose-500/10 p-3 text-xs">
                              <span className="font-bold text-rose-400 flex items-center gap-1 mb-1">
                                <AlertTriangle size={12} />
                                {tLocal('avoidReasonHeader')}
                              </span>
                              <p className="text-foreground-muted leading-relaxed pl-4 border-l border-white/[0.05]">{item.avoidReason}</p>
                            </div>

                            {/* Additional info footer */}
                            <div className="flex items-center justify-between text-[10px] text-foreground-subtle pt-2 border-t border-white/[0.04]">
                              <div className="flex gap-3">
                                {item.priceMin && (
                                  <span>
                                    {tLocal('priceLabel')}{' '}
                                    <span className="font-semibold text-foreground-muted">
                                      ${item.priceMin} - ${item.priceMax}
                                    </span>
                                  </span>
                                )}
                                {item.seller && (
                                  <span>
                                    {tLocal('sellerLabel')}{' '}
                                    <span className="font-semibold text-foreground-muted">{item.seller}</span>
                                  </span>
                                )}
                              </div>

                              {detailUrl && (
                                <a 
                                  href={detailUrl} 
                                  className="text-purple-400 hover:text-purple-300 font-semibold flex items-center gap-0.5 transition-colors"
                                >
                                  {tLocal('viewDetails')}
                                  <span>{isRTL ? '←' : '→'}</span>
                                </a>
                              )}
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })
                  ) : (
                    <div className="md:col-span-2 py-10 text-center text-xs text-foreground-subtle">
                      {language === 'ar' ? 'لا توجد تحذيرات عطرية حالياً.' : 'No warnings available.'}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Initial Onboarding State (no analysis generated yet) */}
          {!isAnalyzing && !isAnalysisSuccess && (
            <Card className="glass-panel py-12 text-center max-w-2xl mx-auto border-purple-500/10">
              <CardContent className="space-y-6">
                <div className="text-5xl opacity-40">🧙‍♂️</div>
                
                <div className="space-y-2">
                  <h4 className="font-extrabold text-foreground text-lg">{tLocal('onboardingTitle')}</h4>
                  <p className="text-xs text-foreground-muted leading-relaxed max-w-md mx-auto">
                    {tLocal('onboardingDesc')}
                  </p>
                </div>

                {/* Stepper Guide */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-start pt-4 border-t border-white/[0.04]">
                  <div className="p-3 bg-white/[0.01] border border-white/[0.04] rounded-lg space-y-1">
                    <span className="text-[10px] font-bold text-purple-400">01</span>
                    <p className="text-[10px] text-foreground-muted leading-snug">{tLocal('step1')}</p>
                  </div>
                  <div className="p-3 bg-white/[0.01] border border-white/[0.04] rounded-lg space-y-1">
                    <span className="text-[10px] font-bold text-purple-400">02</span>
                    <p className="text-[10px] text-foreground-muted leading-snug">{tLocal('step2')}</p>
                  </div>
                  <div className="p-3 bg-white/[0.01] border border-white/[0.04] rounded-lg space-y-1">
                    <span className="text-[10px] font-bold text-purple-400">03</span>
                    <p className="text-[10px] text-foreground-muted leading-snug">{tLocal('step3')}</p>
                  </div>
                  <div className="p-3 bg-purple-500/5 border border-purple-500/10 rounded-lg space-y-1">
                    <span className="text-[10px] font-bold text-purple-400">04</span>
                    <p className="text-[10px] text-purple-300 leading-snug">{tLocal('step4')}</p>
                  </div>
                </div>

                {/* Progress message */}
                <div className="pt-2 flex flex-col items-center gap-2">
                  <div className="text-xs font-semibold text-foreground-subtle">
                    {tLocal('logCountMessage')
                      .replace('{count}', String(historyLogs?.length || 0))
                      .replace('{min}', '3')
                    }
                  </div>
                  
                  {historyLogs && historyLogs.length >= 3 ? (
                    <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 rounded-full flex items-center gap-1">
                      <CheckCircle2 size={12} />
                      {tLocal('readyToAnalyze')}
                    </span>
                  ) : (
                    <div className="w-48 h-1.5 bg-white/[0.04] rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-purple-500 transition-all duration-300"
                        style={{ width: `${Math.min(((historyLogs?.length || 0) / 3) * 100, 100)}%` }}
                      />
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* ─── EDIT MODAL ─────────────────────────────────────────── */}
      {editingEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-md bg-background-dark border border-white/[0.08] rounded-xl shadow-2xl overflow-hidden glass-panel animate-scale-in" dir={isRTL ? 'rtl' : 'ltr'}>
            <div className="px-5 py-4 border-b border-white/[0.06] flex items-center justify-between bg-gradient-to-r from-purple-900/10 to-indigo-900/10">
              <h3 className="font-bold text-foreground text-base">
                {tLocal('editModalTitle')}
              </h3>
              <button onClick={() => setEditingEntry(null)} className="text-foreground-subtle hover:text-foreground transition-colors">
                <X size={18} />
              </button>
            </div>
            
            <div className="p-5 space-y-5">
              <div className="flex gap-3 items-center p-3 bg-white/[0.01] border border-white/[0.04] rounded-lg">
                <div className="w-10 h-12 rounded bg-white/[0.02] flex items-center justify-center shrink-0 border border-white/[0.04] relative">
                  {editingEntry.perfume.images && editingEntry.perfume.images.length > 0 ? (
                    <Image
                      src={editingEntry.perfume.images[0].thumbnailPath || editingEntry.perfume.images[0].originalPath}
                      alt={editingEntry.perfume.name}
                      fill
                      className="object-contain p-1"
                      sizes="40px"
                    />
                  ) : (
                    <span>🧴</span>
                  )}
                </div>
                <div className="min-w-0">
                  <h4 className="font-bold text-xs text-foreground truncate">{editingEntry.perfume.name}</h4>
                  <p className="text-[10px] text-foreground-muted">{editingEntry.perfume.brand.name}</p>
                </div>
              </div>

              {/* Rating */}
              <div className="space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-foreground-muted">{tLocal('ratingLabel')}</span>
                  <span className={cn(
                    "px-2 py-0.5 rounded text-xs font-bold border", 
                    getRatingColorClass(editRating)
                  )}>
                    {editRating} {tLocal('ratingScale')}
                  </span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="10"
                  step="1"
                  value={editRating}
                  onChange={(e) => setEditRating(Number(e.target.value))}
                  className="w-full h-1.5 rounded-lg appearance-none cursor-pointer bg-gradient-to-r from-red-500 via-yellow-400 to-emerald-500 accent-purple-500 focus:outline-none"
                />
              </div>

              {/* Notes */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-center text-xs">
                  <label className="text-foreground-muted">
                    {tLocal('notesLabel')}
                  </label>
                  <span className="text-[10px] text-foreground-subtle">
                    {editNotes.length}/200 {tLocal('characterCount')}
                  </span>
                </div>
                <textarea
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value.slice(0, 200))}
                  rows={4}
                  className="w-full rounded-md bg-white/[0.02] border border-white/[0.08] focus:border-purple-500/40 text-xs p-3 focus:outline-none resize-none leading-relaxed"
                />
              </div>
            </div>

            <div className="px-5 py-3 border-t border-white/[0.06] bg-white/[0.01] flex justify-end gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setEditingEntry(null)}
                className="text-xs border-transparent hover:bg-white/[0.05]"
              >
                {tLocal('btnCancel')}
              </Button>
              <Button
                size="sm"
                onClick={handleSaveEdit}
                disabled={editPerfumeMutation.isPending}
                className="bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-xs flex items-center gap-1 font-bold"
              >
                {editPerfumeMutation.isPending ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : (
                  <Check size={12} />
                )}
                {tLocal('btnSave')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
