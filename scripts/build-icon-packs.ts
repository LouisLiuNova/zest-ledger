import fs from 'node:fs';
import path from 'node:path';

type IconPackId = 'lucide' | 'solar' | 'fluent-emoji-flat' | 'mingcute';

interface IconDefinitionEntry {
  key: string;
  label: string;
  group: string;
  packs: Record<IconPackId, string>;
}

const ICON_MAP: ReadonlyArray<{
  key: string;
  label: string;
  group: string;
  lucide: string[];
  solar: string[];
  'fluent-emoji-flat': string[];
  mingcute: string[];
}> = [
  // 餐饮
  { key: 'utensils', label: '餐饮', group: '餐饮美食', lucide: ['utensils'], solar: ['fork-knife-bold-duotone'], 'fluent-emoji-flat': ['fork-and-knife'], mingcute: ['fork-knife-fill'] },
  { key: 'soup', label: '外卖热食', group: '餐饮美食', lucide: ['soup'], solar: ['chef-hat-bold-duotone'], 'fluent-emoji-flat': ['steaming-bowl'], mingcute: ['bowl-fill'] },
  { key: 'coffee', label: '咖啡奶茶', group: '餐饮美食', lucide: ['coffee'], solar: ['cup-hot-bold-duotone'], 'fluent-emoji-flat': ['hot-beverage'], mingcute: ['teacup-fill'] },
  { key: 'shopping-basket', label: '生鲜买菜', group: '餐饮美食', lucide: ['shopping-basket'], solar: ['cart-2-bold-duotone'], 'fluent-emoji-flat': ['basket'], mingcute: ['shopping-bag-2-fill'] },
  { key: 'wine', label: '聚餐酒水', group: '餐饮美食', lucide: ['wine'], solar: ['wineglass-bold-duotone'], 'fluent-emoji-flat': ['clinking-glasses'], mingcute: ['wineglass-fill'] },
  { key: 'pizza', label: '零食夜宵', group: '餐饮美食', lucide: ['pizza'], solar: ['pizza-bold-duotone'], 'fluent-emoji-flat': ['pizza'], mingcute: ['pizza-fill'] },
  { key: 'apple', label: '水果甜品', group: '餐饮美食', lucide: ['apple'], solar: ['apple-bold-duotone'], 'fluent-emoji-flat': ['red-apple'], mingcute: ['apple-fill'] },

  // 交通
  { key: 'car', label: '交通出行', group: '交通出行', lucide: ['car'], solar: ['car-bold-duotone'], 'fluent-emoji-flat': ['automobile'], mingcute: ['car-2-fill'] },
  { key: 'train-front', label: '地铁公交', group: '交通出行', lucide: ['train-front'], solar: ['tram-bold-duotone'], 'fluent-emoji-flat': ['metro'], mingcute: ['train-2-fill'] },
  { key: 'car-front', label: '网约打车', group: '交通出行', lucide: ['car-front'], solar: ['car-bold-duotone'], 'fluent-emoji-flat': ['taxi'], mingcute: ['car-3-fill'] },
  { key: 'fuel', label: '加油充电', group: '交通出行', lucide: ['fuel'], solar: ['gas-station-bold-duotone'], 'fluent-emoji-flat': ['fuel-pump'], mingcute: ['gas-station-fill'] },
  { key: 'bike', label: '骑行共享', group: '交通出行', lucide: ['bike'], solar: ['bicycling-bold-duotone'], 'fluent-emoji-flat': ['bicycle'], mingcute: ['bike-fill'] },
  { key: 'parking', label: '过路停车', group: '交通出行', lucide: ['circle-parking'], solar: ['signpost-bold-duotone'], 'fluent-emoji-flat': ['p-button'], mingcute: ['parking-fill'] },

  // 购物日用
  { key: 'shopping-bag', label: '购物百货', group: '日用百货', lucide: ['shopping-bag'], solar: ['bag-4-bold-duotone'], 'fluent-emoji-flat': ['shopping-bags'], mingcute: ['shopping-bag-1-fill'] },
  { key: 'package', label: '家居日用', group: '日用百货', lucide: ['package'], solar: ['box-bold-duotone'], 'fluent-emoji-flat': ['package'], mingcute: ['box-2-fill'] },
  { key: 'shirt', label: '服饰鞋包', group: '日用百货', lucide: ['shirt'], solar: ['t-shirt-bold-duotone'], 'fluent-emoji-flat': ['t-shirt'], mingcute: ['t-shirt-2-fill'] },
  { key: 'sparkles', label: '护肤美妆', group: '日用百货', lucide: ['sparkles'], solar: ['stars-bold-duotone'], 'fluent-emoji-flat': ['sparkles'], mingcute: ['sparkles-fill'] },
  { key: 'watch', label: '配饰腕表', group: '日用百货', lucide: ['watch'], solar: ['watch-round-bold-duotone'], 'fluent-emoji-flat': ['watch'], mingcute: ['watch-fill'] },
  { key: 'scissors', label: '理发护理', group: '日用百货', lucide: ['scissors'], solar: ['scissors-bold-duotone'], 'fluent-emoji-flat': ['scissors'], mingcute: ['scissors-fill'] },

  // 居家物业
  { key: 'home', label: '居家住房', group: '居家物业', lucide: ['home'], solar: ['home-2-bold-duotone'], 'fluent-emoji-flat': ['house'], mingcute: ['home-4-fill'] },
  { key: 'key-round', label: '房租房贷', group: '居家物业', lucide: ['key-round'], solar: ['key-bold-duotone'], 'fluent-emoji-flat': ['key'], mingcute: ['key-2-fill'] },
  { key: 'zap', label: '水电燃气', group: '居家物业', lucide: ['zap'], solar: ['bolt-bold-duotone'], 'fluent-emoji-flat': ['high-voltage'], mingcute: ['lightning-fill'] },
  { key: 'wifi', label: '宽带话费', group: '居家物业', lucide: ['wifi'], solar: ['wi-fi-router-bold-duotone'], 'fluent-emoji-flat': ['antenna-bars'], mingcute: ['wifi-fill'] },
  { key: 'sofa', label: '家具家装', group: '居家物业', lucide: ['sofa'], solar: ['sofa-2-bold-duotone'], 'fluent-emoji-flat': ['couch-and-lamp'], mingcute: ['sofa-fill'] },
  { key: 'wrench', label: '物业维修', group: '居家物业', lucide: ['wrench'], solar: ['sledgehammer-bold-duotone'], 'fluent-emoji-flat': ['wrench'], mingcute: ['hammer-fill'] },
  { key: 'droplets', label: '洗护清洁', group: '居家物业', lucide: ['droplets'], solar: ['waterdrops-bold-duotone'], 'fluent-emoji-flat': ['droplet'], mingcute: ['drop-fill'] },

  // 休闲娱乐
  { key: 'gamepad-2', label: '休闲娱乐', group: '休闲娱乐', lucide: ['gamepad-2'], solar: ['gamepad-bold-duotone'], 'fluent-emoji-flat': ['video-game'], mingcute: ['game-2-fill'] },
  { key: 'clapperboard', label: '电影演出', group: '休闲娱乐', lucide: ['clapperboard'], solar: ['clapperboard-bold-duotone'], 'fluent-emoji-flat': ['clapper-board'], mingcute: ['movie-fill'] },
  { key: 'gamepad', label: '游戏影音', group: '休闲娱乐', lucide: ['gamepad'], solar: ['gamepad-minimalistic-bold-duotone'], 'fluent-emoji-flat': ['joystick'], mingcute: ['game-1-fill'] },
  { key: 'dumbbell', label: '运动健身', group: '休闲娱乐', lucide: ['dumbbell'], solar: ['dumbbell-large-bold-duotone'], 'fluent-emoji-flat': ['person-lifting-weights'], mingcute: ['barbell-fill'] },
  { key: 'mic', label: '桌游K歌', group: '休闲娱乐', lucide: ['mic'], solar: ['microphone-3-bold-duotone'], 'fluent-emoji-flat': ['microphone'], mingcute: ['mic-fill'] },
  { key: 'music', label: '音乐展览', group: '休闲娱乐', lucide: ['music'], solar: ['music-note-bold-duotone'], 'fluent-emoji-flat': ['musical-note'], mingcute: ['music-2-fill'] },

  // 数码订阅
  { key: 'laptop', label: '数码电脑', group: '数码订阅', lucide: ['laptop'], solar: ['laptop-bold-duotone'], 'fluent-emoji-flat': ['laptop'], mingcute: ['laptop-fill'] },
  { key: 'repeat', label: '会员订阅', group: '数码订阅', lucide: ['repeat'], solar: ['repeat-bold-duotone'], 'fluent-emoji-flat': ['repeat-button'], mingcute: ['repeat-fill'] },
  { key: 'smartphone', label: '手机设备', group: '数码订阅', lucide: ['smartphone'], solar: ['smartphone-bold-duotone'], 'fluent-emoji-flat': ['mobile-phone'], mingcute: ['cellphone-fill'] },
  { key: 'headphones', label: '外设影音', group: '数码订阅', lucide: ['headphones'], solar: ['headphones-round-bold-duotone'], 'fluent-emoji-flat': ['headphone'], mingcute: ['headphone-fill'] },
  { key: 'cloud', label: '云端软件', group: '数码订阅', lucide: ['cloud'], solar: ['cloud-bold-duotone'], 'fluent-emoji-flat': ['cloud'], mingcute: ['cloud-fill'] },

  // 医疗健康
  { key: 'heart-pulse', label: '医疗健康', group: '医疗健康', lucide: ['heart-pulse'], solar: ['heart-pulse-bold-duotone'], 'fluent-emoji-flat': ['beating-heart'], mingcute: ['heartbeat-fill'] },
  { key: 'pill', label: '看病买药', group: '医疗健康', lucide: ['pill'], solar: ['pills-bold-duotone'], 'fluent-emoji-flat': ['pill'], mingcute: ['capsule-fill'] },
  { key: 'shield-plus', label: '体检保险', group: '医疗健康', lucide: ['shield-plus'], solar: ['shield-plus-bold-duotone'], 'fluent-emoji-flat': ['medical-symbol'], mingcute: ['first-aid-kit-fill'] },
  { key: 'stethoscope', label: '专科诊疗', group: '医疗健康', lucide: ['stethoscope'], solar: ['stethoscope-bold-duotone'], 'fluent-emoji-flat': ['stethoscope'], mingcute: ['stethoscope-fill'] },
  { key: 'heart', label: '健康滋补', group: '医疗健康', lucide: ['heart'], solar: ['heart-bold-duotone'], 'fluent-emoji-flat': ['red-heart'], mingcute: ['heart-fill'] },

  // 旅行度假
  { key: 'plane', label: '旅行度假', group: '旅行度假', lucide: ['plane'], solar: ['airplane-bold-duotone'], 'fluent-emoji-flat': ['airplane'], mingcute: ['airplane-fill'] },
  { key: 'ticket', label: '机票高铁', group: '旅行度假', lucide: ['ticket'], solar: ['ticket-bold-duotone'], 'fluent-emoji-flat': ['ticket'], mingcute: ['ticket-fill'] },
  { key: 'bed-double', label: '酒店民宿', group: '旅行度假', lucide: ['bed-double'], solar: ['bed-bold-duotone'], 'fluent-emoji-flat': ['bed'], mingcute: ['bed-fill'] },
  { key: 'compass', label: '景点玩乐', group: '旅行度假', lucide: ['compass'], solar: ['compass-bold-duotone'], 'fluent-emoji-flat': ['compass'], mingcute: ['compass-fill'] },
  { key: 'luggage', label: '出行装备', group: '旅行度假', lucide: ['luggage'], solar: ['suitcase-bold-duotone'], 'fluent-emoji-flat': ['luggage'], mingcute: ['luggage-fill'] },

  // 人情、学习、宠物、汽车、亲子、金融
  { key: 'gift', label: '礼物红包', group: '生活服务', lucide: ['gift'], solar: ['gift-bold-duotone'], 'fluent-emoji-flat': ['wrapped-gift'], mingcute: ['gift-fill'] },
  { key: 'heart-handshake', label: '孝敬长辈', group: '生活服务', lucide: ['heart-handshake'], solar: ['hand-heart-bold-duotone'], 'fluent-emoji-flat': ['handshake'], mingcute: ['hand-heart-fill'] },
  { key: 'hand-heart', label: '亲友随礼', group: '生活服务', lucide: ['hand-heart'], solar: ['hand-money-bold-duotone'], 'fluent-emoji-flat': ['red-envelope'], mingcute: ['gift-card-fill'] },
  { key: 'book-open', label: '学习资料', group: '生活服务', lucide: ['book-open'], solar: ['book-2-bold-duotone'], 'fluent-emoji-flat': ['open-book'], mingcute: ['book-2-fill'] },
  { key: 'graduation-cap', label: '进修培训', group: '生活服务', lucide: ['graduation-cap'], solar: ['square-academic-cap-bold-duotone'], 'fluent-emoji-flat': ['graduation-cap'], mingcute: ['mortarboard-fill'] },
  { key: 'pen-tool', label: '文具办公', group: '生活服务', lucide: ['pen-tool'], solar: ['pen-bold-duotone'], 'fluent-emoji-flat': ['fountain-pen'], mingcute: ['pen-fill'] },
  { key: 'paw-print', label: '宠物生活', group: '生活服务', lucide: ['paw-print'], solar: ['paw-bold-duotone'], 'fluent-emoji-flat': ['paw-prints'], mingcute: ['paw-fill'] },
  { key: 'bone', label: '宠粮零食', group: '生活服务', lucide: ['bone'], solar: ['bone-bold-duotone'], 'fluent-emoji-flat': ['bone'], mingcute: ['bone-fill'] },
  { key: 'cat', label: '猫咪洗护', group: '生活服务', lucide: ['cat'], solar: ['cat-bold-duotone'], 'fluent-emoji-flat': ['cat-face'], mingcute: ['cat-fill'] },
  { key: 'dog', label: '狗狗用品', group: '生活服务', lucide: ['dog'], solar: ['dog-bold-duotone'], 'fluent-emoji-flat': ['dog-face'], mingcute: ['dog-fill'] },
  { key: 'gauge', label: '汽车养护', group: '生活服务', lucide: ['gauge'], solar: ['speedometer-middle-bold-duotone'], 'fluent-emoji-flat': ['gear'], mingcute: ['dashboard-fill'] },
  { key: 'shield-check', label: '保险保障', group: '生活服务', lucide: ['shield-check'], solar: ['shield-check-bold-duotone'], 'fluent-emoji-flat': ['check-mark-button'], mingcute: ['safe-shield-2-fill'] },
  { key: 'users', label: '亲子家庭', group: '生活服务', lucide: ['users'], solar: ['users-group-rounded-bold-duotone'], 'fluent-emoji-flat': ['busts-in-silhouette'], mingcute: ['group-2-fill'] },
  { key: 'baby', label: '母婴用品', group: '生活服务', lucide: ['baby'], solar: ['emoji-funny-circle-bold-duotone'], 'fluent-emoji-flat': ['baby'], mingcute: ['baby-fill'] },
  { key: 'smile', label: '早教成长', group: '生活服务', lucide: ['smile'], solar: ['smile-circle-bold-duotone'], 'fluent-emoji-flat': ['grinning-face'], mingcute: ['emoji-fill'] },

  // 收入、金融与通用
  { key: 'landmark', label: '银行金融', group: '收入与通用', lucide: ['landmark'], solar: ['bank-bold-duotone'], 'fluent-emoji-flat': ['bank'], mingcute: ['bank-fill'] },
  { key: 'percent', label: '利息折扣', group: '收入与通用', lucide: ['percent'], solar: ['sale-bold-duotone'], 'fluent-emoji-flat': ['money-with-wings'], mingcute: ['percentage-fill'] },
  { key: 'receipt', label: '报销票据', group: '收入与通用', lucide: ['receipt'], solar: ['bill-list-bold-duotone'], 'fluent-emoji-flat': ['receipt'], mingcute: ['bill-fill'] },
  { key: 'banknote', label: '工资薪酬', group: '收入与通用', lucide: ['banknote'], solar: ['banknote-bold-duotone'], 'fluent-emoji-flat': ['dollar-banknote'], mingcute: ['cash-fill'] },
  { key: 'briefcase', label: '职务薪资', group: '收入与通用', lucide: ['briefcase'], solar: ['case-bold-duotone'], 'fluent-emoji-flat': ['briefcase'], mingcute: ['briefcase-fill'] },
  { key: 'award', label: '绩效奖金', group: '收入与通用', lucide: ['award'], solar: ['cup-star-bold-duotone'], 'fluent-emoji-flat': ['trophy'], mingcute: ['award-fill'] },
  { key: 'wallet', label: '钱包账户', group: '收入与通用', lucide: ['wallet'], solar: ['wallet-money-bold-duotone'], 'fluent-emoji-flat': ['purse'], mingcute: ['wallet-3-fill'] },
  { key: 'code-2', label: '项目外包', group: '收入与通用', lucide: ['code-2'], solar: ['code-square-bold-duotone'], 'fluent-emoji-flat': ['desktop-computer'], mingcute: ['code-fill'] },
  { key: 'recycle', label: '闲置变现', group: '收入与通用', lucide: ['recycle'], solar: ['refresh-square-bold-duotone'], 'fluent-emoji-flat': ['recycling-symbol'], mingcute: ['recycle-fill'] },
  { key: 'trending-up', label: '理财收益', group: '收入与通用', lucide: ['trending-up'], solar: ['graph-up-bold-duotone'], 'fluent-emoji-flat': ['chart-increasing'], mingcute: ['trending-up-fill'] },
  { key: 'piggy-bank', label: '存款储蓄', group: '收入与通用', lucide: ['piggy-bank'], solar: ['piggy-bank-bold-duotone'], 'fluent-emoji-flat': ['pig-face'], mingcute: ['pig-fill'] },
  { key: 'chart-line', label: '基金分红', group: '收入与通用', lucide: ['chart-line'], solar: ['chart-2-bold-duotone'], 'fluent-emoji-flat': ['bar-chart'], mingcute: ['chart-bar-fill'] },
  { key: 'candlestick', label: '股票证券', group: '收入与通用', lucide: ['chart-candlestick'], solar: ['chart-square-bold-duotone'], 'fluent-emoji-flat': ['chart-increasing-with-yen'], mingcute: ['stock-fill'] },
  { key: 'file-check', label: '报销到账', group: '收入与通用', lucide: ['file-check'], solar: ['check-read-bold-duotone'], 'fluent-emoji-flat': ['check-mark-button'], mingcute: ['file-check-fill'] },
  { key: 'rotate-ccw', label: '退款退税', group: '收入与通用', lucide: ['rotate-ccw'], solar: ['restart-bold-duotone'], 'fluent-emoji-flat': ['counterclockwise-arrows-button'], mingcute: ['refresh-1-fill'] },
  { key: 'star', label: '精选其他', group: '收入与通用', lucide: ['star'], solar: ['star-bold-duotone'], 'fluent-emoji-flat': ['star'], mingcute: ['star-fill'] },
  { key: 'tag', label: '标签通用', group: '收入与通用', lucide: ['tag'], solar: ['tag-bold-duotone'], 'fluent-emoji-flat': ['label'], mingcute: ['tag-fill'] },
  { key: 'folder', label: '分类目录', group: '收入与通用', lucide: ['folder'], solar: ['folder-bold-duotone'], 'fluent-emoji-flat': ['file-folder'], mingcute: ['folder-fill'] },
  { key: 'circle-dot', label: '零星杂项', group: '收入与通用', lucide: ['circle-dot'], solar: ['record-circle-bold-duotone'], 'fluent-emoji-flat': ['coin'], mingcute: ['round-fill'] },
  { key: 'ellipsis', label: '更多其他', group: '收入与通用', lucide: ['ellipsis'], solar: ['menu-dots-circle-bold-duotone'], 'fluent-emoji-flat': ['memo'], mingcute: ['more-2-fill'] },
  { key: 'flame', label: '意外损耗', group: '收入与通用', lucide: ['flame'], solar: ['fire-bold-duotone'], 'fluent-emoji-flat': ['fire'], mingcute: ['fire-fill'] },
];

