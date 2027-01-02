"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Input, Select } from "../components/ui/input";
import { Button } from "../components/ui/button";
import { PageSkeleton } from "../components/page-skeleton";
import { useConfirm } from "../components/confirm-dialog";
import { BudgetsCard } from "../components/budgets-card";
import { readCache, writeCache } from "@/lib/client-cache";
import { cn } from "@/lib/utils";

type FinanceTab = "overview" | "accounts" | "recurring" | "transactions";

interface AccountItem {
  id: string;
  name: string;
  type: "bank" | "investment";
  balance: number;
}

interface CashItem {
  id: string;
  name: string;
  balance: number;
}

interface CardItem {
  id: string;
  name: string;
  balance: number;
  last4?: string;
}

interface RecurringItem {
  id: string;
  name: string;
  category: string;
  amount: number;
  dueDay: number;
  active: boolean;
}

interface TransactionItem {
  excludeFromStats?: boolean;
  id: string;
  type: "income" | "expense" | "transfer";
  category: string;
  amount: number;
  source: string;
  description: string;
  date?: string;
}

interface TransactionPreset {
  id: string;
  label: string;
  type: Exclude<TransactionItem["type"], "transfer">;
  category: string;
  amount: number;
  source: string;
}

const TABS: { id: FinanceTab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "accounts", label: "Accounts" },
  { id: "recurring", label: "Recurring" },
  { id: "transactions", label: "Transactions" },
];

const RECURRING_CATEGORIES = ["Rent", "MF / SIP", "Loan / EMI", "Subscription", "Utilities", "Other"];

const EXPENSE_CATEGORIES = ["Food & Drinks","Groceries","Transport & Fuel","Shopping","Rent & Housing","Bills & Utilities","Health & Fitness","Entertainment","Education","Subscriptions","Loan & EMI","Investments","Other Expenses"];
const INCOME_CATEGORIES = ["Salary","Freelance","Interest","Dividends","Refunds","Gifts","Other Income"];

const CATEGORY_COLORS: Record<string, string> = {
  "Food & Tea": "bg-amber-400/15 text-amber-300",
  "Food & Dining": "bg-orange-400/15 text-orange-300",
  Groceries: "bg-lime-400/15 text-lime-300",
  Travel: "bg-sky-400/15 text-sky-300",
  "Bills & Utilities": "bg-white/[0.06] text-zinc-400",
  Utilities: "bg-white/[0.06] text-zinc-400",
  Rent: "bg-rose-400/15 text-rose-300",
  "MF / SIP": "bg-indigo-400/15 text-indigo-300",
  "Loan / EMI": "bg-red-400/15 text-red-300",
  Subscription: "bg-purple-400/15 text-purple-300",
  Shopping: "bg-pink-400/15 text-pink-300",
  Health: "bg-teal-400/15 text-teal-300",
  Salary: "bg-emerald-400/15 text-emerald-300",
  Other: "bg-white/[0.06] text-zinc-400",
};

function CategoryBadge({ category }: { category: string }) {
  const color = CATEGORY_COLORS[category] ?? "bg-white/[0.06] text-zinc-400";
  return (
    <span className={cn("inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium", color)}>
      {category}
    </span>
  );
}

