export type EventTier = 'mega_sale' | 'festival' | 'special_deal' | 'flash_sale';

export type FlashSubGroup = 'recurring' | 'double_day' | 'special';

export interface EventScheduleRule {
  kind: 'fixed_range' | 'manual_only' | 'weekday' | 'monthly_day' | 'monthly_last_day';
  startMonth?: number; // 1-12
  startDay?: number;   // 1-31
  endMonth?: number;   // 1-12
  endDay?: number;     // 1-31
  weekday?: number;    // 0=Sun..6=Sat
  dayOfMonth?: number;
}

export interface EventThemeStyle {
  accent: string;
  glow: string;
  border: string;
  badgeBg: string;
  badgeText: string;
}

export interface EventThemeDef {
  id: string;
  tier: EventTier;
  subGroup?: FlashSubGroup;
  name: string;
  dateLabel: string;
  topic: string;
  durationNote?: string;
  manualOnly?: boolean;
  defaultDisabled?: boolean;
  schedule: EventScheduleRule;
  style: EventThemeStyle;
}

export interface LauncherThemeSettings {
  mode: 'auto' | 'manual' | 'off';
  manual_theme_id: string | null;
  manual_flash_sale_id: string | null;
  disabled_event_ids: string[];
  auto_sale_enabled?: boolean;
  last_auto_sale_event_key?: string | null;
  last_auto_sale_applied_at?: string | null;
  event_banners?: Record<string, string>;
}

export interface ResolvedEventTheme {
  primaryTheme: EventThemeDef | null;
  primaryBannerUrl?: string | null;
  secondaryEvents: EventThemeDef[];
  activeFlashSale: EventThemeDef | null;
  mode: 'auto' | 'manual' | 'off';
}

const makeStyle = (accent: string, badgeText = '#09090B'): EventThemeStyle => ({
  accent,
  glow: `${accent}26`,
  border: `${accent}55`,
  badgeBg: accent,
  badgeText,
});

