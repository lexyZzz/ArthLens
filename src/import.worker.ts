import { addCSV, csvContents, type Identity, type Book } from "./files";
self.onmessage = async ({
  data,
}: {
  data: { files: File[]; identity?: Identity };
}) => {
  try {
    const book: Book = new Map();
    let size = 0,
      accepted = 0,
      skipped = 0;
    if (
      data.files.length > 500 ||
      data.files.reduce((n, f) => n + f.size, 0) > 300e6
    )
      throw Error("Choose at most 500 files totalling 300 MB.");
    for (const file of data.files) {
      const zip = file.name.toLowerCase().endsWith(".zip");
      if (!zip && file.size > 20e6)
        throw Error("Individual CSVs must be under 20 MB.");
      csvContents(new Uint8Array(await file.arrayBuffer()), zip, (text) => {
        size += text.length;
        if (size > 300e6 || text.length > 20e6)
          throw Error("Select a smaller batch of CSVs.");
        const result = addCSV(book, text, data.identity);
        accepted += result.accepted;
        skipped += result.skipped;
        if (accepted > 1000000)
          throw Error("Maximum one million bars per import.");
      });
    }
    if (!accepted)
      throw Error(
        "No valid cash-equity records found. Check exchange, identifiers, dates and column names.",
      );
    postMessage({ book, accepted, skipped });
  } catch (e) {
    postMessage({
      error: e instanceof Error ? e.message : "Unreadable CSV or ZIP.",
    });
  }
};
