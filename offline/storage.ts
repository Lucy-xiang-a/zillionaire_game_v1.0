const memory = new Map<string, string>();
const prefix = 'zillionaire-offline:';
export let persistent = true;
try { localStorage.setItem(prefix+'probe','1'); localStorage.removeItem(prefix+'probe'); } catch { persistent=false; }
export const offlineStorage = {
  getItem(key:string):string|null {
    if (memory.has(key)) return memory.get(key)!;
    try { return persistent ? localStorage.getItem(prefix+key) : null; } catch { persistent=false; return null; }
  },
  setItem(key:string,value:string) {
    memory.set(key,value);
    try { if(persistent)localStorage.setItem(prefix+key,value); } catch { persistent=false; window.dispatchEvent(new Event('offline-storage-failed')); }
  },
  removeItem(key:string) { memory.delete(key);try {if(persistent)localStorage.removeItem(prefix+key);}catch{persistent=false;} },
};
