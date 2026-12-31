"use client";

import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Button } from "../components/ui/button";
import { useState } from "react";

export default function FinancePage() {
  const [type, setType] = useState("expense");
  const [category, setCategory] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");

  const transactions = [
    { id: 1, type: "income", category: "Salary", amount: "$3500", description: "Monthly salary" },
    { id: 2, type: "expense", category: "Rent", amount: "$1500", description: "Monthly rent" },
    { id: 3, type: "expense", category: "Groceries", amount: "$400", description: "Weekly groceries" },
  ];

  return (
    <main className="min-h-screen bg-gray-50 py-12">
      <div className="max-w-7xl mx-auto px-4">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900">Finance Tracker</h1>
          <p className="text-gray-600">Track income, expenses, and budgets</p>
        </div>

        {/* Add Transaction Form */}
        <div className="card mb-6">
          <form className="grid grid-cols-1 gap-4 md:grid-cols-4 max-w-2xl">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm"
              >
                <option value="income">Income</option>
                <option value="expense">Expense</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
              <Input
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="e.g., Salary, Rent, Groceries, Investment"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Amount</label>
              <Input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="$0.00"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional description"
              />
            </div>
            <Button type="submit" className="mt-4 md:mt-0 col-span-4">
              Add Transaction
            </Button>
          </form>
        </div>

        {/* Transactions List */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {transactions.map((tx) => (
            <Card key={tx.id} className="border-gray-200">
              <CardHeader className="p-3">
                <CardTitle className="font-medium">{tx.category}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-gray-500">{tx.type}</p>
                <p className="mt-1 font-medium">{tx.amount}</p>
                <p className="text-xs text-gray-400">{tx.description}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </main>
  );
}