function makeTempId(): string {
  return `temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function EyeIcon({ hidden }: { hidden: boolean }) {
  if (hidden) {
    return (
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
        <path d="m1 1 22 22" />
        <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
      </svg>
    );
  }
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

interface FinanceCache {
  accounts: AccountItem[];
  cash: CashItem[];
  cards: CardItem[];
  recurring: RecurringItem[];
  transactions: TransactionItem[];
  presets: TransactionPreset[];
}

export default function FinancePage() {
  const confirm = useConfirm();
  const cached = readCache<FinanceCache>("finance");
  const [activeTab, setActiveTab] = useState<FinanceTab>("overview");
  const [hideSensitive, setHideSensitive] = useState(true);
  const [loading, setLoading] = useState(!cached);
  const [unauthorized, setUnauthorized] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openForm, setOpenForm] = useState<"none" | "account" | "cash" | "card" | "recurring" | "transaction" | "transfer">("none");

  const [accounts, setAccounts] = useState<AccountItem[]>(cached?.accounts ?? []);
  const [cashItems, setCashItems] = useState<CashItem[]>(cached?.cash ?? []);
  const [cards, setCards] = useState<CardItem[]>(cached?.cards ?? []);
  const [recurring, setRecurring] = useState<RecurringItem[]>(cached?.recurring ?? []);
  const [transactions, setTransactions] = useState<TransactionItem[]>(cached?.transactions ?? []);
  const [presets, setPresets] = useState<TransactionPreset[]>(cached?.presets ?? []);

  const [editing, setEditing] = useState<{ section: "accounts" | "cash" | "cards"; id: string; value: string } | null>(null);

  useEffect(() => {
    fetch("/api/finance", { credentials: "include" })
      .then(async (res) => {
        if (res.status === 401) {
          setUnauthorized(true);
          return;
        }
        if (!res.ok) throw new Error("Failed to load finance data");
        const data = await res.json();
        const next: FinanceCache = {
          accounts: data.accounts ?? [],
          cash: data.cash ?? [],
          cards: data.cards ?? [],
          recurring: data.recurring ?? [],
          transactions: data.transactions ?? [],
          presets: data.presets ?? [],
        };
        writeCache("finance", next);
        setAccounts(next.accounts);
        setCashItems(next.cash);
        setCards(next.cards);
        setRecurring(next.recurring);
        setTransactions(next.transactions);
        setPresets(next.presets);
      })
      .catch((err) => {
        if (!cached) setError(err instanceof Error ? err.message : "Failed to load finance data");
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!loading) {
      writeCache<FinanceCache>("finance", {
        accounts,
        cash: cashItems,
        cards,
        recurring,
        transactions,
        presets,
      });
    }
  }, [accounts, cashItems, cards, recurring, transactions, presets, loading]);

  const [accName, setAccName] = useState("");
  const [accType, setAccType] = useState<AccountItem["type"]>("bank");
  const [accBalance, setAccBalance] = useState("");

  const [cashName, setCashName] = useState("");
  const [cashBalance, setCashBalance] = useState("");

  const [cardName, setCardName] = useState("");
  const [cardBalance, setCardBalance] = useState("");
  const [cardLast4, setCardLast4] = useState("");

  const [recName, setRecName] = useState("");
  const [recCategory, setRecCategory] = useState("Rent");
  const [recAmount, setRecAmount] = useState("");
  const [recDueDay, setRecDueDay] = useState("1");

  const [txType, setTxType] = useState<Exclude<TransactionItem["type"], "transfer">>("expense");
  const [excludeFromStats,setExcludeFromStats] = useState(false);
  const [txCategory, setTxCategory] = useState("Food & Drinks");
  const [txAmount, setTxAmount] = useState("");
  const [txSource, setTxSource] = useState("");
  const [txDescription, setTxDescription] = useState("");
  const [txDate, setTxDate] = useState("");

  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [editType, setEditType] = useState<Exclude<TransactionItem["type"], "transfer">>("expense");
  const [editCategory, setEditCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [editAmount, setEditAmount] = useState("");
  const [editSource, setEditSource] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editExclude, setEditExclude] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  const [transferFrom, setTransferFrom] = useState("");
  const [transferTo, setTransferTo] = useState("");
  const [transferAmount, setTransferAmount] = useState("");
  const [transferNote, setTransferNote] = useState("");
  const [transferring, setTransferring] = useState(false);
  const transferSources = [...accounts.map(a => ({ id: "account:" + a.id, name: a.name })), ...cashItems.map(a => ({ id: "cash:" + a.id, name: a.name }))];

  async function addTransfer(e: FormEvent) {
    e.preventDefault();
    if (transferring) return;
    setTransferring(true);
    setError(null);
    try {
      const res = await fetch("/api/finance", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "transfer", from: transferFrom, to: transferTo, amount: Number(transferAmount), description: transferNote }) });
      if (!res.ok) throw new Error("Could not save transfer.");
      const created: TransactionItem = await res.json();
      setTransactions(prev => [created, ...prev]);
      await refreshBalances();
      setTransferAmount("");
      setTransferNote("");
      setOpenForm("none");
    } catch { setError("Could not save transfer."); }
    finally { setTransferring(false); }
  }

  const [showPresetForm, setShowPresetForm] = useState(false);
  const [presetLabel, setPresetLabel] = useState("");
  const [presetType, setPresetType] = useState<Exclude<TransactionItem["type"], "transfer">>("expense");
  const [presetCategory, setPresetCategory] = useState("Food & Drinks");
  const [presetAmount, setPresetAmount] = useState("");
  const [presetSource, setPresetSource] = useState("");
  const [lastLogged, setLastLogged] = useState<string | null>(null);

  const fmt = (value: number) =>
    hideSensitive
      ? "₹ ———"
      : `₹${value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const bankTotal = accounts.filter((a) => a.type === "bank").reduce((s, a) => s + a.balance, 0);
  const investmentTotal = accounts.filter((a) => a.type === "investment").reduce((s, a) => s + a.balance, 0);
  const accountsTotal = bankTotal + investmentTotal;
  const cashTotal = cashItems.reduce((s, c) => s + c.balance, 0);
  const cardsDueTotal = cards.reduce((s, c) => s + c.balance, 0);
  const totalAssets = accountsTotal + cashTotal;
  const netWorth = totalAssets - cardsDueTotal;
  const monthlyRecurringTotal = recurring.filter((r) => r.active).reduce((s, r) => s + r.amount, 0);
  const totalIncome = transactions.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
  const totalExpense = transactions.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);

  const allSources = [
    ...accounts.map((a) => a.name),
    ...cashItems.map((c) => c.name),
    ...cards.map((c) => c.name),
  ];
  const activeTxSource = allSources.includes(txSource) ? txSource : allSources[0] ?? "";

  function switchTab(tab: FinanceTab) {
    setActiveTab(tab);
    setOpenForm("none");
    setShowPresetForm(false);
    setEditing(null);
    setLastLogged(null);
  }

  async function refreshBalances() {
    try {
      const res = await fetch("/api/finance", { credentials: "include", cache: "no-store" });
      if (!res.ok) throw new Error("Could not refresh balances.");
      const data: FinanceCache = await res.json();
      setAccounts(data.accounts);
      setCashItems(data.cash);
      setCards(data.cards);
    } catch {
      setError("Transaction saved, but balances could not be refreshed. Reload the page.");
    }
  }

  const [details,setDetails] = useState<{history: {id:string;actual_balance:string;adjustment:string;reconciled_at:string}[];activity:{id:string;type:string;amount:string;category:string;description:string}[]}|null>(null);
  const [requestId,setRequestId] = useState("");
  function openReconcile(section:"accounts"|"cash", item:{id:string;balance:number}) {
    setCatchups([]);setDetails(null);setRequestId(crypto.randomUUID());setCatchType("expense");setCatchCategory(EXPENSE_CATEGORIES[0]);setCatchAmount("");setCatchNote("");
    setEditing({section,id:item.id,value:String(item.balance)});
    fetch("/api/finance?history="+encodeURIComponent(item.id)+"&accountKind="+(section==="accounts"?"account":"cash"),{credentials:"include"}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(setDetails).catch(()=>setError("Could not load account history."));
  }
  function categoriesFor(type:string) {
    return [...new Set([...(type==="income"?INCOME_CATEGORIES:EXPENSE_CATEGORIES),...transactions.filter(t=>t.type===type).map(t=>t.category),...presets.filter(p=>p.type===type).map(p=>p.category)].filter(Boolean))];
  }
  function chooseCategory(value:string, setter:(v:string)=>void) {
    if(value==="__custom__") {const name=window.prompt("New category name")?.trim();if(name&&name.length<=80)setter(name);}
    else setter(value);
  }
  const [catchups, setCatchups] = useState<{type:string;amount:number;category:string;note:string}[]>([]);
  const [reconcileBusy,setReconcileBusy] = useState(false);
  const [catchAmount,setCatchAmount] = useState("");
  const [catchNote,setCatchNote] = useState("");
  const [catchCategory,setCatchCategory] = useState("Other");
  const [catchType,setCatchType] = useState("expense");
  const selectedBalance = editing ? (editing.section === "accounts" ? accounts : editing.section === "cash" ? cashItems : cards).find(a=>a.id===editing.id)?.balance ?? 0 : 0;
  const difference = Math.round((Number(editing?.value)-selectedBalance-catchups.reduce((sum,e)=>sum+(e.type==="income"?e.amount:-e.amount),0))*100)/100;
  const reconcilePanel = editing && editing.section !== "cards" ? (<div className="grid gap-4 min-w-48 rounded-xl border p-4">
  <div><p className="text-xs text-muted-foreground">Recorded balance</p><p className="text-xl font-semibold">₹{selectedBalance.toFixed(2)}</p><p className="mt-3 text-sm text-muted-foreground">Remaining difference</p><p className="text-2xl font-semibold">₹{difference.toFixed(2)}</p></div>
  <progress className="w-full" max={1} value={difference===0?1:Math.max(0,1-Math.abs(difference)/Math.max(0.01,Math.abs(Number(editing.value)-selectedBalance)))}/>
  <details><summary>Account history</summary>{details?.history.map(h=><p key={h.id}>{new Date(h.reconciled_at).toLocaleDateString()} · ₹{h.actual_balance} · Adjustment ₹{h.adjustment}</p>)}{details?.activity.map(t=><p key={t.id}>{t.description||t.category} · {t.type} ₹{t.amount}</p>)}</details>
  <Select value={catchType} onChange={e=>{setCatchType(e.target.value);setCatchCategory(categoriesFor(e.target.value)[0]);}}><option value="expense">Expense</option><option value="income">Income</option></Select>
  <Input type="number" step="0.01" placeholder="Forgotten amount" value={catchAmount} onChange={e=>setCatchAmount(e.target.value)}/>
  <Select value={catchCategory} onChange={e=>chooseCategory(e.target.value,setCatchCategory)}>{[...new Set([...categoriesFor(catchType),catchCategory]),"__custom__"].map(c=><option key={c} value={c}>{c==="__custom__"?"+ Custom category":c}</option>)}</Select>
  <Input placeholder="Note" value={catchNote} onChange={e=>{const n=e.target.value;setCatchNote(n);if(catchType==="income"){if(/salary/i.test(n))setCatchCategory("Salary");else if(/refund/i.test(n))setCatchCategory("Refunds");}else if(/tea|coffee|food|dinner|lunch/i.test(n))setCatchCategory("Food & Drinks");else if(/fuel|bus|train|cab/i.test(n))setCatchCategory("Transport & Fuel");else if(/grocery|milk/i.test(n))setCatchCategory("Groceries");}}/>
  <Button size="sm" disabled={reconcileBusy} onClick={()=>{if(Number(catchAmount)>0){setCatchups([...catchups,{type:catchType,amount:Number(catchAmount),category:catchCategory,note:catchNote}]);setCatchAmount("");setCatchNote("");}}}>Add forgotten transaction</Button>
  {catchups.map((e,i)=><div key={i}>{e.type} ₹{e.amount} {e.note} <button onClick={()=>setCatchups(catchups.filter((_,j)=>i!==j))}>Remove</button></div>)}
</div>) : null;
  async function saveBalance() {
    if (!editing) return;
    const value = Number(editing.value);
    if (Number.isNaN(value)) {
      setEditing(null);
      return;
    }
    const kind = editing.section === "accounts" ? "account" : editing.section === "cash" ? "cash" : "card";
    if (kind !== "card") {
      if (reconcileBusy || !editing.value.trim() || !Number.isFinite(value)) return;
      if (difference !== 0 && !window.confirm("Record remaining difference as a balance adjustment?")) return;
      setReconcileBusy(true);
      try {
        const res = await fetch("/api/finance", {method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind:"reconcile",id:editing.id,accountKind:kind,expected:selectedBalance,actual:value,entries:catchups,adjust:difference!==0,requestId})});
        if (!res.ok) throw new Error("Reconciliation failed. Refresh and retry.");
        await refreshBalances();
        const data = await fetch("/api/finance",{credentials:"include",cache:"no-store"}).then(r=>r.json());
        if (Array.isArray(data.transactions)) setTransactions(data.transactions);
        setEditing(null); setCatchups([]);
      } catch { setError("Could not reconcile balance. Refresh before retrying."); } finally {setReconcileBusy(false);}
      return;
    }
    const res = await fetch("/api/finance", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ kind, id: editing.id, balance: value }),
    });
    if (!res.ok) {
      setError("Could not update balance.");
      return;
    }
    if (editing.section === "accounts") {
      setAccounts((prev) => prev.map((a) => (a.id === editing.id ? { ...a, balance: value } : a)));
    } else if (editing.section === "cash") {
      setCashItems((prev) => prev.map((c) => (c.id === editing.id ? { ...c, balance: value } : c)));
    } else {
      setCards((prev) => prev.map((c) => (c.id === editing.id ? { ...c, balance: value } : c)));
    }
    setEditing(null);
  }

  async function deleteItem(kind: "account" | "cash" | "card" | "recurring" | "transaction" | "preset", id: string) {
    const ok = await confirm(`Delete this ${kind}?`, "This action cannot be undone.");
    if (!ok) return;
    setError(null);
    if (id.startsWith("temp-")) {
      if (kind === "transaction") setTransactions((prev) => prev.filter((t) => t.id !== id));
      return;
    }
    const res = await fetch(`/api/finance?kind=${kind}&id=${encodeURIComponent(id)}`, {
      method: "DELETE",
      credentials: "include",
    });
    if (!res.ok) {
      setError("Could not delete item.");
      return;
    }
    if (kind === "account") setAccounts((prev) => prev.filter((a) => a.id !== id));
    else if (kind === "cash") setCashItems((prev) => prev.filter((c) => c.id !== id));
    else if (kind === "card") setCards((prev) => prev.filter((c) => c.id !== id));
    else if (kind === "recurring") setRecurring((prev) => prev.filter((r) => r.id !== id));
    else if (kind === "transaction") {
      setTransactions((prev) => prev.filter((t) => t.id !== id));
      await refreshBalances();
    }
    else setPresets((prev) => prev.filter((p) => p.id !== id));
  }

  async function toggleRecurring(item: RecurringItem) {
    setError(null);
    const next = !item.active;
    setRecurring((prev) => prev.map((r) => (r.id === item.id ? { ...r, active: next } : r)));
    try {
      const res = await fetch("/api/finance", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ kind: "recurring", id: item.id, active: next }),
      });
      if (!res.ok) throw new Error("Could not update recurring item.");
    } catch {
      setRecurring((prev) => prev.map((r) => (r.id === item.id ? { ...r, active: item.active } : r)));
      setError("Could not update recurring item.");
    }
  }

  async function handleAddAccount(e: FormEvent) {
    e.preventDefault();
    const balance = Number(accBalance);
    if (!accName.trim() || Number.isNaN(balance)) return;
    setError(null);
    const res = await fetch("/api/finance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ kind: "account", name: accName.trim(), type: accType, balance }),
    });
    if (!res.ok) {
      setError("Could not save account.");
      return;
    }
    const created: AccountItem = await res.json();
    setAccounts((prev) => [...prev, created]);
    setAccName("");
    setAccBalance("");
    setOpenForm("none");
  }

  async function handleAddCash(e: FormEvent) {
    e.preventDefault();
    const balance = Number(cashBalance);
    if (!cashName.trim() || Number.isNaN(balance)) return;
    setError(null);
    const res = await fetch("/api/finance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ kind: "cash", name: cashName.trim(), balance }),
    });
    if (!res.ok) {
      setError("Could not save cash wallet.");
      return;
    }
    const created: CashItem = await res.json();
    setCashItems((prev) => [...prev, created]);
    setCashName("");
    setCashBalance("");
    setOpenForm("none");
  }

  async function handleAddCard(e: FormEvent) {
    e.preventDefault();
    const balance = Number(cardBalance);
    if (!cardName.trim() || Number.isNaN(balance)) return;
    setError(null);
    const res = await fetch("/api/finance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ kind: "card", name: cardName.trim(), balance, last4: cardLast4.trim() || undefined }),
    });
    if (!res.ok) {
      setError("Could not save card.");
      return;
    }
    const created: CardItem = await res.json();
    setCards((prev) => [...prev, created]);
    setCardName("");
    setCardBalance("");
    setCardLast4("");
    setOpenForm("none");
  }

  async function handleAddRecurring(e: FormEvent) {
    e.preventDefault();
    const amount = Number(recAmount);
    const dueDay = Math.min(31, Math.max(1, Number(recDueDay) || 1));
    if (!recName.trim() || !(amount > 0)) return;
    setError(null);
    const res = await fetch("/api/finance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ kind: "recurring", name: recName.trim(), category: recCategory, amount, dueDay }),
    });
    if (!res.ok) {
      setError("Could not save recurring payment.");
      return;
    }
    const created: RecurringItem = await res.json();
    setRecurring((prev) => [...prev, created]);
    setRecName("");
    setRecAmount("");
    setRecDueDay("1");
    setOpenForm("none");
  }

  useEffect(() => {
    function onNew() {
      setActiveTab("transactions");
      setShowPresetForm(false);
      setEditing(null);
      setOpenForm("transaction");
    }
    function onEscape() {
      setOpenForm("none");
      setShowPresetForm(false);
      setEditing(null);
    }
    window.addEventListener("selfos:new", onNew);
    window.addEventListener("selfos:escape", onEscape);
    return () => {
      window.removeEventListener("selfos:new", onNew);
      window.removeEventListener("selfos:escape", onEscape);
    };
  }, []);

  async function toggleStats(tx: TransactionItem) {
    try {
      const res = await fetch("/api/finance", {method:"PATCH",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind:"transaction",id:tx.id,excludeFromStats:!tx.excludeFromStats})});
      if (!res.ok) throw Error();
      const updated = await res.json();
      setTransactions(prev=>prev.map(t=>t.id===tx.id?{...t,excludeFromStats:updated.excludeFromStats}:t));
    } catch {setError("Could not update statistics preference.");}
  }
  function beginEditTx(tx: TransactionItem) {
    setEditingTxId(tx.id);
    setEditType(tx.type === "income" ? "income" : "expense");
    setEditCategory(tx.category);
    setEditAmount(String(tx.amount));
    setEditSource(tx.source);
    setEditDescription(tx.description);
    setEditDate(tx.date || "");
    setEditExclude(Boolean(tx.excludeFromStats));
  }

  async function handleSaveEditTx(e: FormEvent, tx: TransactionItem) {
    e.preventDefault();
    if (savingEdit) return;
    const isTransfer = tx.type === "transfer";
    const amount = Number(editAmount);
    if (!isTransfer && !(amount > 0)) {
      setError("Amount must be greater than 0.");
      return;
    }
    setSavingEdit(true);
    setError(null);
    try {
      const payload = isTransfer
        ? { kind: "transaction", id: tx.id, description: editDescription.trim(), date: editDate || undefined }
        : {
            kind: "transaction",
            id: tx.id,
            type: editType,
            category: editCategory,
            amount,
            source: editSource,
            description: editDescription.trim(),
            date: editDate || undefined,
            excludeFromStats: editType === "expense" && editExclude,
          };
      const res = await fetch("/api/finance", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Could not update transaction.");
      const updated: TransactionItem = await res.json();
      setTransactions((prev) => prev.map((t) => (t.id === tx.id ? { ...t, ...updated } : t)));
      setEditingTxId(null);
      await refreshBalances();
    } catch {
      setError("Could not update transaction.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleAddTransaction(e: FormEvent) {
    e.preventDefault();
    const amount = Number(txAmount);
    if (!(amount > 0)) return;
    setError(null);
    const payload = {
      kind: "transaction",
      type: txType,
      category: txCategory,
      amount,
      source: activeTxSource,
      description: txDescription.trim(),
      date: txDate || undefined,
      excludeFromStats: txType === "expense" && excludeFromStats,
    };
    const tempId = makeTempId();
    const optimistic: TransactionItem = { id: tempId, type: txType, category: txCategory, amount, source: activeTxSource, description: payload.description, date: txDate || "", excludeFromStats: payload.excludeFromStats };

    setTransactions((prev) => [optimistic, ...prev]);
    setTxCategory(categoriesFor(txType)[0]);
    setTxAmount("");
    setTxDescription("");
    setTxDate("");
    setExcludeFromStats(false);
    setOpenForm("none");

    try {
      const res = await fetch("/api/finance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Could not save transaction.");
      const created: TransactionItem = await res.json();
      setTransactions((prev) => prev.map((t) => (t.id === tempId ? created : t)));
      await refreshBalances();
    } catch {
      setTransactions((prev) => prev.filter((t) => t.id !== tempId));
      setError("Could not save transaction.");
    }
  }

  async function logPreset(preset: TransactionPreset) {
    setError(null);
    const source = allSources.includes(preset.source) ? preset.source : activeTxSource;
    const tempId = makeTempId();
    const optimistic: TransactionItem = {
      id: tempId,
      type: preset.type,
      category: preset.category,
      amount: preset.amount,
      source,
      description: preset.label,
    };

    setTransactions((prev) => [optimistic, ...prev]);
    setLastLogged(`Logged ${preset.label} (${fmt(preset.amount)})`);

    try {
      const res = await fetch("/api/finance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          kind: "transaction",
          type: preset.type,
          category: preset.category,
          amount: preset.amount,
          source,
          description: preset.label,
        }),
      });
      if (!res.ok) throw new Error("Could not log preset.");
      const created: TransactionItem = await res.json();
      setTransactions((prev) => prev.map((t) => (t.id === tempId ? created : t)));
      await refreshBalances();
    } catch {
      setTransactions((prev) => prev.filter((t) => t.id !== tempId));
      setLastLogged(null);
      setError("Could not log preset.");
    }
  }

  async function handleAddPreset(e: FormEvent) {
    e.preventDefault();
    const amount = Number(presetAmount);
    if (!presetLabel.trim() || !(amount > 0)) return;
    setError(null);
    const source = allSources.includes(presetSource) ? presetSource : activeTxSource;
    const res = await fetch("/api/finance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        kind: "preset",
        label: presetLabel.trim(),
        type: presetType,
        category: presetCategory,
        amount,
        source,
      }),
    });
    if (!res.ok) {
      setError("Could not save preset.");
      return;
    }
    const created: TransactionPreset = await res.json();
    setPresets((prev) => [...prev, created]);
    setPresetLabel("");
    setPresetCategory(categoriesFor(presetType)[0]);
    setPresetAmount("");
    setShowPresetForm(false);
  }

  if (loading) {
    return <PageSkeleton title="Finance" />;
  }

  if (unauthorized) {
    return (
      <Card className="max-w-md">
        <CardContent className="space-y-3 p-6">
          <h1 className="text-lg font-semibold">Sign in to track Finance</h1>
          <p className="text-sm text-muted-foreground">
            Your accounts, recurring bills, presets, and transactions are saved securely to your account in Neon.
          </p>
          <Link href="/login">
            <Button size="sm">Sign In</Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <p className="rounded-lg border border-red-400/20 bg-red-400/10 px-3 py-2 text-xs text-red-300" role="alert">
          {error}
        </p>
      )}
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Finance</h1>
          <p className="text-sm text-muted-foreground">Track accounts, cash, cards, recurring bills, and transactions.</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setHideSensitive((v) => !v);
            setLastLogged(null);
          }}
          aria-label={hideSensitive ? "Show amounts" : "Hide amounts"}
          title={hideSensitive ? "Show sensitive amounts" : "Hide sensitive amounts"}
          className="shrink-0 gap-2"
        >
          <EyeIcon hidden={hideSensitive} />
          <span className="hidden sm:inline">{hideSensitive ? "Show" : "Hide"}</span>
        </Button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 overflow-x-auto border-b border-border pb-px">
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => switchTab(tab.id)}
              className={cn(
                "shrink-0 cursor-pointer border-b-2 px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Overview Tab */}
      {activeTab === "overview" && (
        <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Card>
            <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground">Total Assets</CardTitle></CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{fmt(totalAssets)}</p>
              <p className="mt-1 text-xs text-muted-foreground">Accounts + Cash (net after cards: {fmt(netWorth)})</p>
            </CardContent>
          </Card>
          <Card className="cursor-pointer transition-colors hover:border-primary/40" onClick={() => switchTab("accounts")}>
            <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground">Accounts Total</CardTitle></CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{fmt(accountsTotal)}</p>
              <p className="mt-1 text-xs text-muted-foreground">Bank {fmt(bankTotal)} · MF {fmt(investmentTotal)}</p>
            </CardContent>
          </Card>
          <Card className="cursor-pointer transition-colors hover:border-primary/40" onClick={() => switchTab("accounts")}>
            <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground">Cash</CardTitle></CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{fmt(cashTotal)}</p>
              <p className="mt-1 text-xs text-muted-foreground">{cashItems.length} wallets</p>
            </CardContent>
          </Card>
          <Card className="cursor-pointer transition-colors hover:border-primary/40" onClick={() => switchTab("accounts")}>
            <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground">Cards Due</CardTitle></CardHeader>
            <CardContent>
              <p className="text-2xl font-bold tabular-nums text-amber-400">{fmt(cardsDueTotal)}</p>
              <p className="mt-1 text-xs text-muted-foreground">{cards.length} cards</p>
            </CardContent>
          </Card>
          <Card className="cursor-pointer transition-colors hover:border-primary/40" onClick={() => switchTab("recurring")}>
            <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground">Monthly Recurring</CardTitle></CardHeader>
            <CardContent>
              <p className="text-2xl font-bold tabular-nums text-red-400">{fmt(monthlyRecurringTotal)}</p>
              <p className="mt-1 text-xs text-muted-foreground">{recurring.filter((r) => r.active).length} active bills</p>
            </CardContent>
          </Card>
          <Card className="cursor-pointer transition-colors hover:border-primary/40" onClick={() => switchTab("transactions")}>
            <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground">This Month Flow</CardTitle></CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{fmt(totalIncome - totalExpense)}</p>
              <p className="mt-1 text-xs text-muted-foreground">In {fmt(totalIncome)} · Out {fmt(totalExpense)}</p>
            </CardContent>
          </Card>
        </div>
        <BudgetsCard
          categories={EXPENSE_CATEGORIES}
          hidden={hideSensitive}
          onExportCsv={() => {
            const esc = (v: string | number) => `"${String(v ?? "").replaceAll('"', '""')}"`;
            const header = ["Type", "Category", "Amount", "Source", "Description"].join(",");
            const rows = transactions.map((t) => [t.type, t.category, t.amount, t.source, t.description].map(esc).join(","));
            const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `selfos-finance-${new Date().toISOString().slice(0, 7)}.csv`;
            a.click();
            URL.revokeObjectURL(url);
          }}
        />
        </div>
      )}

      {/* Accounts Tab (Bank/MF Accounts, Cash, and Cards as separate sections) */}
      {activeTab === "accounts" && (
        <div className="space-y-8">
          {/* Bank & Investment Accounts */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold">Bank & Investment Accounts</h2>
                <p className="text-xs text-muted-foreground">Total: <span className="font-medium text-foreground">{fmt(accountsTotal)}</span></p>
              </div>
              <Button size="sm" onClick={() => setOpenForm(openForm === "account" ? "none" : "account")}>
                {openForm === "account" ? "Cancel" : "+ Add Account"}
              </Button>
            </div>

            {openForm === "account" && (
              <Card>
                <CardContent className="pt-5">
                  <form onSubmit={handleAddAccount} className="grid gap-3 sm:grid-cols-3">
                    <Input value={accName} onChange={(e) => setAccName(e.target.value)} placeholder="Account name" required />
                    <Select value={accType} onChange={(e) => setAccType(e.target.value as AccountItem["type"])}>
                      <option value="bank">Bank Account</option>
                      <option value="investment">Investment / MF</option>
                    </Select>
                    <Input type="number" step="0.01" value={accBalance} onChange={(e) => setAccBalance(e.target.value)} placeholder="Balance (₹)" required />
                    <div className="sm:col-span-3"><Button type="submit" size="sm">Save Account</Button></div>
                  </form>
                </CardContent>
              </Card>
            )}

            {accounts.length === 0 ? (
              <p className="text-sm text-muted-foreground">No accounts yet.</p>
            ) : (
              <div className="space-y-2">
                {accounts.map((acc) => (
                  <Card key={acc.id}>
                    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div>
                        <p className="text-sm font-medium">{acc.name}</p>
                        <p className="text-xs text-muted-foreground">{acc.type === "bank" ? "Bank Account" : "Investment / MF"}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        {editing?.section === "accounts" && editing.id === acc.id ? (
                          <>
                            <Input type="number" step="0.01" className="w-28" value={editing.value} onChange={(e) => {setEditing({...editing,value:e.target.value});if(editing.section!=="cards"){const type=Number(e.target.value)>selectedBalance?"income":"expense";setCatchType(type);setCatchCategory(categoriesFor(type)[0]);}}} autoFocus />
                            {reconcilePanel}<Button size="sm" disabled={reconcileBusy} onClick={saveBalance}>Confirm reconciliation</Button>
                            <Button variant="outline" size="sm" onClick={() => {setEditing(null);setCatchups([]);}}>Cancel</Button>
                          </>
                        ) : (
                          <>
                            <span className="text-sm font-semibold">{fmt(acc.balance)}</span>
                            <Button variant="secondary" size="sm" onClick={() => openReconcile("accounts",acc)}>Reconcile</Button>
                            <Button variant="outline" size="sm" onClick={() => deleteItem("account", acc.id)}>Delete</Button>
                          </>
                        )}
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>

          {/* Cash */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold">Cash</h2>
                <p className="text-xs text-muted-foreground">Total: <span className="font-medium text-foreground">{fmt(cashTotal)}</span></p>
              </div>
              <Button size="sm" onClick={() => setOpenForm(openForm === "cash" ? "none" : "cash")}>
                {openForm === "cash" ? "Cancel" : "+ Add Cash"}
              </Button>
            </div>

            {openForm === "cash" && (
              <Card>
                <CardContent className="pt-5">
                  <form onSubmit={handleAddCash} className="grid gap-3 sm:grid-cols-2">
                    <Input value={cashName} onChange={(e) => setCashName(e.target.value)} placeholder="e.g., Wallet, Home reserve" required />
                    <Input type="number" step="0.01" value={cashBalance} onChange={(e) => setCashBalance(e.target.value)} placeholder="Amount (₹)" required />
                    <div className="sm:col-span-2"><Button type="submit" size="sm">Save Cash</Button></div>
                  </form>
                </CardContent>
              </Card>
            )}

            {cashItems.length === 0 ? (
              <p className="text-sm text-muted-foreground">No cash wallets yet.</p>
            ) : (
              <div className="space-y-2">
                {cashItems.map((item) => (
                  <Card key={item.id}>
                    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <p className="text-sm font-medium">{item.name}</p>
                      <div className="flex items-center gap-2">
                        {editing?.section === "cash" && editing.id === item.id ? (
                          <>
                            <Input type="number" step="0.01" className="w-28" value={editing.value} onChange={(e) => {setEditing({...editing,value:e.target.value});if(editing.section!=="cards"){const type=Number(e.target.value)>selectedBalance?"income":"expense";setCatchType(type);setCatchCategory(categoriesFor(type)[0]);}}} autoFocus />
                            {reconcilePanel}<Button size="sm" disabled={reconcileBusy} onClick={saveBalance}>Confirm reconciliation</Button>
                            <Button variant="outline" size="sm" onClick={() => {setEditing(null);setCatchups([]);}}>Cancel</Button>
                          </>
                        ) : (
                          <>
                            <span className="text-sm font-semibold">{fmt(item.balance)}</span>
                            <Button variant="secondary" size="sm" onClick={() => openReconcile("cash",item)}>Reconcile</Button>
                            <Button variant="outline" size="sm" onClick={() => deleteItem("cash", item.id)}>Delete</Button>
                          </>
                        )}
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>

          {/* Cards (Due / Liabilities) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold">Cards</h2>
                <p className="text-xs text-muted-foreground">Total Due: <span className="font-medium tabular-nums text-amber-400">{fmt(cardsDueTotal)}</span></p>
              </div>
              <Button size="sm" onClick={() => setOpenForm(openForm === "card" ? "none" : "card")}>
                {openForm === "card" ? "Cancel" : "+ Add Card"}
              </Button>
            </div>

            {openForm === "card" && (
              <Card>
                <CardContent className="pt-5">
                  <form onSubmit={handleAddCard} className="grid gap-3 sm:grid-cols-3">
                    <Input value={cardName} onChange={(e) => setCardName(e.target.value)} placeholder="Card name" required />
                    <Input type="number" step="0.01" value={cardBalance} onChange={(e) => setCardBalance(e.target.value)} placeholder="Current due (₹)" required />
                    <Input value={cardLast4} onChange={(e) => setCardLast4(e.target.value)} placeholder="Last 4 digits (optional)" maxLength={4} />
                    <div className="sm:col-span-3"><Button type="submit" size="sm">Save Card</Button></div>
                  </form>
                </CardContent>
              </Card>
            )}

            {cards.length === 0 ? (
              <p className="text-sm text-muted-foreground">No cards yet.</p>
            ) : (
              <div className="space-y-2">
                {cards.map((card) => (
                  <Card key={card.id}>
                    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div>
                        <p className="text-sm font-medium">{card.name}</p>
                        {card.last4 && (
                          <p className="text-xs text-muted-foreground">{hideSensitive ? "•••• ••••" : `•••• ${card.last4}`}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {editing?.section === "cards" && editing.id === card.id ? (
                          <>
                            <Input type="number" step="0.01" className="w-28" value={editing.value} onChange={(e) => {setEditing({...editing,value:e.target.value});if(editing.section!=="cards"){const type=Number(e.target.value)>selectedBalance?"income":"expense";setCatchType(type);setCatchCategory(categoriesFor(type)[0]);}}} autoFocus />
                            <Button size="sm" onClick={saveBalance}>Save</Button>
                            <Button variant="outline" size="sm" onClick={() => {setEditing(null);setCatchups([]);}}>Cancel</Button>
                          </>
                        ) : (
                          <>
                            <span className="text-sm font-semibold tabular-nums text-amber-400">{fmt(card.balance)}</span>
                            <Button variant="secondary" size="sm" onClick={() => setEditing({ section: "cards", id: card.id, value: String(card.balance) })}>Edit</Button>
                            <Button variant="outline" size="sm" onClick={() => deleteItem("card", card.id)}>Delete</Button>
                          </>
                        )}
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Recurring Tab */}
      {activeTab === "recurring" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              Monthly Total: <span className="font-semibold tabular-nums text-red-400">{fmt(monthlyRecurringTotal)}/mo</span>
            </p>
            <Button size="sm" onClick={() => setOpenForm(openForm === "recurring" ? "none" : "recurring")}>
              {openForm === "recurring" ? "Cancel" : "+ Add Recurring"}
            </Button>
          </div>

          {openForm === "recurring" && (
            <Card>
              <CardContent className="pt-5">
                <form onSubmit={handleAddRecurring} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Input value={recName} onChange={(e) => setRecName(e.target.value)} placeholder="e.g., Rent, SIP, Loan" required />
                  <Select value={recCategory} onChange={(e) => setRecCategory(e.target.value)}>
                    {RECURRING_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c==="__custom__"?"+ Custom category":c}</option>
                    ))}
                  </Select>
                  <Input type="number" min="0.01" step="0.01" value={recAmount} onChange={(e) => setRecAmount(e.target.value)} placeholder="Amount / month (₹)" required />
                  <Input type="number" min="1" max="31" value={recDueDay} onChange={(e) => setRecDueDay(e.target.value)} placeholder="Due day" />
                  <div className="sm:col-span-2 lg:col-span-4"><Button type="submit" size="sm">Save Recurring</Button></div>
                </form>
              </CardContent>
            </Card>
          )}

          {recurring.length === 0 ? (
            <p className="text-sm text-muted-foreground">No recurring payments yet. Click &ldquo;+ Add Recurring&rdquo; to add one.</p>
          ) : (
            <div className="space-y-2">
              {recurring.map((item) => (
                <Card key={item.id}>
                  <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div className="space-y-1">
                      <p className={cn("text-sm font-medium", !item.active ? "text-muted-foreground line-through" : undefined)}>{item.name}</p>
                      <div className="flex items-center gap-2">
                        <CategoryBadge category={item.category} />
                        <span className="text-xs text-muted-foreground">Due day {item.dueDay}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={cn("text-sm font-semibold tabular-nums", item.active ? "text-red-400" : "text-muted-foreground")}>
                        {fmt(item.amount)}/mo
                      </span>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => toggleRecurring(item)}
                      >
                        {item.active ? "Pause" : "Resume"}
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => deleteItem("recurring", item.id)}>Delete</Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Transactions Tab */}
      {activeTab === "transactions" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              In <span className="font-semibold tabular-nums text-emerald-400">{fmt(totalIncome)}</span> · Out{" "}
              <span className="font-semibold tabular-nums text-red-400">{fmt(totalExpense)}</span>
            </p>
            <Button size="sm" variant="outline" onClick={() => setOpenForm(openForm === "transfer" ? "none" : "transfer")}>+ Transfer</Button>
            <Button size="sm" onClick={() => setOpenForm(openForm === "transaction" ? "none" : "transaction")}>
              {openForm === "transaction" ? "Cancel" : "+ Add Transaction"}
            </Button>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">1-click log:</span>
              {presets.map((preset) => (
                <div key={preset.id} className="inline-flex items-center overflow-hidden rounded-md border border-input bg-card">
                  <button
                    type="button"
                    onClick={() => logPreset(preset)}
                    className="cursor-pointer px-2.5 py-1 text-xs font-medium transition-colors hover:bg-accent"
                  >
                    {preset.label} · {hideSensitive ? "₹ ———" : `₹${preset.amount}`}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteItem("preset", preset.id)}
                    aria-label={`Remove ${preset.label} preset`}
                    className="cursor-pointer border-l border-input px-1.5 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
                  >
                    ×
                  </button>
                </div>
              ))}
              <Button variant="secondary" size="sm" onClick={() => setShowPresetForm((v) => !v)}>
                {showPresetForm ? "Cancel" : "+ Preset"}
              </Button>
            </div>
            {lastLogged && <p className="text-xs font-medium text-emerald-400">{lastLogged}</p>}
          </div>

          {showPresetForm && (
            <Card>
              <CardContent className="pt-5">
                <form onSubmit={handleAddPreset} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <Input value={presetLabel} onChange={(e) => setPresetLabel(e.target.value)} placeholder="Label (e.g., Tea)" required />
                  <Input type="number" min="0.01" step="0.01" value={presetAmount} onChange={(e) => setPresetAmount(e.target.value)} placeholder="Amount (₹)" required />
                  <Select value={presetType} onChange={(e) => {const type=e.target.value as Exclude<TransactionItem["type"], "transfer">;setPresetType(type);setPresetCategory(categoriesFor(type)[0]);}}>
                    <option value="expense">Expense</option>
                    <option value="income">Income</option>
                  </Select>
                  <Select
                    value={allSources.includes(presetSource) ? presetSource : activeTxSource}
                    onChange={(e) => setPresetSource(e.target.value)}
                  >
                    {allSources.length === 0 ? (
                      <option value="">Unassigned</option>
                    ) : (
                      allSources.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))
                    )}
                  </Select>
                  <Select value={presetCategory} onChange={(e) => chooseCategory(e.target.value,setPresetCategory)}>
                    {[...new Set([...categoriesFor(presetType),presetCategory]),"__custom__"].map((c) => (
                      <option key={c} value={c}>{c==="__custom__"?"+ Custom category":c}</option>
                    ))}
                  </Select>
                  <div className="sm:col-span-2 lg:col-span-5"><Button type="submit" size="sm">Save Preset</Button></div>
                </form>
              </CardContent>
            </Card>
          )}

          {openForm === "transfer" && (
            <Card><CardContent className="pt-5">
              <form onSubmit={addTransfer} className="grid gap-3 sm:grid-cols-2">
                <Select aria-label="From account" value={transferFrom} onChange={e => setTransferFrom(e.target.value)} required>
                  <option value="">From account</option>
                  {transferSources.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                </Select>
                <Select aria-label="To account" value={transferTo} onChange={e => setTransferTo(e.target.value)} required>
                  <option value="">To account</option>
                  {transferSources.filter(a => a.id !== transferFrom).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                </Select>
                <Input type="number" min="0.01" step="0.01" placeholder="Amount (₹)" value={transferAmount} onChange={e => setTransferAmount(e.target.value)} required />
                <Input placeholder="Note (optional)" value={transferNote} onChange={e => setTransferNote(e.target.value)} />
                <Button type="submit" disabled={transferring || !transferFrom || !transferTo || transferFrom === transferTo}>Save Transfer</Button>
              </form>
            </CardContent></Card>
          )}
          {openForm === "transaction" && (
            <Card>
              <CardContent className="pt-5">
                <form onSubmit={handleAddTransaction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <Select value={txType} onChange={(e) => {const type=e.target.value as Exclude<TransactionItem["type"], "transfer">;setTxType(type);setTxCategory(categoriesFor(type)[0]);}}>
                    <option value="income">Income</option>
                    <option value="expense">Expense</option>
                  </Select>
                  <Select value={activeTxSource} onChange={(e) => setTxSource(e.target.value)}>
                    {allSources.length === 0 ? (
                      <option value="">Unassigned</option>
                    ) : (
                      allSources.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))
                    )}
                  </Select>
                  <Select value={txCategory} onChange={(e) => chooseCategory(e.target.value,setTxCategory)}>
                    {[...new Set([...categoriesFor(txType),txCategory]),"__custom__"].map((c) => (
                      <option key={c} value={c}>{c==="__custom__"?"+ Custom category":c}</option>
                    ))}
                  </Select>
                  <Input type="number" min="0.01" step="0.01" value={txAmount} onChange={(e) => setTxAmount(e.target.value)} placeholder="Amount (₹)" autoFocus required />
                  <Input type="date" value={txDate} onChange={(e) => setTxDate(e.target.value)} aria-label="Transaction date" />
                  <Input value={txDescription} onChange={(e) => setTxDescription(e.target.value)} placeholder="Note (optional)" className="sm:col-span-2 lg:col-span-5" />
                  {txType === "expense" && <label className="flex items-center gap-2 sm:col-span-2 lg:col-span-5 text-sm"><input type="checkbox" checked={excludeFromStats} onChange={e=>setExcludeFromStats(e.target.checked)}/> Exclude from spending statistics</label>}
                  <div className="sm:col-span-2 lg:col-span-5"><Button type="submit" size="sm">Save Transaction</Button></div>
                </form>
              </CardContent>
            </Card>
          )}

          {transactions.length === 0 ? (
            <p className="text-sm text-muted-foreground">No transactions yet. Add one or save a 1-click preset.</p>
          ) : (
            <div className="space-y-2">
              {transactions.map((tx) => {
                const isEditing = editingTxId === tx.id;
                return (
                <Card key={tx.id}>
                  <div className="space-y-3 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-medium">{tx.description || tx.category}</p>
                        <CategoryBadge category={tx.category} />
                      </div>
                      <p className="truncate text-xs text-muted-foreground">
                        {tx.source || "Unassigned"}{tx.date ? ` · ${tx.date}` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <span className={cn("text-sm font-semibold tabular-nums", tx.type === "transfer" ? "text-muted-foreground" : tx.type === "income" ? "text-emerald-400" : "text-red-400")}>
                        {hideSensitive ? "₹ ———" : `${tx.type === "transfer" ? "↔ " : tx.type === "income" ? "+" : "-"}${fmt(tx.amount)}`}
                      </span>
                      <Button variant="outline" size="sm" onClick={() => (isEditing ? setEditingTxId(null) : beginEditTx(tx))}>
                        {isEditing ? "Cancel" : "Edit"}
                      </Button>
                      {tx.type === "expense" && <Button variant="outline" size="sm" onClick={()=>toggleStats(tx)}>{tx.excludeFromStats ? "Include in stats" : "Exclude from stats"}</Button>}
                      <Button variant="outline" size="sm" onClick={() => deleteItem("transaction", tx.id)}>Delete</Button>
                    </div>
                  </div>
                  {isEditing && (
                    <form onSubmit={(e) => handleSaveEditTx(e, tx)} className="grid gap-3 border-t border-border pt-3 sm:grid-cols-2 lg:grid-cols-3">
                      {tx.type !== "transfer" && (
                        <>
                          <Select value={editType} onChange={(e) => { const t = e.target.value as Exclude<TransactionItem["type"], "transfer">; setEditType(t); setEditCategory(categoriesFor(t)[0]); }}>
                            <option value="expense">Expense</option>
                            <option value="income">Income</option>
                          </Select>
                          <Select value={editSource} onChange={(e) => setEditSource(e.target.value)}>
                            {allSources.length === 0 ? <option value="">Unassigned</option> : [...new Set([...allSources, ...(editSource ? [editSource] : [])])].map((s) => <option key={s} value={s}>{s}</option>)}
                          </Select>
                          <Select value={editCategory} onChange={(e) => chooseCategory(e.target.value, setEditCategory)}>
                            {[...new Set([...categoriesFor(editType), editCategory]), "__custom__"].map((c) => <option key={c} value={c}>{c === "__custom__" ? "+ Custom category" : c}</option>)}
                          </Select>
                          <Input type="number" min="0.01" step="0.01" value={editAmount} onChange={(e) => setEditAmount(e.target.value)} placeholder="Amount (₹)" required />
                        </>
                      )}
                      <Input type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} aria-label="Edit date" />
                      <Input value={editDescription} onChange={(e) => setEditDescription(e.target.value)} placeholder="Note (optional)" />
                      {tx.type !== "transfer" && editType === "expense" && (
                        <label className="flex items-center gap-2 text-xs text-muted-foreground sm:col-span-2 lg:col-span-3">
                          <input type="checkbox" checked={editExclude} onChange={(e) => setEditExclude(e.target.checked)} />
                          Exclude from spending statistics
                        </label>
                      )}
                      <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-3">
                        <Button type="submit" size="sm" disabled={savingEdit}>{savingEdit ? "Saving..." : "Save changes"}</Button>
                        <Button type="button" variant="outline" size="sm" onClick={() => setEditingTxId(null)}>Cancel</Button>
                      </div>
                    </form>
                  )}
                  </div>
                </Card>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