export const EVENT_THEMES: EventThemeDef[] = [
  // ============================================================================
  // I. MEGA SALE
  // ============================================================================
  {
    id: 'mega_new_year',
    tier: 'mega_sale',
    name: 'New Year Mega Sale',
    dateLabel: '01/01',
    topic: 'Đón năm mới',
    schedule: { kind: 'fixed_range', startMonth: 1, startDay: 1, endMonth: 1, endDay: 1 },
    style: makeStyle('#F59E0B'),
  },
  {
    id: 'mega_lunar_new_year',
    tier: 'mega_sale',
    name: 'Lunar New Year Mega Sale',
    dateLabel: 'Thủ công (Âm lịch)',
    topic: 'Tết Nguyên Đán',
    manualOnly: true,
    schedule: { kind: 'manual_only' },
    style: makeStyle('#EF4444', '#FFFFFF'),
  },
  {
    id: 'mega_valentine',
    tier: 'mega_sale',
    name: "Valentine's Mega Sale",
    dateLabel: '14/02',
    topic: 'Lễ Tình nhân',
    schedule: { kind: 'fixed_range', startMonth: 2, startDay: 14, endMonth: 2, endDay: 14 },
    style: makeStyle('#EC4899', '#FFFFFF'),
  },
  {
    id: 'mega_spring',
    tier: 'mega_sale',
    name: 'Spring Gaming Mega Sale',
    dateLabel: '18–25/03',
    topic: 'Mùa Xuân',
    schedule: { kind: 'fixed_range', startMonth: 3, startDay: 18, endMonth: 3, endDay: 25 },
    style: makeStyle('#10B981'),
  },
  {
    id: 'mega_liberation',
    tier: 'mega_sale',
    name: 'Liberation & Freedom Sale',
    dateLabel: '30/04–03/05',
    topic: '30/04 & 01/05',
    schedule: { kind: 'fixed_range', startMonth: 4, startDay: 30, endMonth: 5, endDay: 3 },
    style: makeStyle('#DC2626', '#FFFFFF'),
  },
  {
    id: 'mega_summer',
    tier: 'mega_sale',
    name: 'Summer Mega Sale',
    dateLabel: '24/06–08/07',
    topic: 'Đại tiệc Mùa Hè',
    schedule: { kind: 'fixed_range', startMonth: 6, startDay: 24, endMonth: 7, endDay: 8 },
    style: makeStyle('#0EA5E9'),
  },
  {
    id: 'mega_national_day',
    tier: 'mega_sale',
    name: 'Vietnam National Day Sale',
    dateLabel: '02/09',
    topic: 'Quốc khánh 2/9',
    schedule: { kind: 'fixed_range', startMonth: 9, startDay: 2, endMonth: 9, endDay: 2 },
    style: makeStyle('#EF4444', '#FFFFFF'),
  },
  {
    id: 'mega_halloween',
    tier: 'mega_sale',
    name: 'Halloween Mega Sale',
    dateLabel: '31/10',
    topic: 'Lễ hội Ma quái',
    schedule: { kind: 'fixed_range', startMonth: 10, startDay: 31, endMonth: 10, endDay: 31 },
    style: makeStyle('#F97316'),
  },
  {
    id: 'mega_singles_day',
    tier: 'mega_sale',
    name: "Singles' Day Mega Sale",
    dateLabel: '11/11',
    topic: 'Ngày Độc thân 11.11',
    schedule: { kind: 'fixed_range', startMonth: 11, startDay: 11, endMonth: 11, endDay: 11 },
    style: makeStyle('#8B5CF6', '#FFFFFF'),
  },
  {
    id: 'mega_black_friday',
    tier: 'mega_sale',
    name: 'Black Friday & Cyber Monday',
    dateLabel: '26–29/11',
    topic: 'Siêu sale cuối năm',
    schedule: { kind: 'fixed_range', startMonth: 11, startDay: 26, endMonth: 11, endDay: 29 },
    style: makeStyle('#EAB308'),
  },
  {
    id: 'mega_christmas',
    tier: 'mega_sale',
    name: 'Christmas Mega Sale',
    dateLabel: '17–26/12',
    topic: 'Giáng sinh An lành',
    schedule: { kind: 'fixed_range', startMonth: 12, startDay: 17, endMonth: 12, endDay: 26 },
    style: makeStyle('#22C55E'),
  },
  {
    id: 'mega_year_end',
    tier: 'mega_sale',
    name: 'Year-End Mega Sale',
    dateLabel: '31/12',
    topic: 'Khép lại năm cũ',
    schedule: { kind: 'fixed_range', startMonth: 12, startDay: 31, endMonth: 12, endDay: 31 },
    style: makeStyle('#38BDF8'),
  },

  // ============================================================================
  // II. FESTIVAL
  // ============================================================================
  {
    id: 'fest_womens_day',
    tier: 'festival',
    name: "Women's Day Festival",
    dateLabel: '08/03',
    topic: 'Quốc tế Phụ nữ',
    schedule: { kind: 'fixed_range', startMonth: 3, startDay: 8, endMonth: 3, endDay: 8 },
    style: makeStyle('#F472B6'),
  },
  {
    id: 'fest_spring_equinox',
    tier: 'festival',
    name: 'Spring Equinox Festival',
    dateLabel: '20/03',
    topic: 'Xuân phân',
    schedule: { kind: 'fixed_range', startMonth: 3, startDay: 20, endMonth: 3, endDay: 20 },
    style: makeStyle('#34D399'),
  },
  {
    id: 'fest_easter',
    tier: 'festival',
    name: 'Easter Festival',
    dateLabel: '28/03',
    topic: 'Phục Sinh',
    schedule: { kind: 'fixed_range', startMonth: 3, startDay: 28, endMonth: 3, endDay: 28 },
    style: makeStyle('#A78BFA'),
  },
  {
    id: 'fest_hung_kings',
    tier: 'festival',
    name: 'Giỗ tổ Hùng Vương',
    dateLabel: 'Thủ công (Âm lịch)',
    topic: 'Giỗ tổ Hùng Vương',
    manualOnly: true,
    schedule: { kind: 'manual_only' },
    style: makeStyle('#F59E0B'),
  },
  {
    id: 'fest_april_fools',
    tier: 'festival',
    name: "April Fools' Festival",
    dateLabel: '01/04',
    topic: 'Cá tháng Tư',
    schedule: { kind: 'fixed_range', startMonth: 4, startDay: 1, endMonth: 4, endDay: 1 },
    style: makeStyle('#FB923C'),
  },
  {
    id: 'fest_earth_day',
    tier: 'festival',
    name: 'Earth Day Festival',
    dateLabel: '22/04',
    topic: 'Ngày Trái Đất',
    schedule: { kind: 'fixed_range', startMonth: 4, startDay: 22, endMonth: 4, endDay: 22 },
    style: makeStyle('#22C55E'),
  },
  {
    id: 'fest_workers_day',
    tier: 'festival',
    name: "Workers' Day Festival",
    dateLabel: '01/05',
    topic: 'Quốc tế Lao động',
    schedule: { kind: 'fixed_range', startMonth: 5, startDay: 1, endMonth: 5, endDay: 1 },
    style: makeStyle('#F87171'),
  },
  {
    id: 'fest_childrens_day',
    tier: 'festival',
    name: "Children's Day Festival",
    dateLabel: '01/06',
    topic: 'Quốc tế Thiếu nhi',
    schedule: { kind: 'fixed_range', startMonth: 6, startDay: 1, endMonth: 6, endDay: 1 },
    style: makeStyle('#38BDF8'),
  },
  {
    id: 'fest_fathers_day',
    tier: 'festival',
    name: "Father's Day Festival",
    dateLabel: '20/06',
    topic: 'Ngày của Cha',
    schedule: { kind: 'fixed_range', startMonth: 6, startDay: 20, endMonth: 6, endDay: 20 },
    style: makeStyle('#60A5FA'),
  },
  {
    id: 'fest_summer_solstice',
    tier: 'festival',
    name: 'Summer Solstice Festival',
    dateLabel: '21/06',
    topic: 'Hạ chí',
    schedule: { kind: 'fixed_range', startMonth: 6, startDay: 21, endMonth: 6, endDay: 21 },
    style: makeStyle('#FBBF24'),
  },
  {
    id: 'fest_vn_family_day',
    tier: 'festival',
    name: 'Vietnamese Family Day',
    dateLabel: '28/06',
    topic: 'Ngày Gia đình Việt Nam',
    schedule: { kind: 'fixed_range', startMonth: 6, startDay: 28, endMonth: 6, endDay: 28 },
    style: makeStyle('#FB7185'),
  },
  {
    id: 'fest_gaming_community',
    tier: 'festival',
    name: 'Gaming Community Festival',
    dateLabel: '12/09',
    topic: 'Cộng đồng game thủ',
    schedule: { kind: 'fixed_range', startMonth: 9, startDay: 12, endMonth: 9, endDay: 12 },
    style: makeStyle('#818CF8'),
  },
  {
    id: 'fest_autumn_equinox',
    tier: 'festival',
    name: 'Autumn Equinox Festival',
    dateLabel: '23/09',
    topic: 'Thu phân',
    schedule: { kind: 'fixed_range', startMonth: 9, startDay: 23, endMonth: 9, endDay: 23 },
    style: makeStyle('#F59E0B'),
  },
  {
    id: 'fest_vn_womens_day',
    tier: 'festival',
    name: "Vietnamese Women's Day Festival",
    dateLabel: '20/10',
    topic: 'Phụ nữ Việt Nam',
    schedule: { kind: 'fixed_range', startMonth: 10, startDay: 20, endMonth: 10, endDay: 20 },
    style: makeStyle('#EC4899', '#FFFFFF'),
  },
  {
    id: 'fest_halloween',
    tier: 'festival',
    name: 'Halloween Festival',
    dateLabel: '31/10',
    topic: 'Halloween (Chủ đề phụ)',
    schedule: { kind: 'fixed_range', startMonth: 10, startDay: 31, endMonth: 10, endDay: 31 },
    style: makeStyle('#FB923C'),
  },
  {
    id: 'fest_teachers_day',
    tier: 'festival',
    name: "Vietnamese Teachers' Day Festival",
    dateLabel: '20/11',
    topic: 'Nhà giáo Việt Nam',
    schedule: { kind: 'fixed_range', startMonth: 11, startDay: 20, endMonth: 11, endDay: 20 },
    style: makeStyle('#38BDF8'),
  },
  {
    id: 'fest_vn_culture',
    tier: 'festival',
    name: 'Vietnam Culture Festival',
    dateLabel: '24/11',
    topic: 'Văn hóa Việt Nam',
    schedule: { kind: 'fixed_range', startMonth: 11, startDay: 24, endMonth: 11, endDay: 24 },
    style: makeStyle('#FBBF24'),
  },
  {
    id: 'fest_christmas',
    tier: 'festival',
    name: 'Christmas Festival',
    dateLabel: '24–25/12',
    topic: 'Giáng sinh',
    schedule: { kind: 'fixed_range', startMonth: 12, startDay: 24, endMonth: 12, endDay: 25 },
    style: makeStyle('#4ADE80'),
  },

  // ============================================================================
  // III. SPECIAL DEAL
  // ============================================================================
  {
    id: 'special_logic_day',
    tier: 'special_deal',
    name: 'World Logic Day',
    dateLabel: '14/01',
    topic: 'Puzzle & Strategy Games',
    schedule: { kind: 'fixed_range', startMonth: 1, startDay: 14, endMonth: 1, endDay: 14 },
    style: makeStyle('#60A5FA'),
  },
  {
    id: 'special_hugging_day',
    tier: 'special_deal',
    name: 'International Hugging Day',
    dateLabel: '21/01',
    topic: 'Co-op Games',
    schedule: { kind: 'fixed_range', startMonth: 1, startDay: 21, endMonth: 1, endDay: 21 },
    style: makeStyle('#F472B6'),
  },
  {
    id: 'special_safer_internet',
    tier: 'special_deal',
    name: 'Safer Internet Day',
    dateLabel: '11/02',
    topic: 'Community Appreciation',
    schedule: { kind: 'fixed_range', startMonth: 2, startDay: 11, endMonth: 2, endDay: 11 },
    style: makeStyle('#38BDF8'),
  },
  {
    id: 'special_wildlife_day',
    tier: 'special_deal',
    name: 'World Wildlife Day',
    dateLabel: '03/03',
    topic: 'Nature & Survival Games',
    schedule: { kind: 'fixed_range', startMonth: 3, startDay: 3, endMonth: 3, endDay: 3 },
    style: makeStyle('#34D399'),
  },
  {
    id: 'special_pi_day',
    tier: 'special_deal',
    name: 'Pi Day',
    dateLabel: '14/03',
    topic: 'Puzzle & Simulation Games',
    schedule: { kind: 'fixed_range', startMonth: 3, startDay: 14, endMonth: 3, endDay: 14 },
    style: makeStyle('#818CF8'),
  },
  {
    id: 'special_backup_day',
    tier: 'special_deal',
    name: 'World Backup Day',
    dateLabel: '30/03',
    topic: 'Technology-themed Deal',
    schedule: { kind: 'fixed_range', startMonth: 3, startDay: 30, endMonth: 3, endDay: 30 },
    style: makeStyle('#2DD4BF'),
  },
  {
    id: 'special_star_wars',
    tier: 'special_deal',
    name: 'Star Wars Day',
    dateLabel: '04/05',
    topic: 'Sci-fi Games',
    schedule: { kind: 'fixed_range', startMonth: 5, startDay: 4, endMonth: 5, endDay: 4 },
    style: makeStyle('#FACC15'),
  },
  {
    id: 'special_families_day',
    tier: 'special_deal',
    name: 'International Day of Families',
    dateLabel: '15/05',
    topic: 'Family & Co-op Games',
    schedule: { kind: 'fixed_range', startMonth: 5, startDay: 15, endMonth: 5, endDay: 15 },
    style: makeStyle('#FB7185'),
  },
  {
    id: 'special_environment_day',
    tier: 'special_deal',
    name: 'World Environment Day',
    dateLabel: '05/06',
    topic: 'Nature Games',
    schedule: { kind: 'fixed_range', startMonth: 6, startDay: 5, endMonth: 6, endDay: 5 },
    style: makeStyle('#22C55E'),
  },
  {
    id: 'special_chocolate_day',
    tier: 'special_deal',
    name: 'World Chocolate Day',
    dateLabel: '07/07',
    topic: 'Casual Games',
    schedule: { kind: 'fixed_range', startMonth: 7, startDay: 7, endMonth: 7, endDay: 7 },
    style: makeStyle('#D97706', '#FFFFFF'),
  },
  {
    id: 'special_friendship_day',
    tier: 'special_deal',
    name: 'International Friendship Day',
    dateLabel: '30/07',
    topic: 'Multiplayer Games',
    schedule: { kind: 'fixed_range', startMonth: 7, startDay: 30, endMonth: 7, endDay: 30 },
    style: makeStyle('#38BDF8'),
  },
  {
    id: 'special_cat_day',
    tier: 'special_deal',
    name: 'International Cat Day',
    dateLabel: '08/08',
    topic: 'Cat-themed Games',
    schedule: { kind: 'fixed_range', startMonth: 8, startDay: 8, endMonth: 8, endDay: 8 },
    style: makeStyle('#FBBF24'),
  },
  {
    id: 'special_photography_day',
    tier: 'special_deal',
    name: 'World Photography Day',
    dateLabel: '19/08',
    topic: 'Visual & Adventure Games',
    schedule: { kind: 'fixed_range', startMonth: 8, startDay: 19, endMonth: 8, endDay: 19 },
    style: makeStyle('#A78BFA'),
  },
  {
    id: 'special_literacy_day',
    tier: 'special_deal',
    name: 'International Literacy Day',
    dateLabel: '08/09',
    topic: 'Story-driven Games',
    schedule: { kind: 'fixed_range', startMonth: 9, startDay: 8, endMonth: 9, endDay: 8 },
    style: makeStyle('#94A3B8'),
  },
  {
    id: 'special_programmers_day',
    tier: 'special_deal',
    name: "Programmer's Day",
    dateLabel: '13/09',
    topic: 'Indie & Programming-themed Games',
    schedule: { kind: 'fixed_range', startMonth: 9, startDay: 13, endMonth: 9, endDay: 13 },
    style: makeStyle('#10B981'),
  },
  {
    id: 'special_tourism_day',
    tier: 'special_deal',
    name: 'World Tourism Day',
    dateLabel: '27/09',
    topic: 'Exploration Games',
    schedule: { kind: 'fixed_range', startMonth: 9, startDay: 27, endMonth: 9, endDay: 27 },
    style: makeStyle('#06B6D4'),
  },
  {
    id: 'special_coffee_day',
    tier: 'special_deal',
    name: 'International Coffee Day',
    dateLabel: '01/10',
    topic: 'Cozy Games',
    schedule: { kind: 'fixed_range', startMonth: 10, startDay: 1, endMonth: 10, endDay: 1 },
    style: makeStyle('#B45309', '#FFFFFF'),
  },
  {
    id: 'special_animal_day',
    tier: 'special_deal',
    name: 'World Animal Day',
    dateLabel: '04/10',
    topic: 'Animal-themed Games',
    schedule: { kind: 'fixed_range', startMonth: 10, startDay: 4, endMonth: 10, endDay: 4 },
    style: makeStyle('#4ADE80'),
  },
  {
    id: 'special_food_day',
    tier: 'special_deal',
    name: 'World Food Day',
    dateLabel: '16/10',
    topic: 'Cooking & Simulation Games',
    schedule: { kind: 'fixed_range', startMonth: 10, startDay: 16, endMonth: 10, endDay: 16 },
    style: makeStyle('#FB923C'),
  },
  {
    id: 'special_december_deal',
    tier: 'special_deal',
    name: 'December Special Deal',
    dateLabel: '01/12',
    topic: 'Monthly Featured Games',
    schedule: { kind: 'fixed_range', startMonth: 12, startDay: 1, endMonth: 12, endDay: 1 },
    style: makeStyle('#38BDF8'),
  },
  {
    id: 'special_human_rights',
    tier: 'special_deal',
    name: 'Human Rights Day',
    dateLabel: '10/12',
    topic: 'Không cần tổ chức thương mại',
    defaultDisabled: true,
    schedule: { kind: 'fixed_range', startMonth: 12, startDay: 10, endMonth: 12, endDay: 10 },
    style: makeStyle('#71717A', '#FFFFFF'),
  },

  // ============================================================================
  // IV. FLASH SALE (Promo strip only — never overrides launcher theme)
  // ============================================================================
  // A. Flash Sale định kỳ
  {
    id: 'flash_friday_night',
    tier: 'flash_sale',
    subGroup: 'recurring',
    name: 'Friday Night Deal',
    dateLabel: 'Thứ Sáu',
    topic: 'Deal tối thứ Sáu',
    durationNote: '6 giờ',
    schedule: { kind: 'weekday', weekday: 5 },
    style: makeStyle('#F97316'),
  },
  {
    id: 'flash_weekend',
    tier: 'flash_sale',
    subGroup: 'recurring',
    name: 'Weekend Flash Sale',
    dateLabel: 'Thứ Bảy',
    topic: 'Flash Sale cuối tuần',
    durationNote: '24 giờ',
    schedule: { kind: 'weekday', weekday: 6 },
    style: makeStyle('#F59E0B'),
  },
  {
    id: 'flash_mid_month',
    tier: 'flash_sale',
    subGroup: 'recurring',
    name: 'Mid-Month Flash Sale',
    dateLabel: 'Ngày 15 hằng tháng',
    topic: 'Ưu đãi giữa tháng',
    durationNote: '12 giờ',
    schedule: { kind: 'monthly_day', dayOfMonth: 15 },
    style: makeStyle('#EAB308'),
  },
  {
    id: 'flash_last_chance',
    tier: 'flash_sale',
    subGroup: 'recurring',
    name: 'Monthly Last Chance',
    dateLabel: 'Ngày cuối tháng',
    topic: 'Cơ hội cuối tháng',
    durationNote: '24 giờ',
    schedule: { kind: 'monthly_last_day' },
    style: makeStyle('#EF4444', '#FFFFFF'),
  },
  {
    id: 'flash_first_day',
    tier: 'flash_sale',
    subGroup: 'recurring',
    name: 'First Day Deal',
    dateLabel: 'Ngày đầu tháng',
    topic: 'Mở đầu tháng mới',
    durationNote: '12 giờ',
    schedule: { kind: 'monthly_day', dayOfMonth: 1 },
    style: makeStyle('#38BDF8'),
  },

  // B. Flash Sale ngày đôi (đã loại 1.1, 2.2, 11.11)
  ...[3, 4, 5, 6, 7, 8, 9, 10, 12].map((m): EventThemeDef => ({
    id: `flash_${m}_${m}`,
    tier: 'flash_sale',
    subGroup: 'double_day',
    name: `${m}.${m} Flash Sale`,
    dateLabel: `${String(m).padStart(2, '0')}/${String(m).padStart(2, '0')}`,
    topic: `Ngày đôi ${m}.${m}`,
    durationNote: '24 giờ',
    schedule: { kind: 'fixed_range', startMonth: m, startDay: m, endMonth: m, endDay: m },
    style: makeStyle('#F97316'),
  })),

  // C. Flash Sale đặc biệt (Manual)
  {
    id: 'flash_happy_hour',
    tier: 'flash_sale',
    subGroup: 'special',
    name: 'Happy Hour',
    dateLabel: 'Thủ công',
    topic: 'Deal trong khung giờ',
    durationNote: '1–3 giờ',
    manualOnly: true,
    schedule: { kind: 'manual_only' },
    style: makeStyle('#FBBF24'),
  },
  {
    id: 'flash_midnight',
    tier: 'flash_sale',
    subGroup: 'special',
    name: 'Midnight Deal',
    dateLabel: '00:00–06:00',
    topic: 'Deal nửa đêm',
    durationNote: '6 giờ',
    manualOnly: true,
    schedule: { kind: 'manual_only' },
    style: makeStyle('#818CF8'),
  },
  {
    id: 'flash_mystery',
    tier: 'flash_sale',
    subGroup: 'special',
    name: 'Weekend Mystery Deal',
    dateLabel: 'Thủ công',
    topic: 'Game bí mật',
    durationNote: '24 giờ',
    manualOnly: true,
    schedule: { kind: 'manual_only' },
    style: makeStyle('#A855F7', '#FFFFFF'),
  },
  {
    id: 'flash_daily_featured',
    tier: 'flash_sale',
    subGroup: 'special',
    name: 'Daily Featured Game',
    dateLabel: 'Thủ công',
    topic: 'Game nổi bật mỗi ngày',
    durationNote: '24 giờ',
    manualOnly: true,
    schedule: { kind: 'manual_only' },
    style: makeStyle('#38BDF8'),
  },
  {
    id: 'flash_limited_time',
    tier: 'flash_sale',
    subGroup: 'special',
    name: 'Limited Time Deal',
    dateLabel: 'Thủ công',
    topic: 'Deal giới hạn thời gian',
    durationNote: '6–12 giờ',
    manualOnly: true,
    schedule: { kind: 'manual_only' },
    style: makeStyle('#FB7185'),
  },
  {
    id: 'flash_community_choice',
    tier: 'flash_sale',
    subGroup: 'special',
    name: 'Community Choice Deal',
    dateLabel: 'Thủ công',
    topic: 'Game do cộng đồng bình chọn',
    durationNote: '24 giờ',
    manualOnly: true,
    schedule: { kind: 'manual_only' },
    style: makeStyle('#22C55E'),
  },
  {
    id: 'flash_publisher_spotlight',
    tier: 'flash_sale',
    subGroup: 'special',
    name: 'Publisher Spotlight',
    dateLabel: 'Thủ công',
    topic: 'Tập trung vào một nhà phát hành',
    durationNote: '24–48 giờ',
    manualOnly: true,
    schedule: { kind: 'manual_only' },
    style: makeStyle('#EAB308'),
  },
];

