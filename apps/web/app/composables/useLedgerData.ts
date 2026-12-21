export interface AccountGroupItem {
  id: string;
  name: string;
  kind: 'asset' | 'liability';
  sortOrder: number;
}

export interface AccountItem {
  id: string;
  groupId: string;
  name: string;
  accountType: 'cash' | 'debit' | 'credit' | 'ewallet' | 'investment' | 'other';
  initialBalance: number;
  currentBalance: number;
  creditLimit: number | null;
  statementDay: number | null;
  dueDay: number | null;
  includeInNetWorth: boolean;
  icon: string;
  color: string;
  cardGradient: string;
  sortOrder: number;
  isArchived: boolean;
}

export interface CategoryItem {
  id: string;
  parentId: string | null;
  type: 'expense' | 'income';
  name: string;
  icon: string;
  color: string;
  sortOrder: number;
  isArchived: boolean;
  createdAt?: number;
  updatedAt?: number;
}

export interface TagItem {
  id: string;
  name: string;
  color: string;
  isArchived: boolean;
  deletedAt: number | null;
  usageCount: number;
}

export interface TemplateItem {
  id: string;
  name: string;
  type: 'expense' | 'income' | 'transfer';
  amount: number | null;
  feeAmount: number;
  accountId: string | null;
  targetAccountId: string | null;
  categoryId: string | null;
  tagIds: string[];
  note: string;
  sortOrder: number;
}

let categoriesLoadSeq = 0;

export function useLedgerData() {
  const api = useApiClient();

  const accountGroups = useState<AccountGroupItem[]>('zest-account-groups', () => []);
  const accounts = useState<AccountItem[]>('zest-accounts', () => []);
  const accountSummary = useState<{ totalAssets: number; totalLiabilities: number; netWorth: number }>(
    'zest-account-summary',
    () => ({ totalAssets: 0, totalLiabilities: 0, netWorth: 0 }),
  );
  const categories = useState<CategoryItem[]>('zest-categories', () => []);
  const tags = useState<TagItem[]>('zest-tags', () => []);
  const templates = useState<TemplateItem[]>('zest-templates', () => []);

  async function loadAccounts(includeArchived = false) {
    const res = await api.get<{
      groups: AccountGroupItem[];
      items: AccountItem[];
      summary: { totalAssets: number; totalLiabilities: number; netWorth: number };
    }>('/api/v1/accounts', includeArchived ? { includeArchived: 'true' } : undefined);
    accountGroups.value = res.groups;
    accounts.value = res.items;
    accountSummary.value = res.summary;
    return res;
  }

  async function loadCategories(includeArchived = true) {
    const seq = ++categoriesLoadSeq;
    const res = await api.get<{ items: CategoryItem[] }>(
      '/api/v1/categories',
      includeArchived ? { includeArchived: 'true' } : undefined,
    );
    if (seq === categoriesLoadSeq) {
      categories.value = res.items;
    }
    return res.items;
  }

  async function loadTags(includeArchived = false, includeDeleted = false) {
    const query: Record<string, string> = {};
    if (includeArchived) query.includeArchived = 'true';
    if (includeDeleted) query.includeDeleted = 'true';
    const res = await api.get<{ items: TagItem[] }>(
      '/api/v1/tags',
      Object.keys(query).length > 0 ? query : undefined,
    );
    tags.value = res.items;
    return res.items;
  }

  async function loadTemplates() {
    try {
      const res = await api.get<{ items: TemplateItem[] }>('/api/v1/templates');
      templates.value = res.items;
      return res.items;
    } catch {
      return [];
    }
  }

  async function loadCatalog(includeArchived = false) {
    await Promise.all([
      loadAccounts(includeArchived),
      loadCategories(true),
      loadTags(includeArchived),
      loadTemplates(),
    ]);
  }

  return {
    accountGroups,
    accounts,
    accountSummary,
    categories,
    tags,
    templates,
    loadAccounts,
    loadCategories,
    loadTags,
    loadTemplates,
    loadCatalog,
  };
}
