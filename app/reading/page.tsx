"use client";

import { useState, type FormEvent } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Input, Select } from "../components/ui/input";
import { Button } from "../components/ui/button";

interface BookItem {
  id: number;
  title: string;
  author: string;
  status: "to-read" | "reading" | "completed";
  progress: number;
}

const NEXT_STATUS: Record<BookItem["status"], BookItem["status"]> = {
  "to-read": "reading",
  reading: "completed",
  completed: "to-read",
};

export default function ReadingPage() {
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [status, setStatus] = useState<BookItem["status"]>("to-read");
  const [progress, setProgress] = useState("0");
  const [books, setBooks] = useState<BookItem[]>([
    { id: 1, title: "The Great Gatsby", author: "F. Scott Fitzgerald", status: "completed", progress: 100 },
    { id: 2, title: "Atomic Habits", author: "James Clear", status: "completed", progress: 100 },
    { id: 3, title: "The Psychology of Money", author: "Morgan Housel", status: "reading", progress: 45 },
  ]);

  function handleAdd(e: FormEvent) {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    const pct = Math.min(100, Math.max(0, Number(progress) || 0));
    setBooks((prev) => [
      { id: Date.now(), title: trimmed, author: author.trim(), status, progress: status === "completed" ? 100 : pct },
      ...prev,
    ]);
    setTitle("");
    setAuthor("");
    setProgress("0");
  }

  function cycleStatus(id: number) {
    setBooks((prev) =>
      prev.map((b) => {
        if (b.id !== id) return b;
        const next = NEXT_STATUS[b.status];
        return { ...b, status: next, progress: next === "completed" ? 100 : next === "to-read" ? 0 : b.progress };
      })
    );
  }

  function deleteBook(id: number) {
    setBooks((prev) => prev.filter((b) => b.id !== id));
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Reading Tracker</h1>
        <p className="text-sm text-muted-foreground">Track books and articles with status and progress.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Add Book or Article</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAdd} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Title</label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Book or article title" required />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Author</label>
              <Input value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Author name" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Status</label>
              <Select value={status} onChange={(e) => setStatus(e.target.value as BookItem["status"])}>
                <option value="to-read">To Read</option>
                <option value="reading">Reading</option>
                <option value="completed">Completed</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Progress (%)</label>
              <Input type="number" min="0" max="100" value={progress} onChange={(e) => setProgress(e.target.value)} />
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <Button type="submit">Add Item</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {books.length === 0 ? (
        <p className="text-sm text-muted-foreground">No reading items yet.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {books.map((book) => (
            <Card key={book.id}>
              <CardHeader>
                <CardTitle>{book.title}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-muted-foreground">{book.author || "Unknown author"}</p>
                <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                  <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${book.progress}%` }} />
                </div>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="capitalize">{book.status.replace("-", " ")}</span>
                  <span>{book.progress}%</span>
                </div>
                <div className="flex gap-2">
                  <Button variant="secondary" size="sm" onClick={() => cycleStatus(book.id)}>
                    Next Status
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => deleteBook(book.id)}>
                    Delete
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
