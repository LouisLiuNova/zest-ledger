export interface EditableTransaction {
  id: string;
  type: 'expense' | 'income' | 'transfer' | 'balance_adjustment' | 'adjustment' | string;
  adjustmentDirection?: 'increase' | 'decrease' | string | null;
  amount: number;
  feeAmount?: number;
  accountId: string;
  targetAccountId?: string | null;
  categoryId: string | null;
  bizDate: string;
  note?: string;
  tagIds?: string[];
  occurredAt?: number;
}

export function useTransactionActions() {
  const api = useApiClient();
  const { pushToast } = useToast();
  const { loadAccounts } = useLedgerData();
  const { openQuickAdd, closeQuickAdd, draft } = useQuickAdd();

  const deleteTarget = useState<EditableTransaction | null>('zest-tx-delete-target', () => null);
  const deleting = useState<boolean>('zest-tx-deleting', () => false);

  async function editTransaction(tx: EditableTransaction) {
    if (tx.type === 'balance_adjustment' || tx.type === 'adjustment') {
      pushToast({ message: '余额调整记录请在「账户」页使用平账功能修改' });
      return;
    }
    const normalizedType: 'expense' | 'income' | 'transfer' =
      tx.type === 'income' || tx.type === 'transfer' ? tx.type : 'expense';
    await openQuickAdd({
      editingId: tx.id,
      type: normalizedType,
      amountFen: tx.amount,
      feeFen: tx.feeAmount ?? 0,
      accountId: tx.accountId,
      targetAccountId: tx.targetAccountId || undefined,
      categoryId: tx.categoryId,
      bizDate: tx.bizDate,
      note: tx.note ?? '',
      tagIds: tx.tagIds ?? [],
    });
  }

  function requestDeleteTransaction(tx: EditableTransaction) {
    deleteTarget.value = tx;
  }

  function cancelDeleteTransaction() {
    if (deleting.value) return;
    deleteTarget.value = null;
  }

  async function confirmDeleteTransaction() {
    const target = deleteTarget.value;
    if (!target || deleting.value) return;
    deleting.value = true;
    try {
      const res = await api.del<{ ok: boolean; deleted: EditableTransaction }>(
        `/api/v1/transactions/${target.id}`,
      );
      if (draft.value.editingId === target.id) {
        closeQuickAdd();
      }
      deleteTarget.value = null;
      await loadAccounts();
      window.dispatchEvent(new CustomEvent('zest:ledger-changed'));

      if (target.type !== 'balance_adjustment' && target.type !== 'adjustment') {
        const d = res.deleted;
        pushToast(
          {
            message: '已删除该笔记录',
            actionLabel: '撤回删除',
            onAction: async () => {
              await api.post('/api/v1/transactions', {
                type: d.type,
                amount: d.amount,
                feeAmount: d.feeAmount ?? 0,
                accountId: d.accountId,
                targetAccountId: d.targetAccountId ?? null,
                categoryId: d.categoryId,
                occurredAt: d.occurredAt,
                bizDate: d.bizDate,
                note: d.note ?? '',
                tagIds: d.tagIds ?? [],
              });
              await loadAccounts();
              window.dispatchEvent(new CustomEvent('zest:ledger-changed'));
              pushToast({ message: '已恢复该笔记录', variant: 'success' });
            },
          },
          8000,
        );
      } else {
        pushToast({ message: '已删除该笔余额调整记录' });
      }
    } catch (err: unknown) {
      pushToast({
        message: err instanceof Error ? err.message : '删除失败，请重试',
        variant: 'error',
      });
    } finally {
      deleting.value = false;
    }
  }

  return {
    deleteTarget,
    deleting,
    editTransaction,
    requestDeleteTransaction,
    cancelDeleteTransaction,
    confirmDeleteTransaction,
  };
}