function isRuleMatchingDate(rule: EventScheduleRule, now: Date): boolean {
  const month = now.getMonth() + 1;
  const day = now.getDate();
  const weekday = now.getDay();

  switch (rule.kind) {
    case 'manual_only':
      return false;
    case 'weekday':
      return rule.weekday === weekday;
    case 'monthly_day':
      return rule.dayOfMonth === day;
    case 'monthly_last_day': {
      const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      return day === lastDay;
    }
    case 'fixed_range': {
      const sm = rule.startMonth ?? 0;
      const sd = rule.startDay ?? 0;
      const em = rule.endMonth ?? sm;
      const ed = rule.endDay ?? sd;
      const curVal = month * 100 + day;
      const startVal = sm * 100 + sd;
      const endVal = em * 100 + ed;
      if (startVal <= endVal) {
        return curVal >= startVal && curVal <= endVal;
      }
      return curVal >= startVal || curVal <= endVal;
    }
    default:
      return false;
  }
}

export function resolveActiveLauncherTheme(
  settings: LauncherThemeSettings,
  now: Date = new Date()
): ResolvedEventTheme {
  if (settings.mode === 'off') {
    return {
      primaryTheme: null,
      primaryBannerUrl: null,
      secondaryEvents: [],
      activeFlashSale: null,
      mode: 'off',
    };
  }

  const banners = settings.event_banners || {};
  const disabled = new Set(settings.disabled_event_ids || []);

  if (settings.mode === 'manual') {
    const manualTheme =
      EVENT_THEMES.find(
        (e) => e.id === settings.manual_theme_id && e.tier !== 'flash_sale'
      ) || null;
    const manualFlash =
      EVENT_THEMES.find(
        (e) => e.id === settings.manual_flash_sale_id && e.tier === 'flash_sale'
      ) || null;
    return {
      primaryTheme: manualTheme,
      primaryBannerUrl: manualTheme ? banners[manualTheme.id]?.trim() || null : null,
      secondaryEvents: [],
      activeFlashSale: manualFlash,
      mode: 'manual',
    };
  }

  // Auto mode: match scheduled events that are not disabled
  const matching = EVENT_THEMES.filter(
    (e) => !e.manualOnly && !disabled.has(e.id) && isRuleMatchingDate(e.schedule, now)
  );

  const megas = matching.filter((e) => e.tier === 'mega_sale');
  const fests = matching.filter((e) => e.tier === 'festival');
  const specials = matching.filter((e) => e.tier === 'special_deal');
  const flashes = matching.filter((e) => e.tier === 'flash_sale');

  let primaryTheme: EventThemeDef | null = null;
  let secondaryEvents: EventThemeDef[] = [];

  if (megas.length > 0) {
    primaryTheme = megas[0];
    secondaryEvents = [...megas.slice(1), ...fests, ...specials];
  } else if (fests.length > 0) {
    primaryTheme = fests[0];
    secondaryEvents = [...fests.slice(1), ...specials];
  } else if (specials.length > 0) {
    primaryTheme = specials[0];
    secondaryEvents = specials.slice(1);
  }

  const activeFlashSale =
    (settings.manual_flash_sale_id
      ? EVENT_THEMES.find(
          (e) => e.id === settings.manual_flash_sale_id && e.tier === 'flash_sale'
        )
      : null) ||
    flashes[0] ||
    null;

  return {
    primaryTheme,
    primaryBannerUrl: primaryTheme ? banners[primaryTheme.id]?.trim() || null : null,
    secondaryEvents,
    activeFlashSale,
    mode: 'auto',
  };
}

