/** The structured-clone-safe representation stored in IndexedDB. */
export interface HandoffRecord {
  name: string;
  type: string;
  lastModified: number;
  bytes: ArrayBuffer;
}

/** @param file File selected by the user. @returns A plain record suitable for IndexedDB. */
export async function fileToRecord(file: File): Promise<HandoffRecord> {
  return { name: file.name, type: file.type, lastModified: file.lastModified, bytes: await file.arrayBuffer() };
}

/** @param record Plain IndexedDB handoff record. @returns The reconstructed browser file. */
export function recordToFile(record: HandoffRecord): File {
  return new File([record.bytes], record.name, { type: record.type, lastModified: record.lastModified });
}

/**
 * Opens a short-lived transaction. Reads and deletes commit together, including across tabs.
 * @param ticket Random identifier created by the landing.
 * @param file File to deposit, or omitted to consume the ticket.
 * @returns The consumed file once the write or deletion has committed.
 */
export async function handoff(ticket: string, file?: File): Promise<File | undefined> {
  const record = file ? await fileToRecord(file) : undefined;
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("trangpdf-handoff", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("files");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction("files", "readwrite");
      const store = transaction.objectStore("files");
      let result: File | undefined;
      if (record) store.add(record, ticket);
      else {
        const read = store.get(ticket);
        read.onsuccess = () => {
          result = read.result ? recordToFile(read.result as HandoffRecord) : undefined;
        };
        store.delete(ticket);
      }
      transaction.oncomplete = () => {
        db.close();
        resolve(result);
      };
      transaction.onabort = () => {
        db.close();
        reject(transaction.error);
      };
      transaction.onerror = () => {
        db.close();
        reject(transaction.error);
      };
    };
  });
}
