"use client";

import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Button } from "../components/ui/button";
import { useState } from "react";

export default function ReadingPage() {
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [status, setStatus] = useState("to-read");
  const [progress, setProgress] = useState(0);

  const books = [
    { id: 1, title: "The Great Gatsby", author: "F. Scott Fitzgerald", status: "completed", progress: 100 },
    { id: 2, title: "Atomic Habits", author: "James Clear", status: "completed", progress: 100 },
    { id: 3, title: "The Psychology of Money", author: "Morgan Housel", status: "reading", progress: 45 },
  ];

  return (
    <main className="min-h-screen bg-gray-50 py-12">
      <div className="max-w-7xl mx-auto px-4">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900">Reading Tracker</h1>
          <p className="text-gray-600">Track books and articles you've read</p>
        </div>

        {/* Add Book Form */}
        <div className="card mb-6">
          <form className="grid grid-cols-1 gap-4 md:grid-cols-3 max-w-2xl">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Book or article title"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Author</label>
              <Input
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="Author name"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm"
              >
                <option value="to-read">To Read</option>
                <option value="reading">Reading</option>
                <option value="completed">Completed</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Progress</label>
              <input
                type="number"
                value={progress}
                onChange={(e) => setProgress(Number(e.target.value))}
                min="0"
                max="100"
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm"
                placeholder="0-100"
              />
            </div>
            <Button type="submit" className="mt-4">
              Add Book
            </Button>
          </form>
        </div>

        {/* Books List */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {books.map((book) => (
            <Card key={book.id} className="border-gray-200">
              <CardHeader className="p-3">
                <CardTitle className="font-medium">{book.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-gray-500">{book.author}</p>
                <div className="mt-2">
                  <span className="text-xs text-gray-400">Status: {book.status}</span>
                  <span className="text-xs text-gray-400 ml-4">Progress: {book.progress}%</span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </main>
  );
}