const PACK_IDS: readonly IconPackId[] = ['lucide', 'solar', 'fluent-emoji-flat', 'mingcute'];
const rootDir = path.resolve(import.meta.dir, '..');
const rawCollections: Record<string, any> = {};

for (const packId of PACK_IDS) {
  const jsonPath = path.join(rootDir, `apps/web/node_modules/@iconify-json/${packId}/icons.json`);
  rawCollections[packId] = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
}

function resolveIconRecord(packId: IconPackId, candidates: string[]) {
  const col = rawCollections[packId];
  for (const name of candidates) {
    if (col.icons?.[name]) {
      return { name, data: col.icons[name] };
    }
    if (col.aliases?.[name]?.parent && col.icons?.[col.aliases[name].parent]) {
      return { name: col.aliases[name].parent, data: col.icons[col.aliases[name].parent] };
    }
  }
  throw new Error(`Missing icon in ${packId}: ${candidates.join(', ')}`);
}

const bundledCollections: Record<IconPackId, { prefix: string; width?: number; height?: number; icons: Record<string, unknown> }> = {
  lucide: { prefix: 'lucide', width: rawCollections.lucide.width ?? 24, height: rawCollections.lucide.height ?? 24, icons: {} },
  solar: { prefix: 'solar', width: rawCollections.solar.width ?? 24, height: rawCollections.solar.height ?? 24, icons: {} },
  'fluent-emoji-flat': {
    prefix: 'fluent-emoji-flat',
    width: rawCollections['fluent-emoji-flat'].width ?? 32,
    height: rawCollections['fluent-emoji-flat'].height ?? 32,
    icons: {},
  },
  mingcute: { prefix: 'mingcute', width: rawCollections.mingcute.width ?? 24, height: rawCollections.mingcute.height ?? 24, icons: {} },
};

