import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
  query,
  where,
} from "firebase/firestore";
import { db } from "./firebase";
import { Folder, Notebook, PageData } from "@/types/notebook";

const NOTEBOOKS_COLLECTION = "notebooks";
const FOLDERS_COLLECTION = "folders";

export async function fetchUserNotebooks(userId: string): Promise<Notebook[]> {
  const q = query(
    collection(db, NOTEBOOKS_COLLECTION),
    where("userId", "==", userId)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs
    .map((d) => d.data() as Notebook)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function fetchSingleNotebookPage(
  notebookId: string,
  order: number
): Promise<PageData | null> {
  const q = query(
    collection(db, NOTEBOOKS_COLLECTION, notebookId, "pages"),
    where("order", "==", order)
  );
  const snap = await getDocs(q);
  if (snap.empty) return null;
  return snap.docs[0].data() as PageData;
}

export async function fetchNotebookPages(notebookId: string): Promise<PageData[]> {
  const pagesSnap = await getDocs(
    collection(db, NOTEBOOKS_COLLECTION, notebookId, "pages")
  );
  if (pagesSnap.empty) return [];
  return pagesSnap.docs
    .map((p) => p.data() as PageData & { order?: number })
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

export async function saveNotebook(notebook: Notebook): Promise<void> {
  const ref = doc(db, NOTEBOOKS_COLLECTION, notebook.id);
  const { pages, ...meta } = notebook;
  await setDoc(
    ref,
    { ...meta, pages: [], pageCount: pages.length, updatedAt: Date.now() },
    { merge: true }
  );

  await Promise.all(
    pages.map((page, idx) => {
      const pageRef = doc(db, NOTEBOOKS_COLLECTION, notebook.id, "pages", page.id);
      return setDoc(pageRef, { ...page, order: idx }, { merge: true });
    })
  );
}

export async function deleteNotebook(notebookId: string): Promise<void> {
  const ref = doc(db, NOTEBOOKS_COLLECTION, notebookId);
  await deleteDoc(ref);
}

export async function fetchUserFolders(userId: string): Promise<Folder[]> {
  const q = query(
    collection(db, FOLDERS_COLLECTION),
    where("userId", "==", userId)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs
    .map((d) => d.data() as Folder)
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveFolder(folder: Folder): Promise<void> {
  const ref = doc(db, FOLDERS_COLLECTION, folder.id);
  await setDoc(ref, folder, { merge: true });
}

export async function deleteFolder(folderId: string): Promise<void> {
  const ref = doc(db, FOLDERS_COLLECTION, folderId);
  await deleteDoc(ref);
}

export function createDefaultPage(): PageData {
  return {
    id: crypto.randomUUID(),
    template: "lined",
    strokes: [],
    textBoxes: [],
  };
}
