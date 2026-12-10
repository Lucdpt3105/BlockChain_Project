"use client";

import { TransactionsProvider } from "../src/context/TransactionContext";

export default function Providers({ children }) {
  return <TransactionsProvider>{children}</TransactionsProvider>;
}
