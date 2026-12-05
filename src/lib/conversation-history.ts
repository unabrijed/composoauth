import { ConversationSchema, restoreComposer, type Conversation } from "./conversation-state";

const databaseName = "oauth-launchpad-conversations-v1";
let connection: Promise<IDBDatabase> | undefined;
function open() {
  if (!connection) connection = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => { request.result.createObjectStore("chats", { keyPath: "id" }); request.result.createObjectStore("preferences"); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error("Browser history is unavailable"));
    request.onblocked = () => reject(new Error("Close other tabs to update browser history"));
  }).catch((error) => { connection = undefined; throw error; });
  return connection;
}
async function transaction<T>(store: string, mode: IDBTransactionMode, action: (objectStore: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode); const request = action(tx.objectStore(store));
    tx.oncomplete = () => resolve(request.result); tx.onerror = tx.onabort = () => reject(new Error("Browser history could not be saved"));
  });
}
export async function loadHistory(): Promise<Conversation[]> {
  const values = await transaction("chats", "readonly", (s) => s.getAll());
  return values.flatMap((value) => { const parsed = ConversationSchema.safeParse(value); return parsed.success ? [restoreComposer(parsed.data)] : []; }).sort((a,b) => b.updatedAt.localeCompare(a.updatedAt));
}
export async function saveConversation(chat: Conversation) { await transaction("chats", "readwrite", (s) => s.put(chat)); }
export async function deleteConversation(id: string) { await transaction("chats", "readwrite", (s) => s.delete(id)); }
export async function activeConversation(id?: string): Promise<string | undefined> {
  if (id) { await transaction("preferences", "readwrite", (s) => s.put(id, "active")); return id; }
  const result = await transaction("preferences", "readonly", (s) => s.get("active"));
  return typeof result === "string" ? result : undefined;
}