const catalog: IconDefinitionEntry[] = [];

for (const item of ICON_MAP) {
  const resolvedPacks = {} as Record<IconPackId, string>;
  for (const packId of PACK_IDS) {
    const hit = resolveIconRecord(packId, item[packId]);
    bundledCollections[packId].icons[hit.name] = hit.data;
    resolvedPacks[packId] = hit.name;
  }
  catalog.push({
    key: item.key,
    label: item.label,
    group: item.group,
    packs: resolvedPacks,
  });
}

const outJsonPath = path.join(rootDir, 'apps/web/app/assets/icon-packs.json');
fs.mkdirSync(path.dirname(outJsonPath), { recursive: true });
fs.writeFileSync(outJsonPath, JSON.stringify(bundledCollections));

const outTsPath = path.join(rootDir, 'apps/web/app/utils/iconCatalog.ts');
fs.mkdirSync(path.dirname(outTsPath), { recursive: true });
const tsContent = `// 自动生成文件：由 scripts/build-icon-packs.ts 从本地 @iconify-json 提取
import type { IconPack } from '@zest/shared';

export interface IconCatalogItem {
  key: string;
  label: string;
  group: string;
  packs: Record<IconPack, string>;
}

export const ICON_PACK_OPTIONS: ReadonlyArray<{
  id: IconPack;
  name: string;
  styleTag: string;
  samples: string[];
}> = [
  { id: 'lucide', name: 'Lucide 极简线性', styleTag: '线性', samples: ['utensils', 'coffee', 'car', 'home'] },
  { id: 'solar', name: 'Solar 现代双色', styleTag: '双色', samples: ['utensils', 'coffee', 'car', 'home'] },
  { id: 'fluent-emoji-flat', name: 'Fluent 彩绘扁平', styleTag: '彩绘', samples: ['utensils', 'coffee', 'car', 'home'] },
  { id: 'mingcute', name: 'MingCute 圆润填充', styleTag: '填充', samples: ['utensils', 'coffee', 'car', 'home'] },
];

export const ICON_CATALOG: readonly IconCatalogItem[] = ${JSON.stringify(catalog, null, 2)};

const CATALOG_MAP = new Map(ICON_CATALOG.map((item) => [item.key, item]));

export function resolveCategoryIcon(iconKey: string | undefined | null, pack: IconPack): string {
  const clean = (iconKey || 'tag').trim();
  if (clean.includes(':')) {
    return clean;
  }
  const entry = CATALOG_MAP.get(clean) ?? CATALOG_MAP.get('tag')!;
  const iconName = entry.packs[pack] ?? entry.packs.lucide;
  return \`\${pack}:\${iconName}\`;
}
`;
fs.writeFileSync(outTsPath, tsContent);

const kb = (fs.statSync(outJsonPath).size / 1024).toFixed(1);
console.log(`Generated ${catalog.length} semantic icons across 4 packs (${kb} KB).`);
