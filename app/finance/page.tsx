"use client";

import { useState, type FormEvent } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Input, Select } from "../components/ui/input";
import { Button } from "../components/ui/button";

interface TransactionItem {
  id: number;
  type: "income" | "expense";
  category: string;
  amount: number;
  description: string;
}

export default function FinancePage() {
  const [type, setType] = useState<TransactionItem["type"]>("expense");
  const [category, setCategory] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [transactions, setTransactions] = useState<TransactionItem[]>([
    { id: 1, type: "income", category: "Salary", amount: 3500, description: "Monthly salary" },
    { id: 2, type: "expense", category: "Rent", amount: 1500, description: "Monthly rent" },
    { id: 3, type: "expense", category: "Groceries", amount: 400, description: "Weekly groceries" },
  ]);

  function handleAdd(e: FormEvent) {
    e.preventDefault();
    const numeric = Number(amount);
    if (!category.trim() || !(numeric > 0)) return;
    setTransactions((prev) => [
      { id: Date.now(), type, category: category.trim(), amount: numeric, description: description.trim() },
      ...prev,
    ]);
    setCategory("");
    setAmount("");
    setDescription("");
  }

  function deleteTx(id: number) {
    setTransactions((prev) => prev.filter((tx) => tx.id !== id));
  }

  const totalIncome = transactions.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
  const totalExpense = transactions.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
  const net = totalIncome - totalExpense;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Finance Tracker</h1>
        <p className="text-sm text-muted-foreground">Track income, expenses, and net balance.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground">Income</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold text-emerald-600">${totalIncome.toFixed(2)}</p></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground">Expenses</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold text-red-600">${totalExpense.toFixed(2)}</p></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground">Net</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold">${net.toFixed(2)}</p></CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Add Transaction</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAdd} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Type</label>
              <Select value={type} onChange={(e) => setType(e.target.value as TransactionItem["type"])}>
                <option value="income">Income</option>
                <option value="expense">Expense</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Category</label>
              <Input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="e.g., Salary, Rent" required />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Amount</label>
              <Input type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" required />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Description</label>
              <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional note" />
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <Button type="submit">Add Transaction</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {transactions.length === 0 ? (
        <p className="text-sm text-muted-foreground">No transactions yet.</p>
      ) : (
        <div className="space-y-2">
          {transactions.map((tx) => (
            <Card key={tx.id}>
              <div className="flex items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{tx.category}</p>
                  {tx.description && <p className="truncate text-xs text-muted-foreground">{tx.description}</p>}
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span className={`text-sm font-semibold ${tx.type === "income" ? "text-emerald-600" : "text-red-600"}`}>
                    {tx.type === "income" ? "+" : "-"}${tx.amount.toFixed(2)}
                  </span>
                  <Button variant="outline" size="sm" onClick={() => deleteTx(tx.id)}>
                    Delete
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
