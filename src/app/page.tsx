"use client";

import React, { useEffect, useState } from "react";
import {
  Pen,
  Highlighter,
  Eraser,
  Type,
  Plus,
  Trash2,
  ArrowLeft,
  Save,
  Undo2,
  Redo2,
  ChevronLeft,
  ChevronRight,
  LogOut,
  BookOpen,
  FilePlus2,
  FolderPlus,
  Folder as FolderIcon,
  HardDrive,
  Upload,
  MoreHorizontal,
  Share2,
  Download,
  Maximize2,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import NoteCanvas from "@/components/NoteCanvas";
import {
  Folder,
  Notebook,
  PageData,
  PaperTemplate,
  ToolType,
} from "@/types/notebook";
import {
  createDefaultPage,
  deleteFolder,
  deleteNotebook,
  fetchUserFolders,
  fetchUserNotebooks,
  fetchNotebookPages,
  fetchSingleNotebookPage,
  saveFolder,
  saveNotebook,
} from "@/lib/firestore";
import { pdfFileToPages } from "@/lib/pdfToPages";
import { isFirebaseConfigured } from "@/lib/firebase";

const COLORS = ["#0f172a", "#2563eb", "#dc2626", "#16a34a", "#d97706", "#9333ea"];
const COVER_COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899"];

export default function Home() {
  const { user, loading, signInWithGoogle, signOut, error } = useAuth();
  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [activeNotebook, setActiveNotebook] = useState<Notebook | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  // Drawing state
  const [tool, setTool] = useState<ToolType>("pen");
  const [color, setColor] = useState("#0f172a");
  const [strokeSize, setStrokeSize] = useState(3);
  const [stylusOnly, setStylusOnly] = useState(true);
  const [fitToPage, setFitToPage] = useState(false);
  const [redoMap, setRedoMap] = useState<Record<string, PageData["strokes"]>>({});

  useEffect(() => {
    if (!user) {
      setNotebooks([]);
      setFolders([]);
      setCurrentFolderId(null);
      setActiveNotebook(null);
      return;
    }

    const syncFromFirestore = () => {
      fetchUserNotebooks(user.uid)
        .then(setNotebooks)
        .catch((err) => console.error("Failed to fetch notebooks:", err));
      fetchUserFolders(user.uid)
        .then(setFolders)
        .catch((err) => console.error("Failed to fetch folders:", err));
    };

    syncFromFirestore();

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        syncFromFirestore();
      }
    };
    window.addEventListener("focus", syncFromFirestore);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.removeEventListener("focus", syncFromFirestore);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [user]);

  const handleCreateFolder = async () => {
    if (!user) return;
    const name = window.prompt("Enter folder name:", `Folder ${folders.length + 1}`);
    if (!name || !name.trim()) return;
    const newFolder: Folder = {
      id: crypto.randomUUID(),
      userId: user.uid,
      name: name.trim(),
      color: COVER_COLORS[folders.length % COVER_COLORS.length],
      createdAt: Date.now(),
    };
    setFolders([newFolder, ...folders]);
    await saveFolder(newFolder);
  };

  const handleDeleteFolder = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setFolders((prev) => prev.filter((f) => f.id !== id));
    if (currentFolderId === id) setCurrentFolderId(null);
    await deleteFolder(id);
  };

  const downloadBackup = (filename: string, data: unknown) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openUserGoogleDrive = () => {
    const emailParam = user?.email
      ? `?authuser=${encodeURIComponent(user.email)}`
      : "";
    window.open(`https://drive.google.com/drive/my-drive${emailParam}`, "_blank");
  };

  const handleExportFolder = (folder: Folder, e: React.MouseEvent) => {
    e.stopPropagation();
    const folderNotebooks = notebooks.filter((nb) => nb.folderId === folder.id);
    downloadBackup(`${folder.name}.syncbook-folder.json`, {
      folder,
      notebooks: folderNotebooks,
    });
    openUserGoogleDrive();
  };

  const handleExportNotebook = (nb: Notebook, e: React.MouseEvent) => {
    e.stopPropagation();
    downloadBackup(`${nb.title}.syncbook.json`, nb);
    openUserGoogleDrive();
  };

  const handleShareItem = async (
    title: string,
    filename: string,
    data: unknown,
    e: React.MouseEvent
  ) => {
    e.stopPropagation();
    const jsonStr = JSON.stringify(data, null, 2);
    const file = new File([jsonStr], filename, { type: "application/json" });

    if (navigator.share) {
      try {
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ title, files: [file] });
        } else {
          await navigator.share({ title, text: `SyncBook: ${title}` });
        }
        return;
      } catch {
        // User cancelled or share failed; fall back to download
      }
    }
    downloadBackup(filename, data);
  };

  const handleCreateNotebook = async () => {
    if (!user) return;
    const newNb: Notebook = {
      id: crypto.randomUUID(),
      userId: user.uid,
      folderId: currentFolderId,
      title: `Untitled Notebook ${notebooks.length + 1}`,
      coverColor: COVER_COLORS[notebooks.length % COVER_COLORS.length],
      pages: [createDefaultPage()],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    setNotebooks([newNb, ...notebooks]);
    setActiveNotebook(newNb);
    setPageIndex(0);
    await saveNotebook(newNb);
  };

  const handleDeleteNotebook = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setNotebooks((prev) => prev.filter((nb) => nb.id !== id));
    await deleteNotebook(id);
  };

  const handleUpdatePage = (updatedPage: PageData) => {
    if (!activeNotebook) return;
    const updatedPages = activeNotebook.pages.map((p, idx) =>
      idx === pageIndex ? updatedPage : p
    );
    const updatedNb = { ...activeNotebook, pages: updatedPages };
    setActiveNotebook(updatedNb);
    setNotebooks((prev) =>
      prev.map((nb) => (nb.id === updatedNb.id ? updatedNb : nb))
    );
  };

  const handleSave = async () => {
    if (!activeNotebook) return;
    setSaving(true);
    try {
      await saveNotebook(activeNotebook);
    } finally {
      setSaving(false);
    }
  };

  const handleUndo = () => {
    if (!activeNotebook) return;
    const currentPage = activeNotebook.pages[pageIndex];
    if (!currentPage || currentPage.strokes.length === 0) return;
    const lastStroke = currentPage.strokes[currentPage.strokes.length - 1];
    setRedoMap((prev) => ({
      ...prev,
      [currentPage.id]: [...(prev[currentPage.id] || []), lastStroke],
    }));
    handleUpdatePage({
      ...currentPage,
      strokes: currentPage.strokes.slice(0, -1),
    });
  };

  const handleRedo = () => {
    if (!activeNotebook) return;
    const currentPage = activeNotebook.pages[pageIndex];
    if (!currentPage) return;
    const stack = redoMap[currentPage.id] || [];
    if (stack.length === 0) return;
    const strokeToRestore = stack[stack.length - 1];
    setRedoMap((prev) => ({
      ...prev,
      [currentPage.id]: stack.slice(0, -1),
    }));
    handleUpdatePage({
      ...currentPage,
      strokes: [...currentPage.strokes, strokeToRestore],
    });
  };

  const handleAddPage = () => {
    if (!activeNotebook) return;
    const updatedNb = {
      ...activeNotebook,
      pages: [...activeNotebook.pages, createDefaultPage()],
      pageCount: activeNotebook.pages.length + 1,
    };
    setActiveNotebook(updatedNb);
    setNotebooks((prev) =>
      prev.map((nb) => (nb.id === updatedNb.id ? updatedNb : nb))
    );
    setPageIndex(updatedNb.pages.length - 1);
  };

  const handleDeletePage = () => {
    if (!activeNotebook || activeNotebook.pages.length <= 1) return;
    const updatedPages = activeNotebook.pages.filter((_, i) => i !== pageIndex);
    const updatedNb = {
      ...activeNotebook,
      pages: updatedPages,
      pageCount: updatedPages.length,
    };
    setActiveNotebook(updatedNb);
    setNotebooks((prev) =>
      prev.map((nb) => (nb.id === updatedNb.id ? updatedNb : nb))
    );
    setPageIndex((i) => Math.min(i, updatedPages.length - 1));
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !user) return;

    setImporting(true);
    try {
      const importedNotebooks: Notebook[] = [];

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const isTextLike =
          file.type.startsWith("text/") ||
          /\.(txt|md|json|csv)$/i.test(file.name);

        let pages: PageData[] = [createDefaultPage()];
        const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
        const isImage = file.type.startsWith("image/");

        if (isPdf) {
          pages = await pdfFileToPages(file);
        } else if (isImage) {
          const dataUrl = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ""));
            reader.readAsDataURL(file);
          });
          pages[0].imageUrl = dataUrl;
        } else if (isTextLike) {
          const text = await file.text().catch(() => "");
          if (text.trim()) {
            pages[0].textBoxes = [
              {
                id: crypto.randomUUID(),
                x: 60,
                y: 60,
                text: text.slice(0, 8000),
                color: "#0f172a",
                fontSize: 16,
              },
            ];
          }
        }

        const newNb: Notebook = {
          id: crypto.randomUUID(),
          userId: user.uid,
          folderId: currentFolderId,
          title: file.name,
          coverColor: COVER_COLORS[(notebooks.length + i) % COVER_COLORS.length],
          pages,
          createdAt: Date.now() + i,
          updatedAt: Date.now() + i,
        };

        importedNotebooks.push(newNb);
        await saveNotebook(newNb).catch((err) => {
          console.error("Firestore save failed (file may exceed 1MB):", err);
        });
      }

      setNotebooks((prev) => [...importedNotebooks.reverse(), ...prev]);
      if (importedNotebooks.length === 1) {
        setActiveNotebook(importedNotebooks[0]);
        setPageIndex(0);
      }
    } catch (err) {
      console.error("Import failed:", err);
      alert("File import failed. Please try a smaller file or check your connection.");
    } finally {
      setImporting(false);
      e.target.value = "";
    }
  };

  const handleTemplateChange = (template: PaperTemplate) => {
    if (!activeNotebook) return;
    const currentPage = activeNotebook.pages[pageIndex];
    handleUpdatePage({ ...currentPage, template });
  };

  const handleChangePage = async (newIndex: number) => {
    if (!activeNotebook) return;
    setPageIndex(newIndex);
    const target = activeNotebook.pages[newIndex];
    if (
      (activeNotebook.pageCount ?? 0) > 10 &&
      target &&
      !target.imageUrl &&
      !target.pdfUrl &&
      target.strokes.length === 0
    ) {
      const loaded = await fetchSingleNotebookPage(activeNotebook.id, newIndex);
      if (loaded) {
        setActiveNotebook((prev) => {
          if (!prev) return prev;
          const nextPages = prev.pages.map((p, idx) =>
            idx === newIndex ? loaded : p
          );
          return { ...prev, pages: nextPages };
        });
      }
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="animate-pulse text-slate-500 font-medium">Loading NoteBook...</div>
      </div>
    );
  }

  // Sign-In Screen
  if (!user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-blue-50 via-white to-indigo-50 p-6">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-xl border border-slate-100 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-md">
            <BookOpen className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">NoteBook Web</h1>
          <p className="mt-2 text-sm text-slate-600">
            Digital handwriting, lined/grid templates, and cloud sync powered by Firebase.
          </p>

          {!isFirebaseConfigured && (
            <div className="mt-4 rounded-lg bg-amber-50 p-3 text-xs text-amber-800 border border-amber-200 text-left">
              <strong>Setup needed:</strong> Add your Firebase API keys to{" "}
              <code className="font-mono">.env.local</code> to enable Google Sign-In.
            </div>
          )}

          {error && (
            <div className="mt-4 rounded-lg bg-red-50 p-3 text-xs text-red-700 border border-red-200">
              {error}
            </div>
          )}

          <button
            onClick={signInWithGoogle}
            className="mt-6 flex w-full items-center justify-center gap-3 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 transition cursor-pointer"
          >
            <svg className="h-5 w-5" viewBox="0 0 24 24">
              <path
                fill="currentColor"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="currentColor"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="currentColor"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="currentColor"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            Continue with Google
          </button>
        </div>
      </div>
    );
  }

  // Active Notebook Editor
  if (activeNotebook) {
    const currentPage = activeNotebook.pages[pageIndex];

    if (!currentPage) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-100">
          <div className="animate-pulse text-slate-600 font-medium">
            Loading notebook pages...
          </div>
        </div>
      );
    }

    return (
      <div className="flex h-dvh flex-col overflow-hidden bg-slate-100">
        {/* Top Toolbar */}
        <header className="z-20 shrink-0 flex flex-wrap items-center justify-between gap-3 bg-white px-4 py-2.5 shadow-sm border-b border-slate-200">
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                handleSave();
                setActiveNotebook(null);
              }}
              className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              Library
            </button>
            <input
              type="text"
              value={activeNotebook.title}
              onChange={(e) =>
                setActiveNotebook({ ...activeNotebook, title: e.target.value })
              }
              className="rounded-md border border-transparent px-2 py-1 text-sm font-semibold text-slate-900 hover:border-slate-200 focus:border-blue-500 focus:outline-none"
            />
          </div>

          {/* Drawing Tools */}
          <div className="flex items-center gap-1.5 rounded-xl bg-slate-100 p-1">
            {(
              [
                { id: "pen", icon: Pen, label: "Pen" },
                { id: "highlighter", icon: Highlighter, label: "Highlighter" },
                { id: "eraser", icon: Eraser, label: "Eraser" },
                { id: "text", icon: Type, label: "Text" },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tool === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setTool(item.id)}
                  title={item.label}
                  className={`rounded-lg p-2 transition cursor-pointer ${
                    active
                      ? "bg-white text-blue-600 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </button>
              );
            })}
          </div>

          {/* Colors & Size */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1">
              {COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => setColor(c)}
                  style={{ backgroundColor: c }}
                  className={`h-5 w-5 rounded-full border-2 transition cursor-pointer ${
                    color === c ? "border-blue-500 scale-110" : "border-white"
                  }`}
                />
              ))}
            </div>
            <input
              type="range"
              min={1}
              max={12}
              value={strokeSize}
              onChange={(e) => setStrokeSize(Number(e.target.value))}
              className="w-20 accent-blue-600"
              title="Stroke Size"
            />
          </div>

          {/* Page & Save Controls */}
          <div className="flex items-center gap-2">
            <select
              value={currentPage.template}
              onChange={(e) =>
                handleTemplateChange(e.target.value as PaperTemplate)
              }
              className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-700"
            >
              <option value="lined">Lined</option>
              <option value="grid">Grid</option>
              <option value="dotted">Dotted</option>
              <option value="blank">Blank</option>
            </select>

            <button
              onClick={() => setFitToPage((v) => !v)}
              title="Fit to Page"
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium border transition cursor-pointer ${
                fitToPage
                  ? "bg-blue-50 border-blue-200 text-blue-700"
                  : "bg-white border-slate-200 text-slate-600"
              }`}
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Fit</span>
            </button>

            <button
              onClick={() => setStylusOnly((v) => !v)}
              title="Toggle Stylus-Only / Palm Rejection"
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium border transition cursor-pointer ${
                stylusOnly
                  ? "bg-blue-50 border-blue-200 text-blue-700"
                  : "bg-white border-slate-200 text-slate-600"
              }`}
            >
              {stylusOnly ? "Stylus Only" : "Touch + Stylus"}
            </button>

            <button
              onClick={handleUndo}
              disabled={currentPage.strokes.length === 0}
              title="Undo"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
            >
              <Undo2 className="h-4 w-4" />
            </button>

            <button
              onClick={handleRedo}
              disabled={(redoMap[currentPage.id] || []).length === 0}
              title="Redo"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
            >
              <Redo2 className="h-4 w-4" />
            </button>

            <button
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? "Saving..." : "Save"}
            </button>
          </div>
        </header>

        {/* Canvas Area (Single page for large PDFs to prevent iPad memory crash) */}
        <main className="flex-1 overflow-y-auto p-4 md:p-8 space-y-6">
          {(activeNotebook.pages.length > 10
            ? [activeNotebook.pages[pageIndex]].filter(Boolean)
            : activeNotebook.pages
          ).map((p, idx) => {
            const actualIdx = activeNotebook.pages.length > 10 ? pageIndex : idx;
            return (
              <div key={p.id} className="relative">
                <div className="mx-auto max-w-[794px] mb-1.5 flex items-center justify-between text-xs text-slate-400 px-1">
                  <span>Page {actualIdx + 1}</span>
                </div>
                <NoteCanvas
                  page={p}
                  tool={tool}
                  color={color}
                  strokeSize={strokeSize}
                  stylusOnly={stylusOnly}
                  fitToPage={fitToPage}
                  onUpdatePage={(updated) => {
                    const updatedPages = activeNotebook.pages.map((pg, i) =>
                      i === actualIdx ? updated : pg
                    );
                    const updatedNb = { ...activeNotebook, pages: updatedPages };
                    setActiveNotebook(updatedNb);
                    setNotebooks((prev) =>
                      prev.map((nb) => (nb.id === updatedNb.id ? updatedNb : nb))
                    );
                  }}
                />
              </div>
            );
          })}
        </main>

        {/* Bottom Page Bar */}
        <footer className="flex items-center justify-center gap-4 bg-white py-2.5 border-t border-slate-200 text-sm">
          <button
            disabled={pageIndex === 0}
            onClick={() => handleChangePage(Math.max(0, pageIndex - 1))}
            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="font-medium text-slate-700">
            Page {pageIndex + 1} of {activeNotebook.pages.length}
          </span>
          <button
            disabled={pageIndex === activeNotebook.pages.length - 1}
            onClick={() =>
              handleChangePage(
                Math.min(activeNotebook.pages.length - 1, pageIndex + 1)
              )
            }
            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            onClick={handleAddPage}
            className="flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            Add Page
          </button>
          <button
            disabled={activeNotebook.pages.length <= 1}
            onClick={handleDeletePage}
            title="Delete Current Page"
            className="flex items-center gap-1 rounded-lg bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-100 disabled:opacity-30 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete Page
          </button>
        </footer>
      </div>
    );
  }

  const handleOpenNotebook = async (nb: Notebook) => {
    setActiveNotebook(nb);
    setPageIndex(0);
    if (nb.pages.length === 0) {
      const total = nb.pageCount ?? 0;
      if (total > 10) {
        const firstPage = await fetchSingleNotebookPage(nb.id, 0);
        const placeholderPages: PageData[] = Array.from(
          { length: total },
          (_, i) =>
            i === 0 && firstPage
              ? firstPage
              : { ...createDefaultPage(), template: "blank" }
        );
        const updated = { ...nb, pages: placeholderPages };
        setActiveNotebook(updated);
      } else {
        const loadedPages = await fetchNotebookPages(nb.id);
        const updated = {
          ...nb,
          pages: loadedPages.length > 0 ? loadedPages : [createDefaultPage()],
        };
        setActiveNotebook(updated);
        setNotebooks((prev) =>
          prev.map((item) => (item.id === nb.id ? updated : item))
        );
      }
    }
  };

  // Library Dashboard
  const totalPages = notebooks.reduce(
    (sum, nb) => sum + (nb.pageCount ?? nb.pages.length),
    0
  );
  const folderIds = new Set(folders.map((f) => f.id));
  const visibleNotebooks = notebooks.filter((nb) => {
    const effectiveFolderId =
      nb.folderId && folderIds.has(nb.folderId) ? nb.folderId : null;
    return effectiveFolderId === currentFolderId;
  });
  const usedBytes = new Blob([JSON.stringify({ notebooks, folders })]).size;
  const maxDbBytes = 1024 * 1024 * 1024; // 1 GB Firestore Spark (Free) limit
  const dbUsagePercent = Math.min((usedBytes / maxDbBytes) * 100, 100);

  const usedStorageBytes = 0; // Reserved for PDFs / Media in Firebase Storage
  const maxStorageBytes = 5 * 1024 * 1024 * 1024; // 5 GB Firebase Storage (Free) limit
  const storageUsagePercent = Math.min((usedStorageBytes / maxStorageBytes) * 100, 100);

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="flex items-center justify-between bg-white px-6 py-4 shadow-sm border-b border-slate-200">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white">
            <BookOpen className="h-5 w-5" />
          </div>
          <h1 className="text-lg font-bold text-slate-900">NoteBook</h1>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            {user.photoURL && (
              <img
                src={user.photoURL}
                alt={user.displayName || "User"}
                className="h-8 w-8 rounded-full border border-slate-200"
              />
            )}
            <span className="hidden sm:inline text-sm font-medium text-slate-700">
              {user.displayName || user.email}
            </span>
          </div>
          <button
            onClick={signOut}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl p-6">
        {/* Firestore & Storage Usage Card */}
        <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <HardDrive className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Firebase Cloud Usage
                </h3>
                <p className="text-xs text-slate-500">
                  {notebooks.length} notebooks · {folders.length} folders · {totalPages} pages
                </p>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {/* 1 GB Firestore Database */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-medium text-slate-700">Firestore Database (Notes)</span>
                <span>
                  <strong className="text-slate-900">{formatBytes(usedBytes)}</strong>
                  <span className="text-slate-500"> / 1.00 GB</span>
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-blue-600 transition-all duration-300"
                  style={{ width: `${Math.max(dbUsagePercent, 0.5)}%` }}
                />
              </div>
            </div>

            {/* 5 GB Firebase Storage */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-medium text-slate-700">File Storage (PDFs & Media)</span>
                <span>
                  <strong className="text-slate-900">{formatBytes(usedStorageBytes)}</strong>
                  <span className="text-slate-500"> / 5.00 GB</span>
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${storageUsagePercent}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {currentFolderId ? (
              <>
                <button
                  onClick={() => setCurrentFolderId(null)}
                  className="text-sm font-medium text-blue-600 hover:underline cursor-pointer"
                >
                  My Notebooks
                </button>
                <span className="text-slate-400">/</span>
                <h2 className="text-xl font-bold text-slate-900">
                  {folders.find((f) => f.id === currentFolderId)?.name || "Folder"}
                </h2>
              </>
            ) : (
              <h2 className="text-xl font-bold text-slate-900">My Notebooks</h2>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 transition cursor-pointer">
              <Upload className="h-4 w-4 text-emerald-600" />
              {importing ? "Importing..." : "Import File"}
              <input
                type="file"
                multiple
                accept=".pdf,.txt,.md,.json,.csv,image/*"
                onChange={handleImportFile}
                className="hidden"
              />
            </label>
            {!currentFolderId && (
              <button
                onClick={handleCreateFolder}
                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 transition cursor-pointer"
              >
                <FolderPlus className="h-4 w-4 text-blue-600" />
                New Folder
              </button>
            )}
            <button
              onClick={handleCreateNotebook}
              className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 transition cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              New Notebook
            </button>
          </div>
        </div>

        {/* Folders Grid (Root only) */}
        {!currentFolderId && folders.length > 0 && (
          <div className="mb-8">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Folders
            </h3>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {folders.map((folder) => {
                const count = notebooks.filter((nb) => nb.folderId === folder.id).length;
                return (
                  <div
                    key={folder.id}
                    onClick={() => setCurrentFolderId(folder.id)}
                    className="group relative flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm transition hover:border-blue-300 hover:shadow-md cursor-pointer"
                  >
                    <FolderIcon
                      className="h-8 w-8 shrink-0"
                      style={{ color: folder.color, fill: folder.color }}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-800">
                        {folder.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {count} {count === 1 ? "notebook" : "notebooks"}
                      </p>
                    </div>
                    <div className="relative">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenuId(openMenuId === folder.id ? null : folder.id);
                        }}
                        title="More options"
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                      {openMenuId === folder.id && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-0 top-9 z-20 w-36 rounded-xl border border-slate-200 bg-white py-1 shadow-lg"
                        >
                          <button
                            onClick={(e) => {
                              setOpenMenuId(null);
                              handleShareItem(
                                folder.name,
                                `${folder.name}.syncbook-folder.json`,
                                {
                                  folder,
                                  notebooks: notebooks.filter(
                                    (nb) => nb.folderId === folder.id
                                  ),
                                },
                                e
                              );
                            }}
                            className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            <Share2 className="h-3.5 w-3.5" />
                            Share
                          </button>
                          <button
                            onClick={(e) => {
                              setOpenMenuId(null);
                              handleExportFolder(folder, e);
                            }}
                            className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Export
                          </button>
                          <button
                            onClick={(e) => {
                              setOpenMenuId(null);
                              handleDeleteFolder(folder.id, e);
                            }}
                            className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Notebooks Grid */}
        {visibleNotebooks.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white p-12 text-center">
            <p className="text-slate-500">
              No notebooks here yet. Click <strong>New Notebook</strong> to start writing!
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {visibleNotebooks.map((nb) => (
                <div
                  key={nb.id}
                  onClick={() => handleOpenNotebook(nb)}
                  className="group relative flex flex-col cursor-pointer"
                >
                  <div
                    style={{ backgroundColor: nb.coverColor }}
                    className="aspect-[3/4] w-full rounded-r-xl rounded-l-sm shadow-md transition group-hover:-translate-y-1 group-hover:shadow-lg flex items-end p-4 relative overflow-hidden"
                  >
                    <div className="absolute left-0 top-0 bottom-0 w-3 bg-black/15" />
                    <div className="absolute right-2 top-2 z-10">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenuId(openMenuId === nb.id ? null : nb.id);
                        }}
                        title="More options"
                        className="rounded-lg bg-black/35 p-1.5 text-white hover:bg-black/50 cursor-pointer"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                      {openMenuId === nb.id && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-0 top-9 z-20 w-36 rounded-xl border border-slate-200 bg-white py-1 shadow-lg"
                        >
                          <button
                            onClick={(e) => {
                              setOpenMenuId(null);
                              handleShareItem(
                                nb.title,
                                `${nb.title}.syncbook.json`,
                                nb,
                                e
                              );
                            }}
                            className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            <Share2 className="h-3.5 w-3.5" />
                            Share
                          </button>
                          <button
                            onClick={(e) => {
                              setOpenMenuId(null);
                              handleExportNotebook(nb, e);
                            }}
                            className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Export
                          </button>
                          <button
                            onClick={(e) => {
                              setOpenMenuId(null);
                              handleDeleteNotebook(nb.id, e);
                            }}
                            className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </div>
                      )}
                    </div>
                    <span className="text-white font-semibold text-sm line-clamp-2 drop-shadow-sm">
                      {nb.title}
                    </span>
                  </div>
                  <span className="mt-2 text-xs text-slate-500">
                    {nb.pageCount ?? nb.pages.length}{" "}
                    {(nb.pageCount ?? nb.pages.length) === 1 ? "page" : "pages"}
                  </span>
                </div>
              ))}
          </div>
        )}
      </main>
    </div>
  );
}
