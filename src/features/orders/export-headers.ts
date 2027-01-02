/** What the answer with the order list says beside the file: how many orders are in it, and how many the choice leaves. The server writes them and the window in Studio reads them, because the window's own earlier count may have failed. */
export const exportHeaders = { rows: "X-Orders-In-File", total: "X-Orders-Total" } as const;
