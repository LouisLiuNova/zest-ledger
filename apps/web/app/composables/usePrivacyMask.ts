import { formatFenToYuan, formatSignedFen } from '@zest/shared';

export function usePrivacyMask() {
  const masked = useState<boolean>('zest-privacy-masked', () => false);

  function setMasked(next: boolean) {
    masked.value = next;
  }

  function toggleMasked() {
    masked.value = !masked.value;
  }

  function displayAmount(fen: number, options: { withSymbol?: boolean; signed?: boolean } = {}): string {
    if (masked.value) {
      return options.withSymbol === false ? '••••' : '¥••••';
    }
    if (options.signed) {
      return formatSignedFen(fen, { withSymbol: options.withSymbol ?? true });
    }
    return formatFenToYuan(fen, { withSymbol: options.withSymbol ?? true });
  }

  return {
    masked,
    setMasked,
    toggleMasked,
    displayAmount,
  };
}
