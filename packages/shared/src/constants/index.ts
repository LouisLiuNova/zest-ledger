export const APP_NAME = 'Zest 轻柚';
export const APP_SHORT_NAME = 'Zest';
export const APP_SLUG = 'zest-ledger';
export const DEFAULT_TIMEZONE = 'Asia/Shanghai';

export const TRANSACTION_TYPES = ['expense', 'income', 'transfer', 'balance_adjustment'] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

export const ADJUSTMENT_DIRECTIONS = ['increase', 'decrease'] as const;
export type AdjustmentDirection = (typeof ADJUSTMENT_DIRECTIONS)[number];

export const ACCOUNT_GROUP_KINDS = ['asset', 'liability'] as const;
export type AccountGroupKind = (typeof ACCOUNT_GROUP_KINDS)[number];

export const ACCOUNT_TYPES = ['cash', 'debit', 'credit', 'ewallet', 'investment', 'other'] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const CATEGORY_TYPES = ['expense', 'income'] as const;
export type CategoryType = (typeof CATEGORY_TYPES)[number];

export const THEME_STYLES = ['bento', 'candy', 'glass', 'precision'] as const;
export type ThemeStyle = (typeof THEME_STYLES)[number];

export const THEME_PALETTES_BY_STYLE = {
  bento: ['default', 'oat_honey', 'matcha', 'blueberry', 'lofi_vinyl', 'vapor_sunset'],
  candy: ['default', 'soda', 'forest_block', 'arcade', 'vapor_95', 'acid_dream'],
  glass: ['default', 'peach', 'glacier', 'lime_soda', 'vapor_miami', 'lofi_amber'],
  precision: ['default', 'emerald', 'graphite', 'copper', 'lofi_tape', 'synth_grid'],
} as const satisfies Record<ThemeStyle, readonly string[]>;

export const THEME_PALETTES = [
  'default',
  'oat_honey',
  'matcha',
  'blueberry',
  'lofi_vinyl',
  'vapor_sunset',
  'soda',
  'forest_block',
  'arcade',
  'vapor_95',
  'acid_dream',
  'peach',
  'glacier',
  'lime_soda',
  'vapor_miami',
  'lofi_amber',
  'emerald',
  'graphite',
  'copper',
  'lofi_tape',
  'synth_grid',
] as const;

export type ThemePalette = (typeof THEME_PALETTES)[number];

export function isPaletteValidForStyle(
  style: ThemeStyle,
  palette: string,
): palette is ThemePalette {
  return (THEME_PALETTES_BY_STYLE[style] as readonly string[]).includes(palette);
}

export function normalizePaletteForStyle(
  style: ThemeStyle,
  palette?: string | null,
): ThemePalette {
  if (palette && isPaletteValidForStyle(style, palette)) {
    return palette;
  }
  return 'default';
}

export const COLOR_MODES = ['light', 'dark', 'system'] as const;
export type ColorMode = (typeof COLOR_MODES)[number];

export const EXPENSE_COLOR_SCHEMES = [
  'red_expense_green_income',
  'green_expense_red_income',
] as const;
export type ExpenseColorScheme = (typeof EXPENSE_COLOR_SCHEMES)[number];

export const ICON_PACKS = ['lucide', 'solar', 'fluent-emoji-flat', 'mingcute'] as const;
export type IconPack = (typeof ICON_PACKS)[number];

export const HOME_LAYOUTS = ['bento', 'command', 'split', 'zen'] as const;
export type HomeLayout = (typeof HOME_LAYOUTS)[number];

export const RECURRING_FREQUENCIES = ['daily', 'weekly', 'monthly', 'yearly'] as const;
export type RecurringFrequency = (typeof RECURRING_FREQUENCIES)[number];

export const RECURRING_EXECUTION_MODES = ['auto', 'manual_confirm'] as const;
export type RecurringExecutionMode = (typeof RECURRING_EXECUTION_MODES)[number];

