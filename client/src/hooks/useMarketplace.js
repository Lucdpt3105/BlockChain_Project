import { useContext } from "react";
import { TransactionContext } from "../context/TransactionContext";

export const useMarketplace = () => {
  const context = useContext(TransactionContext);
  if (!context) {
    throw new Error("useMarketplace must be used within a TransactionsProvider");
  }
  return context;
};
