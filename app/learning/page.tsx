"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Card, CardContent } from "../components/ui/card";
import { Input, Select } from "../components/ui/input";
import { Button } from "../components/ui/button";
import { PageSkeleton } from "../components/page-skeleton";
import { useConfirm } from "../components/confirm-dialog";
import { readCache, writeCache } from "@/lib/client-cache";
import { cn } from "@/lib/utils";

type BlockStatus = "to_learn" | "learning" | "learned";

interface LearningBlock {
  id: string;
  topicId: string;
  title: string;
  description: string;
  status: BlockStatus;
  notes: string;
  resourceUrl: string;
  updatedAt: string;
}

interface LearningTopic {
  id: string;
  title: string;
  description: string;
  blocks: LearningBlock[];
}

const STATUS_LABELS: Record<BlockStatus, string> = {
  to_learn: "To learn",
  learning: "Learning",
  learned: "Learned",
};

const STATUS_COLORS: Record<BlockStatus, string> = {
  to_learn: "bg-white/[0.06] text-zinc-400",
  learning: "bg-amber-400/15 text-amber-300",
  learned: "bg-emerald-400/15 text-emerald-300",
};

export default function LearningPage() {
  const confirm = useConfirm();
  const cachedTopics = readCache<LearningTopic[]>("learning");
  const [topics, setTopics] = useState<LearningTopic[]>(cachedTopics ?? []);
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(cachedTopics?.[0]?.id ?? null);
  const [statusFilter, setStatusFilter] = useState<BlockStatus | "all">("all");
  const [expandedBlockId, setExpandedBlockId] = useState<string | null>(null);
  const [draftDescs, setDraftDescs] = useState<Record<string, string>>({});
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [draftUrls, setDraftUrls] = useState<Record<string, string>>({});
  const [savedBlockId, setSavedBlockId] = useState<string | null>(null);

  const [loading, setLoading] = useState(!cachedTopics);
  const [unauthorized, setUnauthorized] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showTopicForm, setShowTopicForm] = useState(false);
  const [topicTitle, setTopicTitle] = useState("");
  const [topicDesc, setTopicDesc] = useState("");

  const [showBlockForm, setShowBlockForm] = useState(false);
  const [blockTitle, setBlockTitle] = useState("");
  const [blockDesc, setBlockDesc] = useState("");
  const [blockStatus, setBlockStatus] = useState<BlockStatus>("learning");
  const [blockUrl, setBlockUrl] = useState("");

  useEffect(() => {
    fetch("/api/learning", { credentials: "include" })
      .then(async (res) => {
        if (res.status === 401) {
          setUnauthorized(true);
          return;
        }
        if (!res.ok) throw new Error("Failed to load learning topics");
        const data: LearningTopic[] = await res.json();
        writeCache("learning", data);
        setTopics(data);
        if (data.length > 0) setSelectedTopicId((cur) => cur ?? data[0].id);
      })
      .catch((err) => {
        if (!cachedTopics) setError(err instanceof Error ? err.message : "Failed to load learning topics");
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!loading) writeCache("learning", topics);
  }, [topics, loading]);

  const activeTopic = topics.find((t) => t.id === selectedTopicId) ?? topics[0] ?? null;
  const visibleBlocks = activeTopic
    ? statusFilter === "all"
      ? activeTopic.blocks
      : activeTopic.blocks.filter((b) => b.status === statusFilter)
    : [];

  useEffect(() => {
    function onNew() {
      if (activeTopic) setShowBlockForm(true);
      else setShowTopicForm(true);
    }
    function onEscape() {
      setShowTopicForm(false);
      setShowBlockForm(false);
      setExpandedBlockId(null);
    }
    window.addEventListener("selfos:new", onNew);
    window.addEventListener("selfos:escape", onEscape);
    return () => {
      window.removeEventListener("selfos:new", onNew);
      window.removeEventListener("selfos:escape", onEscape);
    };
  }, [activeTopic]);

  async function handleAddTopic(e: FormEvent) {
    e.preventDefault();
    const titleVal = topicTitle.trim();
    const descVal = topicDesc.trim();
    if (!titleVal) return;
    setError(null);

    const tempId = `temp-${Date.now()}`;
    const optimistic: LearningTopic = { id: tempId, title: titleVal, description: descVal, blocks: [] };
    setTopics((prev) => [optimistic, ...prev]);
    setSelectedTopicId(tempId);
    setTopicTitle("");
    setTopicDesc("");
    setShowTopicForm(false);

    try {
      const res = await fetch("/api/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ kind: "topic", title: titleVal, description: descVal }),
      });
      if (!res.ok) throw new Error("Could not create topic.");
      const created: LearningTopic = await res.json();
      setTopics((prev) => prev.map((t) => (t.id === tempId ? created : t)));
      setSelectedTopicId((cur) => (cur === tempId ? created.id : cur));
    } catch {
      setTopics((prev) => prev.filter((t) => t.id !== tempId));
      setError("Could not create topic.");
    }
  }

  async function handleDeleteTopic(id: string) {
    const target = topics.find((t) => t.id === id);
    if (!(await confirm("Delete this topic?", target ? `"${target.title}" and all its blocks/notes will be removed.` : undefined))) {
      return;
    }
    setError(null);
    const res = await fetch(`/api/learning?kind=topic&id=${encodeURIComponent(id)}`, {
      method: "DELETE",
      credentials: "include",
    });
    if (!res.ok) {
      setError("Could not delete topic.");
      return;
    }
    setTopics((prev) => {
      const next = prev.filter((t) => t.id !== id);
      if (selectedTopicId === id) setSelectedTopicId(next[0]?.id ?? null);
      return next;
    });
  }

  async function handleAddBlock(e: FormEvent) {
    e.preventDefault();
    if (!activeTopic || !blockTitle.trim()) return;
    setError(null);

    const topicId = activeTopic.id;
    const titleVal = blockTitle.trim();
    const descVal = blockDesc.trim();
    const urlVal = blockUrl.trim();
    const tempId = `temp-${Date.now()}`;
    const optimistic: LearningBlock = {
      id: tempId,
      topicId,
      title: titleVal,
      description: descVal,
      status: blockStatus,
      notes: "",
      resourceUrl: urlVal,
      updatedAt: "",
    };

    setTopics((prev) =>
      prev.map((t) => (t.id === topicId ? { ...t, blocks: [...t.blocks, optimistic] } : t))
    );
    setExpandedBlockId(tempId);
    setDraftDescs((prev) => ({ ...prev, [tempId]: descVal }));
    setDraftNotes((prev) => ({ ...prev, [tempId]: "" }));
    setDraftUrls((prev) => ({ ...prev, [tempId]: urlVal }));
    setBlockTitle("");
    setBlockDesc("");
    setBlockUrl("");
    setShowBlockForm(false);

    try {
      const res = await fetch("/api/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          kind: "block",
          topicId,
          title: titleVal,
          description: descVal,
          status: blockStatus,
          resourceUrl: urlVal,
        }),
      });
      if (!res.ok) throw new Error("Could not add block.");
      const created: LearningBlock = await res.json();
      setTopics((prev) =>
        prev.map((t) =>
          t.id === topicId ? { ...t, blocks: t.blocks.map((b) => (b.id === tempId ? created : b)) } : t
        )
      );
      setExpandedBlockId((cur) => (cur === tempId ? created.id : cur));
      setDraftDescs((prev) => ({ ...prev, [created.id]: prev[tempId] ?? created.description }));
      setDraftNotes((prev) => ({ ...prev, [created.id]: prev[tempId] ?? "" }));
      setDraftUrls((prev) => ({ ...prev, [created.id]: prev[tempId] ?? created.resourceUrl }));
    } catch {
      setTopics((prev) =>
        prev.map((t) =>
          t.id === topicId ? { ...t, blocks: t.blocks.filter((b) => b.id !== tempId) } : t
        )
      );
      setError("Could not add block.");
    }
  }

  async function updateBlock(block: LearningBlock, patch: Partial<Pick<LearningBlock, "description" | "status" | "notes" | "resourceUrl">>) {
    setError(null);
    const res = await fetch("/api/learning", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ kind: "block", id: block.id, ...patch }),
    });
    if (!res.ok) {
      setError("Could not update block.");
      return;
    }
    const updated: LearningBlock = await res.json();
    setTopics((prev) =>
      prev.map((t) =>
        t.id === block.topicId
          ? { ...t, blocks: t.blocks.map((b) => (b.id === updated.id ? updated : b)) }
          : t
      )
    );
    if (patch.description !== undefined || patch.notes !== undefined || patch.resourceUrl !== undefined) {
      setSavedBlockId(updated.id);
      setTimeout(() => setSavedBlockId((cur) => (cur === updated.id ? null : cur)), 1500);
    }
  }

  async function handleDeleteBlock(block: LearningBlock) {
    if (!(await confirm("Delete this block?", `"${block.title}" and its notes will be permanently removed.`))) {
      return;
    }
    setError(null);
    const res = await fetch(`/api/learning?kind=block&id=${encodeURIComponent(block.id)}`, {
      method: "DELETE",
      credentials: "include",
    });
    if (!res.ok) {
      setError("Could not delete block.");
      return;
    }
    setTopics((prev) =>
      prev.map((t) =>
        t.id === block.topicId
          ? { ...t, blocks: t.blocks.filter((b) => b.id !== block.id) }
          : t
      )
    );
    if (expandedBlockId === block.id) setExpandedBlockId(null);
  }

  function toggleExpand(block: LearningBlock) {
    if (expandedBlockId === block.id) {
      setExpandedBlockId(null);
      return;
    }
    setExpandedBlockId(block.id);
    setDraftDescs((prev) => ({ ...prev, [block.id]: prev[block.id] ?? block.description ?? "" }));
    setDraftNotes((prev) => ({ ...prev, [block.id]: prev[block.id] ?? block.notes }));
    setDraftUrls((prev) => ({ ...prev, [block.id]: prev[block.id] ?? block.resourceUrl }));
  }

  if (loading) {
    return <PageSkeleton title="Learning" />;
  }

  if (unauthorized) {
    return (
      <Card className="max-w-md">
        <CardContent className="space-y-3 p-6">
          <h1 className="text-lg font-semibold">Sign in to track Learning</h1>
          <p className="text-sm text-muted-foreground">
            Your concepts, blocks, and study notes are saved securely to your account in Neon.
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

      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Learning</h1>
          <p className="text-sm text-muted-foreground">
            Organize concepts into blocks with status and notes.
          </p>
        </div>
        <Button size="sm" onClick={() => setShowTopicForm((v) => !v)}>
          {showTopicForm ? "Cancel" : "+ Add Topic"}
        </Button>
      </div>

      {showTopicForm && (
        <Card>
          <CardContent className="pt-5">
            <form onSubmit={handleAddTopic} className="grid gap-3 sm:grid-cols-2">
              <Input
                value={topicTitle}
                onChange={(e) => setTopicTitle(e.target.value)}
                placeholder="Topic (e.g., Networking, System Design)"
                autoFocus
                required
              />
              <Input
                value={topicDesc}
                onChange={(e) => setTopicDesc(e.target.value)}
                placeholder="Short focus note (optional)"
              />
              <div className="sm:col-span-2">
                <Button type="submit" size="sm">Save Topic</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {topics.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No topics yet. Click &ldquo;+ Add Topic&rdquo; (e.g., Networking) to start breaking concepts into blocks and notes.
        </p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
          {/* Topics Sidebar */}
          <div className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
            {topics.map((topic) => {
              const learned = topic.blocks.filter((b) => b.status === "learned").length;
              const total = topic.blocks.length;
              const pct = total > 0 ? Math.round((learned / total) * 100) : 0;
              const active = activeTopic?.id === topic.id;

              return (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => {
                    setSelectedTopicId(topic.id);
                    setShowBlockForm(false);
                    setExpandedBlockId(null);
                    setStatusFilter("all");
                  }}
                  className={cn(
                    "min-w-44 shrink-0 cursor-pointer rounded-lg border p-3 text-left transition-colors lg:min-w-0",
                    active
                      ? "border-primary bg-card shadow-sm"
                      : "border-border bg-card/60 hover:border-primary/40"
                  )}
                >
                  <p className="truncate text-sm font-semibold">{topic.title}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {learned} / {total} learned
                  </p>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                    <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Topic Blocks */}
          {activeTopic && (
            <div className="min-w-0 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold tracking-tight">{activeTopic.title}</h2>
                  {activeTopic.description && (
                    <p className="text-sm text-muted-foreground">{activeTopic.description}</p>
                  )}
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => setShowBlockForm((v) => !v)}>
                    {showBlockForm ? "Cancel" : "+ Add Block"}
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => handleDeleteTopic(activeTopic.id)}>
                    Delete Topic
                  </Button>
                </div>
              </div>

              {showBlockForm && (
                <Card>
                  <CardContent className="pt-5">
                    <form onSubmit={handleAddBlock} className="grid gap-3 sm:grid-cols-3">
                      <Input
                        value={blockTitle}
                        onChange={(e) => setBlockTitle(e.target.value)}
                        placeholder="Block (e.g., DNS, TCP/IP)"
                        autoFocus
                        required
                      />
                      <Select value={blockStatus} onChange={(e) => setBlockStatus(e.target.value as BlockStatus)}>
                        <option value="to_learn">To learn</option>
                        <option value="learning">Learning</option>
                        <option value="learned">Learned</option>
                      </Select>
                      <Input
                        type="url"
                        value={blockUrl}
                        onChange={(e) => setBlockUrl(e.target.value)}
                        placeholder="Link (optional)"
                      />
                      <div className="sm:col-span-3">
                        <Input
                          value={blockDesc}
                          onChange={(e) => setBlockDesc(e.target.value)}
                          placeholder="What to learn in this block (description, optional)"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <Button type="submit" size="sm">Save Block</Button>
                      </div>
                    </form>
                  </CardContent>
                </Card>
              )}

              {/* Status Filter Pills */}
              {activeTopic.blocks.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {(["all", "to_learn", "learning", "learned"] as const).map((status) => {
                    const label = status === "all" ? "All" : STATUS_LABELS[status];
                    const count =
                      status === "all"
                        ? activeTopic.blocks.length
                        : activeTopic.blocks.filter((b) => b.status === status).length;
                    return (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setStatusFilter(status)}
                        className={cn(
                          "cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-colors",
                          statusFilter === status
                            ? "bg-primary text-primary-foreground"
                            : "bg-secondary text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {label} ({count})
                      </button>
                    );
                  })}
                </div>
              )}

              {visibleBlocks.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {activeTopic.blocks.length === 0
                    ? "No blocks yet. Split this topic into smaller concepts with \"+ Add Block\"."
                    : "No blocks in this status."}
                </p>
              ) : (
                <div className="space-y-3">
                  {visibleBlocks.map((block) => {
                    const expanded = expandedBlockId === block.id;
                    const descValue = draftDescs[block.id] ?? block.description ?? "";
                    const noteValue = draftNotes[block.id] ?? block.notes;
                    const urlValue = draftUrls[block.id] ?? block.resourceUrl;

                    return (
                      <Card key={block.id}>
                        <div className="space-y-3 p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => toggleExpand(block)}
                              className="flex min-w-0 flex-1 cursor-pointer flex-col items-start gap-0.5 text-left"
                            >
                              <div className="flex w-full min-w-0 items-center gap-2">
                                <span className="truncate text-sm font-medium">{block.title}</span>
                                <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-medium", STATUS_COLORS[block.status])}>
                                  {STATUS_LABELS[block.status]}
                                </span>
                                {block.notes.trim() && !expanded && (
                                  <span className="hidden text-xs text-muted-foreground sm:inline">· Has notes</span>
                                )}
                              </div>
                              {block.description && !expanded && (
                                <span className="line-clamp-1 text-xs text-muted-foreground">{block.description}</span>
                              )}
                            </button>
                            <div className="flex shrink-0 items-center gap-2">
                              <Select
                                aria-label="Block status"
                                value={block.status}
                                onChange={(e) => updateBlock(block, { status: e.target.value as BlockStatus })}
                                className="h-8 w-28 px-2 text-xs"
                              >
                                <option value="to_learn">To learn</option>
                                <option value="learning">Learning</option>
                                <option value="learned">Learned</option>
                              </Select>
                              <Button variant="secondary" size="sm" onClick={() => toggleExpand(block)}>
                                {expanded ? "Close" : "Notes"}
                              </Button>
                              <Button variant="outline" size="sm" onClick={() => handleDeleteBlock(block)}>
                                Delete
                              </Button>
                            </div>
                          </div>

                          {expanded && (
                            <div className="space-y-3 border-t border-border pt-3">
                              <div>
                                <label className="mb-1 block text-xs font-medium text-muted-foreground">Description (what to learn)</label>
                                <Input
                                  value={descValue}
                                  onChange={(e) => setDraftDescs((prev) => ({ ...prev, [block.id]: e.target.value }))}
                                  placeholder="Outline what to cover in this block..."
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-xs font-medium text-muted-foreground">Notes</label>
                                <textarea
                                  rows={5}
                                  value={noteValue}
                                  onChange={(e) => setDraftNotes((prev) => ({ ...prev, [block.id]: e.target.value }))}
                                  placeholder="Write what you learned, key takeaways, examples..."
                                  className="block w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground shadow-xs placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-xs font-medium text-muted-foreground">Reference link (optional)</label>
                                <div className="flex gap-2">
                                  <Input
                                    type="url"
                                    value={urlValue}
                                    onChange={(e) => setDraftUrls((prev) => ({ ...prev, [block.id]: e.target.value }))}
                                    placeholder="https://..."
                                  />
                                  {block.resourceUrl && (
                                    <a
                                      href={block.resourceUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex h-9 shrink-0 items-center rounded-md border border-input px-3 text-xs font-medium hover:bg-accent"
                                    >
                                      Open
                                    </a>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center gap-3">
                                <Button
                                  size="sm"
                                  onClick={() => updateBlock(block, { description: descValue, notes: noteValue, resourceUrl: urlValue })}
                                >
                                  Save Block
                                </Button>
                                {savedBlockId === block.id && (
                                  <span className="text-xs font-medium text-emerald-400">Saved</span>
                                )}
                              </div>
                            </div>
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
      )}
    </div>
  );
}