export const RECURRING_EXECUTION_STATUSES = ['pending_confirm', 'posted', 'skipped'] as const;
export type RecurringExecutionStatus = (typeof RECURRING_EXECUTION_STATUSES)[number];

export const ERROR_CODES = {
  UNAUTHORIZED: 'UNAUTHORIZED',
  ADMIN_NOT_INITIALIZED: 'ADMIN_NOT_INITIALIZED',
  FORBIDDEN: 'FORBIDDEN',
  CSRF_INVALID: 'CSRF_INVALID',
  ORIGIN_FORBIDDEN: 'ORIGIN_FORBIDDEN',
  RATE_LIMITED: 'RATE_LIMITED',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  ACCOUNT_HAS_TRANSACTIONS: 'ACCOUNT_HAS_TRANSACTIONS',
  CATEGORY_HAS_TRANSACTIONS: 'CATEGORY_HAS_TRANSACTIONS',
  GROUP_NOT_EMPTY: 'GROUP_NOT_EMPTY',
  INVALID_HIERARCHY: 'INVALID_HIERARCHY',
  INVALID_EXPRESSION: 'INVALID_EXPRESSION',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export interface DefaultAccountGroupSeed {
  id: string;
  name: string;
  kind: AccountGroupKind;
  sortOrder: number;
}

export const DEFAULT_ACCOUNT_GROUPS: readonly DefaultAccountGroupSeed[] = [
  { id: 'grp_ewallet', name: '电子钱包', kind: 'asset', sortOrder: 10 },
  { id: 'grp_bank', name: '银行储蓄', kind: 'asset', sortOrder: 20 },
  { id: 'grp_invest', name: '理财投资', kind: 'asset', sortOrder: 30 },
  { id: 'grp_credit', name: '信用负债', kind: 'liability', sortOrder: 40 },
];

export interface DefaultAccountSeed {
  id: string;
  groupId: string;
  name: string;
  accountType: AccountType;
  icon: string;
  color: string;
  cardGradient: string;
  creditLimit?: number | null;
  statementDay?: number | null;
  dueDay?: number | null;
  sortOrder: number;
}

export const DEFAULT_STARTER_ACCOUNTS: readonly DefaultAccountSeed[] = [
  {
    id: 'acc_wechat',
    groupId: 'grp_ewallet',
    name: '微信零钱',
    accountType: 'ewallet',
    icon: 'message-circle',
    color: '#07C160',
    cardGradient: 'linear-gradient(135deg, #10B981 0%, #059669 100%)',
    sortOrder: 10,
  },
  {
    id: 'acc_alipay',
    groupId: 'grp_ewallet',
    name: '支付宝',
    accountType: 'ewallet',
    icon: 'wallet',
    color: '#1677FF',
    cardGradient: 'linear-gradient(135deg, #3B82F6 0%, #1D4ED8 100%)',
    sortOrder: 20,
  },
  {
    id: 'acc_debit',
    groupId: 'grp_bank',
    name: '招商银行储蓄卡',
    accountType: 'debit',
    icon: 'landmark',
    color: '#E11D48',
    cardGradient: 'linear-gradient(135deg, #FB7185 0%, #E11D48 100%)',
    sortOrder: 30,
  },
  {
    id: 'acc_credit',
    groupId: 'grp_credit',
    name: '招行信用卡',
    accountType: 'credit',
    icon: 'credit-card',
    color: '#F59E0B',
    cardGradient: 'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)',
    creditLimit: 3000000,
    statementDay: 5,
    dueDay: 23,
    sortOrder: 40,
  },
];

export interface DefaultCategorySeed {
  id: string;
  type: CategoryType;
  name: string;
  icon: string;
  color: string;
  sortOrder: number;
  children: ReadonlyArray<{
    id: string;
    name: string;
    icon: string;
    color: string;
    sortOrder: number;
  }>;
}

export const DEFAULT_CATEGORIES: readonly DefaultCategorySeed[] = [
  // 16 个支出大类 + 59 个二级子类（按消费形态与场景正交划分，保留既有 ID 兼容老数据）
  {
    id: 'cat_exp_food',
    type: 'expense',
    name: '餐饮美食',
    icon: 'utensils',
    color: '#FF6B4A',
    sortOrder: 10,
    children: [
      { id: 'cat_exp_food_daily', name: '日常三餐', icon: 'soup', color: '#FF6B4A', sortOrder: 10 },
      { id: 'cat_exp_food_party', name: '堂食聚餐', icon: 'wine', color: '#FB7185', sortOrder: 20 },
      { id: 'cat_exp_food_coffee', name: '茶饮咖啡', icon: 'coffee', color: '#EA580C', sortOrder: 30 },
      { id: 'cat_exp_food_snack', name: '零食甜品', icon: 'pizza', color: '#F59E0B', sortOrder: 40 },
      { id: 'cat_exp_food_grocery', name: '生鲜买菜', icon: 'shopping-basket', color: '#F97316', sortOrder: 50 },
      { id: 'cat_exp_food_fruit', name: '水果鲜食', icon: 'apple', color: '#EF4444', sortOrder: 60 },
    ],
  },
  {
    id: 'cat_exp_transport',
    type: 'expense',
    name: '交通出行',
    icon: 'car',
    color: '#3B82F6',
    sortOrder: 20,
    children: [
      { id: 'cat_exp_trans_metro', name: '地铁公交', icon: 'train-front', color: '#3B82F6', sortOrder: 10 },
      { id: 'cat_exp_trans_taxi', name: '网约打车', icon: 'car-front', color: '#2563EB', sortOrder: 20 },
      { id: 'cat_exp_trans_bike', name: '骑行共享', icon: 'bike', color: '#06B6D4', sortOrder: 30 },
      { id: 'cat_exp_trans_fuel', name: '加油充电', icon: 'fuel', color: '#0EA5E9', sortOrder: 40 },
      { id: 'cat_exp_trans_park', name: '停车过路', icon: 'parking', color: '#1D4ED8', sortOrder: 50 },
    ],
  },
  {
    id: 'cat_exp_shopping',
    type: 'expense',
    name: '购物日用',
    icon: 'shopping-bag',
    color: '#EC4899',
    sortOrder: 30,
    children: [
      { id: 'cat_exp_shop_daily', name: '家居日用', icon: 'package', color: '#EC4899', sortOrder: 10 },
      { id: 'cat_exp_shop_clothes', name: '服饰鞋帽', icon: 'shirt', color: '#DB2777', sortOrder: 20 },
      { id: 'cat_exp_shop_acc', name: '箱包配饰', icon: 'watch', color: '#E11D48', sortOrder: 30 },
      { id: 'cat_exp_shop_beauty', name: '护肤美妆', icon: 'sparkles', color: '#F472B6', sortOrder: 40 },
    ],
  },
  {
    id: 'cat_exp_lifestyle',
    type: 'expense',
    name: '生活个护',
    icon: 'sparkles',
    color: '#F472B6',
    sortOrder: 35,
    children: [
      { id: 'cat_exp_life_spa', name: '养生按摩', icon: 'heart', color: '#EC4899', sortOrder: 10 },
      { id: 'cat_exp_shop_hair', name: '理发美容', icon: 'scissors', color: '#BE185D', sortOrder: 20 },
      { id: 'cat_exp_life_delivery', name: '快递跑腿', icon: 'package', color: '#F472B6', sortOrder: 30 },
      { id: 'cat_exp_life_clean', name: '家政洗护', icon: 'droplets', color: '#DB2777', sortOrder: 40 },
    ],
  },
  {
    id: 'cat_exp_housing',
    type: 'expense',
    name: '居家物业',
    icon: 'home',
    color: '#8B5CF6',
    sortOrder: 40,
    children: [
      { id: 'cat_exp_house_rent', name: '房租房贷', icon: 'key-round', color: '#8B5CF6', sortOrder: 10 },
      { id: 'cat_exp_house_util', name: '水电燃气', icon: 'zap', color: '#7C3AED', sortOrder: 20 },
      { id: 'cat_exp_house_net', name: '宽带话费', icon: 'wifi', color: '#6366F1', sortOrder: 30 },
      { id: 'cat_exp_house_furn', name: '家具家电', icon: 'sofa', color: '#A855F7', sortOrder: 40 },
      { id: 'cat_exp_house_fix', name: '物业维修', icon: 'wrench', color: '#6D28D9', sortOrder: 50 },
    ],
  },
  {
    id: 'cat_exp_entertainment',
    type: 'expense',
    name: '休闲娱乐',
    icon: 'gamepad-2',
    color: '#A855F7',
    sortOrder: 50,
    children: [
      { id: 'cat_exp_ent_game', name: '游戏消费', icon: 'gamepad', color: '#9333EA', sortOrder: 10 },
      { id: 'cat_exp_ent_movie', name: '观影演出', icon: 'clapperboard', color: '#A855F7', sortOrder: 20 },
      { id: 'cat_exp_ent_sport', name: '运动健身', icon: 'dumbbell', color: '#14B8A6', sortOrder: 30 },
      { id: 'cat_exp_ent_ktv', name: '聚会玩乐', icon: 'mic', color: '#D946EF', sortOrder: 40 },
    ],
  },
  {
    id: 'cat_exp_digital',
    type: 'expense',
    name: '数码订阅',
    icon: 'laptop',
    color: '#06B6D4',
    sortOrder: 60,
    children: [
      { id: 'cat_exp_dig_cloud', name: '软件云服', icon: 'cloud', color: '#0284C7', sortOrder: 10 },
      { id: 'cat_exp_dig_sub', name: '影音会员', icon: 'repeat', color: '#06B6D4', sortOrder: 20 },
      { id: 'cat_exp_dig_gear', name: '数码主机', icon: 'smartphone', color: '#0891B2', sortOrder: 30 },
      { id: 'cat_exp_dig_audio', name: '数码配件', icon: 'headphones', color: '#0EA5E9', sortOrder: 40 },
    ],
  },
  {
    id: 'cat_exp_study',
    type: 'expense',
    name: '学习办公',
    icon: 'book-open',
    color: '#6366F1',
    sortOrder: 65,
    children: [
      { id: 'cat_exp_study_book', name: '书籍资料', icon: 'book-open', color: '#4F46E5', sortOrder: 10 },
      { id: 'cat_exp_study_office', name: '文具办公', icon: 'pen-tool', color: '#818CF8', sortOrder: 20 },
      { id: 'cat_exp_oth_study', name: '课程考证', icon: 'graduation-cap', color: '#6366F1', sortOrder: 30 },
    ],
  },
  {
    id: 'cat_exp_medical',
    type: 'expense',
    name: '医疗健康',
    icon: 'heart-pulse',
    color: '#10B981',
    sortOrder: 70,
    children: [
      { id: 'cat_exp_med_clinic', name: '看病买药', icon: 'pill', color: '#10B981', sortOrder: 10 },
      { id: 'cat_exp_med_check', name: '体检诊疗', icon: 'shield-plus', color: '#059669', sortOrder: 20 },
      { id: 'cat_exp_med_dental', name: '牙科眼科', icon: 'stethoscope', color: '#14B8A6', sortOrder: 30 },
      { id: 'cat_exp_med_care', name: '保健滋补', icon: 'heart', color: '#34D399', sortOrder: 40 },
    ],
  },
  {
    id: 'cat_exp_travel',
    type: 'expense',
    name: '旅行度假',
    icon: 'plane',
    color: '#0EA5E9',
    sortOrder: 80,
    children: [
      { id: 'cat_exp_trv_ticket', name: '机票高铁', icon: 'ticket', color: '#0EA5E9', sortOrder: 10 },
      { id: 'cat_exp_trv_hotel', name: '酒店民宿', icon: 'bed-double', color: '#0284C7', sortOrder: 20 },
      { id: 'cat_exp_trv_spot', name: '景点玩乐', icon: 'compass', color: '#38BDF8', sortOrder: 30 },
    ],
  },
  {
    id: 'cat_exp_social',
    type: 'expense',
    name: '人情往来',
    icon: 'gift',
    color: '#F43F5E',
    sortOrder: 90,
    children: [
      { id: 'cat_exp_soc_gift', name: '礼物红包', icon: 'gift', color: '#F43F5E', sortOrder: 10 },
      { id: 'cat_exp_soc_family', name: '孝敬长辈', icon: 'heart-handshake', color: '#E11D48', sortOrder: 20 },
      { id: 'cat_exp_soc_charity', name: '婚丧随礼', icon: 'hand-heart', color: '#FB7185', sortOrder: 30 },
      { id: 'cat_exp_soc_transfer', name: '亲友转账', icon: 'wallet', color: '#F43F5E', sortOrder: 40 },
    ],
  },
  {
    id: 'cat_exp_pet',
    type: 'expense',
    name: '宠物生活',
    icon: 'paw-print',
    color: '#F59E0B',
    sortOrder: 96,
    children: [
      { id: 'cat_exp_pet_food', name: '宠粮零食', icon: 'bone', color: '#F59E0B', sortOrder: 10 },
      { id: 'cat_exp_pet_care', name: '洗护医疗', icon: 'cat', color: '#D97706', sortOrder: 20 },
      { id: 'cat_exp_pet_toy', name: '宠物用品', icon: 'dog', color: '#FBBF24', sortOrder: 30 },
    ],
  },
  {
    id: 'cat_exp_car',
    type: 'expense',
    name: '汽车养护',
    icon: 'gauge',
    color: '#0284C7',
    sortOrder: 97,
    children: [
      { id: 'cat_exp_car_maint', name: '保养维修', icon: 'wrench', color: '#0284C7', sortOrder: 10 },
      { id: 'cat_exp_car_ins', name: '车险年检', icon: 'shield-check', color: '#0369A1', sortOrder: 20 },
      { id: 'cat_exp_car_wash', name: '洗车美容', icon: 'droplets', color: '#38BDF8', sortOrder: 30 },
    ],
  },
  {
    id: 'cat_exp_family',
    type: 'expense',
    name: '亲子家庭',
    icon: 'users',
    color: '#FB7185',
    sortOrder: 98,
    children: [
      { id: 'cat_exp_fam_baby', name: '母婴用品', icon: 'baby', color: '#FB7185', sortOrder: 10 },
      { id: 'cat_exp_fam_edu', name: '早教培训', icon: 'smile', color: '#F43F5E', sortOrder: 20 },
    ],
  },
  {
    id: 'cat_exp_finance',
    type: 'expense',
    name: '金融保险',
    icon: 'landmark',
    color: '#64748B',
    sortOrder: 99,
    children: [
      { id: 'cat_exp_fin_fee', name: '手续利息', icon: 'percent', color: '#64748B', sortOrder: 10 },
      { id: 'cat_exp_fin_ins', name: '商业保险', icon: 'shield-check', color: '#475569', sortOrder: 20 },
      { id: 'cat_exp_fin_tax', name: '税费罚款', icon: 'receipt', color: '#334155', sortOrder: 30 },
    ],
  },
  {
    id: 'cat_exp_other',
    type: 'expense',
    name: '其他支出',
    icon: 'ellipsis',
    color: '#64748B',
    sortOrder: 100,
    children: [
      { id: 'cat_exp_oth_misc', name: '杂项零星', icon: 'circle-dot', color: '#475569', sortOrder: 20 },
      { id: 'cat_exp_oth_loss', name: '意外损耗', icon: 'flame', color: '#94A3B8', sortOrder: 30 },
    ],
  },

  // 6 个收入大类 + 17 个二级子类
  {
    id: 'cat_inc_salary',
    type: 'income',
    name: '工资薪酬',
    icon: 'banknote',
    color: '#10B981',
    sortOrder: 10,
    children: [
      { id: 'cat_inc_sal_base', name: '月度工资', icon: 'briefcase', color: '#10B981', sortOrder: 10 },
      { id: 'cat_inc_sal_bonus', name: '绩效奖金', icon: 'award', color: '#059669', sortOrder: 20 },
      { id: 'cat_inc_sal_allowance', name: '岗位津贴', icon: 'wallet', color: '#34D399', sortOrder: 30 },
    ],
  },
  {
    id: 'cat_inc_side',
    type: 'income',
    name: '副业兼职',
    icon: 'sparkles',
    color: '#06B6D4',
    sortOrder: 20,
    children: [
      { id: 'cat_inc_side_proj', name: '项目外包', icon: 'code-2', color: '#06B6D4', sortOrder: 10 },
      { id: 'cat_inc_side_idle', name: '闲置变现', icon: 'recycle', color: '#0891B2', sortOrder: 20 },
      { id: 'cat_inc_side_content', name: '创作稿费', icon: 'pen-tool', color: '#22D3EE', sortOrder: 30 },
    ],
  },
  {
    id: 'cat_inc_invest',
    type: 'income',
    name: '理财收益',
    icon: 'trending-up',
    color: '#F59E0B',
    sortOrder: 30,
    children: [
      { id: 'cat_inc_inv_interest', name: '存款利息', icon: 'piggy-bank', color: '#F59E0B', sortOrder: 10 },
      { id: 'cat_inc_inv_dividend', name: '基金分红', icon: 'chart-line', color: '#D97706', sortOrder: 20 },
      { id: 'cat_inc_inv_stock', name: '股票收益', icon: 'candlestick', color: '#FBBF24', sortOrder: 30 },
    ],
  },
  {
    id: 'cat_inc_refund',
    type: 'income',
    name: '补贴报销',
    icon: 'receipt',
    color: '#6366F1',
    sortOrder: 40,
    children: [
      { id: 'cat_inc_ref_reimburse', name: '差旅报销', icon: 'file-check', color: '#6366F1', sortOrder: 10 },
      { id: 'cat_inc_ref_refund', name: '退款退税', icon: 'rotate-ccw', color: '#4F46E5', sortOrder: 20 },
      { id: 'cat_inc_ref_subsidy', name: '政府补贴', icon: 'landmark', color: '#4338CA', sortOrder: 25 },
      { id: 'cat_inc_ref_cashback', name: '返现立减', icon: 'percent', color: '#818CF8', sortOrder: 30 },
    ],
  },
  {
    id: 'cat_inc_gift',
    type: 'income',
    name: '人情礼金',
    icon: 'gift',
    color: '#EC4899',
    sortOrder: 45,
    children: [
      { id: 'cat_inc_oth_gift', name: '亲友红包', icon: 'gift', color: '#EC4899', sortOrder: 10 },
      { id: 'cat_inc_gift_transfer', name: '亲友转账', icon: 'heart-handshake', color: '#F43F5E', sortOrder: 20 },
    ],
  },
  {
    id: 'cat_inc_other',
    type: 'income',
    name: '其他收入',
    icon: 'star',
    color: '#8B5CF6',
    sortOrder: 50,
    children: [
      { id: 'cat_inc_oth_rent', name: '租金分成', icon: 'home', color: '#7C3AED', sortOrder: 10 },
      { id: 'cat_inc_oth_misc', name: '意外收入', icon: 'star', color: '#8B5CF6', sortOrder: 20 },
    ],
  },
];
