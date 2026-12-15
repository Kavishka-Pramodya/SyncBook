import { PageData } from "@/types/notebook";

export async function pdfFileToPages(file: File): Promise<PageData[]> {
  const pdfjsLib = await import("pdfjs-dist");
  pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const pages: PageData[] = [];

  const renderPage = async (pageNum: number): Promise<PageData | null> => {
    const page = await pdf.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1.0 });

    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) return null;

    canvas.width = viewport.width;
    canvas.height = viewport.height;

    await page.render({ canvasContext: context, viewport, canvas }).promise;
    const imageUrl = canvas.toDataURL("image/jpeg", 0.55);

    return {
      id: crypto.randomUUID(),
      template: "blank",
      strokes: [],
      textBoxes: [],
      imageUrl,
      width: Math.round(viewport.width),
      height: Math.round(viewport.height),
    };
  };

  const pageNumbers = Array.from({ length: pdf.numPages }, (_, i) => i + 1);
  const results = await Promise.all(pageNumbers.map(renderPage));
  results.forEach((p) => {
    if (p) pages.push(p);
  });

  return pages;
}
