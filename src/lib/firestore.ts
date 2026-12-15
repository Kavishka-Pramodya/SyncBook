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

export async function saveNotebook(notebook: Notebook): Promise<void> {
  const ref = doc(db, NOTEBOOKS_COLLECTION, notebook.id);
  await setDoc(ref, { ...notebook, updatedAt: Date.now() }, { merge: true });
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