export function applyLauncherThemeToDom(resolved: ResolvedEventTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const theme = resolved.primaryTheme;
  if (!theme) {
    root.style.removeProperty('--theme-accent');
    root.style.removeProperty('--theme-glow');
    root.style.removeProperty('--theme-border');
    root.style.removeProperty('--theme-badge-bg');
    root.style.removeProperty('--theme-badge-text');
    return;
  }
  root.style.setProperty('--theme-accent', theme.style.accent);
  root.style.setProperty('--theme-glow', theme.style.glow);
  root.style.setProperty('--theme-border', theme.style.border);
  root.style.setProperty('--theme-badge-bg', theme.style.badgeBg);
  root.style.setProperty('--theme-badge-text', theme.style.badgeText);
}

export type ParticleShape =
  | 'snowflake'
  | 'sakura'
  | 'lantern'
  | 'heart'
  | 'bat'
  | 'leaf'
  | 'star4'
  | 'spark'
  | 'confetti'
  | 'diamond'
  | 'paw'
  | 'code'
  | 'bubble'
  | 'ring'
  | 'bolt'
  | 'egg'
  | 'coin'
  | 'bean';

export type ParticleMotion = 'fall' | 'rise' | 'float' | 'fireworks';

export interface EventVisualConfig {
  palette: string[];
  particle: ParticleShape;
  motion: ParticleMotion;
  decorId: string;
}

