import type { Lang } from '../../types';
import { TransactionsLedgerView } from './TransactionsPage';

export function WithdrawalsPage({ lang = 'en' }: { lang?: Lang }) {
  return <TransactionsLedgerView mode="WITHDRAWAL" lang={lang} />;
}
