export interface ToastItem {
  id: string;
  message: string;
  variant?: 'default' | 'success' | 'error';
  actionLabel?: string;
  onAction?: () => void;
}

export function useToast() {
  const toasts = useState<ToastItem[]>('zest-toasts', () => []);

  function pushToast(toast: Omit<ToastItem, 'id'>, durationMs = 4500) {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    toasts.value.push({ ...toast, id });
    if (durationMs > 0) {
      setTimeout(() => {
        toasts.value = toasts.value.filter((t) => t.id !== id);
      }, durationMs);
    }
    return id;
  }

  function dismiss(id: string) {
    toasts.value = toasts.value.filter((t) => t.id !== id);
  }

  return {
    toasts,
    pushToast,
    dismiss,
  };
}
