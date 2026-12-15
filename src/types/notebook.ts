export type ToolType = "pen" | "highlighter" | "eraser" | "text";

export type PaperTemplate = "blank" | "lined" | "grid" | "dotted";

export interface Point {
  x: number;
  y: number;
}

export interface Stroke {
  id: string;
  tool: "pen" | "highlighter";
  color: string;
  size: number;
  points: Point[];
}

export interface TextBox {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
  fontSize: number;
}

export interface PageData {
  id: string;
  template: PaperTemplate;
  strokes: Stroke[];
  textBoxes: TextBox[];
  imageUrl?: string;
  pdfUrl?: string;
  width?: number;
  height?: number;
}

export interface Folder {
  id: string;
  userId: string;
  name: string;
  color: string;
  createdAt: number;
}

export interface Notebook {
  id: string;
  userId: string;
  folderId?: string | null;
  title: string;
  coverColor: string;
  pages: PageData[];
  pageCount?: number;
  createdAt: number;
  updatedAt: number;
}