const EVENT_VISUAL_MAP: Record<string, EventVisualConfig> = {
  // I. MEGA SALE (12 unique)
  mega_new_year: { palette: ['#F59E0B', '#FDE047', '#FFFFFF'], particle: 'spark', motion: 'fireworks', decorId: 'new_year_clock' },
  mega_lunar_new_year: { palette: ['#EF4444', '#FDE047', '#F59E0B'], particle: 'lantern', motion: 'rise', decorId: 'tet_lanterns' },
  mega_valentine: { palette: ['#EC4899', '#FB7185', '#FBCFE8'], particle: 'heart', motion: 'rise', decorId: 'valentine_ribbon' },
  mega_spring: { palette: ['#10B981', '#34D399', '#FDE68A'], particle: 'sakura', motion: 'fall', decorId: 'spring_vine' },
  mega_liberation: { palette: ['#DC2626', '#FACC15', '#FCA5A5'], particle: 'star4', motion: 'fireworks', decorId: 'liberation_star' },
  mega_summer: { palette: ['#0EA5E9', '#38BDF8', '#FDE047'], particle: 'bubble', motion: 'rise', decorId: 'summer_sun' },
  mega_national_day: { palette: ['#EF4444', '#FDE047', '#FB923C'], particle: 'spark', motion: 'fireworks', decorId: 'national_flag' },
  mega_halloween: { palette: ['#F97316', '#A855F7', '#FBBF24'], particle: 'bat', motion: 'float', decorId: 'halloween_web' },
  mega_singles_day: { palette: ['#8B5CF6', '#C084FC', '#F472B6'], particle: 'diamond', motion: 'fireworks', decorId: 'singles_11' },
  mega_black_friday: { palette: ['#EAB308', '#FAFAFA', '#F59E0B'], particle: 'coin', motion: 'fireworks', decorId: 'black_friday_tag' },
  mega_christmas: { palette: ['#22C55E', '#EF4444', '#FFFFFF'], particle: 'snowflake', motion: 'fall', decorId: 'xmas_garland' },
  mega_year_end: { palette: ['#38BDF8', '#E2E8F0', '#FDE047'], particle: 'confetti', motion: 'fireworks', decorId: 'year_end_burst' },

  // II. FESTIVAL (18 unique)
  fest_womens_day: { palette: ['#F472B6', '#FBCFE8', '#A78BFA'], particle: 'sakura', motion: 'rise', decorId: 'womens_bouquet' },
  fest_spring_equinox: { palette: ['#34D399', '#A7F3D0', '#FDE68A'], particle: 'leaf', motion: 'float', decorId: 'equinox_orbit' },
  fest_easter: { palette: ['#A78BFA', '#F9A8D4', '#FDE047'], particle: 'egg', motion: 'float', decorId: 'easter_eggs' },
  fest_hung_kings: { palette: ['#F59E0B', '#DC2626', '#FDE047'], particle: 'spark', motion: 'rise', decorId: 'hung_drum' },
  fest_april_fools: { palette: ['#FB923C', '#38BDF8', '#FACC15'], particle: 'confetti', motion: 'fall', decorId: 'april_jester' },
  fest_earth_day: { palette: ['#22C55E', '#0EA5E9', '#86EFAC'], particle: 'leaf', motion: 'rise', decorId: 'earth_globe' },
  fest_workers_day: { palette: ['#F87171', '#FBBF24', '#E4E4E7'], particle: 'bolt', motion: 'float', decorId: 'workers_gear' },
  fest_childrens_day: { palette: ['#38BDF8', '#F472B6', '#FACC15'], particle: 'bubble', motion: 'rise', decorId: 'childrens_balloons' },
  fest_fathers_day: { palette: ['#60A5FA', '#93C5FD', '#E2E8F0'], particle: 'diamond', motion: 'float', decorId: 'fathers_crown' },
  fest_summer_solstice: { palette: ['#FBBF24', '#F97316', '#FEF08A'], particle: 'star4', motion: 'rise', decorId: 'solstice_rays' },
  fest_vn_family_day: { palette: ['#FB7185', '#FDE047', '#FDA4AF'], particle: 'heart', motion: 'float', decorId: 'family_roof' },
  fest_gaming_community: { palette: ['#818CF8', '#38BDF8', '#C084FC'], particle: 'bolt', motion: 'float', decorId: 'gaming_pad' },
  fest_autumn_equinox: { palette: ['#F59E0B', '#EA580C', '#FDE68A'], particle: 'leaf', motion: 'fall', decorId: 'autumn_branch' },
  fest_vn_womens_day: { palette: ['#EC4899', '#FDE047', '#FBCFE8'], particle: 'sakura', motion: 'float', decorId: 'vn_lotus' },
  fest_halloween: { palette: ['#FB923C', '#C084FC', '#FDE047'], particle: 'spark', motion: 'float', decorId: 'halloween_moon' },
  fest_teachers_day: { palette: ['#38BDF8', '#FDE047', '#BAE6FD'], particle: 'star4', motion: 'rise', decorId: 'teachers_book' },
  fest_vn_culture: { palette: ['#FBBF24', '#22C55E', '#FDE68A'], particle: 'lantern', motion: 'float', decorId: 'vn_bamboo' },
  fest_christmas: { palette: ['#4ADE80', '#FFFFFF', '#EF4444'], particle: 'snowflake', motion: 'fall', decorId: 'xmas_bells' },

  // III. SPECIAL DEAL (21 unique)
  special_logic_day: { palette: ['#60A5FA', '#38BDF8', '#E2E8F0'], particle: 'diamond', motion: 'float', decorId: 'logic_grid' },
  special_hugging_day: { palette: ['#F472B6', '#FDA4AF', '#FDE68A'], particle: 'heart', motion: 'rise', decorId: 'hugging_arcs' },
  special_safer_internet: { palette: ['#38BDF8', '#22C55E', '#BAE6FD'], particle: 'ring', motion: 'float', decorId: 'shield_net' },
  special_wildlife_day: { palette: ['#34D399', '#10B981', '#FDE047'], particle: 'paw', motion: 'float', decorId: 'wildlife_leaf' },
  special_pi_day: { palette: ['#818CF8', '#A78BFA', '#E2E8F0'], particle: 'ring', motion: 'float', decorId: 'pi_symbol' },
  special_backup_day: { palette: ['#2DD4BF', '#38BDF8', '#99F6E4'], particle: 'code', motion: 'rise', decorId: 'backup_cloud' },
  special_star_wars: { palette: ['#FACC15', '#38BDF8', '#EF4444'], particle: 'star4', motion: 'float', decorId: 'starwars_sabers' },
  special_families_day: { palette: ['#FB7185', '#FBBF24', '#FBCFE8'], particle: 'heart', motion: 'float', decorId: 'families_tree' },
  special_environment_day: { palette: ['#22C55E', '#4ADE80', '#BAE6FD'], particle: 'leaf', motion: 'rise', decorId: 'env_sprout' },
  special_chocolate_day: { palette: ['#D97706', '#F59E0B', '#FDE68A'], particle: 'diamond', motion: 'fall', decorId: 'choco_squares' },
  special_friendship_day: { palette: ['#38BDF8', '#F472B6', '#FDE047'], particle: 'confetti', motion: 'float', decorId: 'friendship_link' },
  special_cat_day: { palette: ['#FBBF24', '#FDE68A', '#FB923C'], particle: 'paw', motion: 'rise', decorId: 'cat_ears' },
  special_photography_day: { palette: ['#A78BFA', '#38BDF8', '#E2E8F0'], particle: 'spark', motion: 'float', decorId: 'photo_aperture' },
  special_literacy_day: { palette: ['#94A3B8', '#E2E8F0', '#FDE68A'], particle: 'star4', motion: 'float', decorId: 'literacy_quill' },
  special_programmers_day: { palette: ['#10B981', '#34D399', '#38BDF8'], particle: 'code', motion: 'fall', decorId: 'code_brackets' },
  special_tourism_day: { palette: ['#06B6D4', '#38BDF8', '#FDE047'], particle: 'star4', motion: 'float', decorId: 'tourism_compass' },
  special_coffee_day: { palette: ['#B45309', '#D97706', '#FDE68A'], particle: 'bean', motion: 'rise', decorId: 'coffee_cup' },
  special_animal_day: { palette: ['#4ADE80', '#FBBF24', '#A7F3D0'], particle: 'paw', motion: 'float', decorId: 'animal_trail' },
  special_food_day: { palette: ['#FB923C', '#FACC15', '#FCA5A5'], particle: 'bubble', motion: 'rise', decorId: 'food_cloche' },
  special_december_deal: { palette: ['#38BDF8', '#E2E8F0', '#818CF8'], particle: 'snowflake', motion: 'fall', decorId: 'december_frost' },
  special_human_rights: { palette: ['#94A3B8', '#CBD5E1', '#FFFFFF'], particle: 'ring', motion: 'float', decorId: 'peace_olive' },
};

export function getEventVisualConfig(event: EventThemeDef): EventVisualConfig {
  return (
    EVENT_VISUAL_MAP[event.id] || {
      palette: [event.style.accent, '#FFFFFF', '#94A3B8'],
      particle: 'star4',
      motion: 'float',
      decorId: 'default_orbit',
    }
  );
}
