const { contextBridge, ipcRenderer } = require('electron');
const inv = (c, ...a) => ipcRenderer.invoke(c, ...a);
contextBridge.exposeInMainWorld('leagueFS', {
  list: () => inv('fs:list'), create: n => inv('fs:create', n), read: n => inv('fs:read', n), write: (n, c, t) => inv('fs:write', n, c, t),
  trash: n => inv('fs:trash', n), getLast: () => inv('fs:getLast'), setLast: n => inv('fs:setLast', n), reveal: n => inv('fs:reveal', n), base: () => inv('fs:base'),
  onFlushRequest: f => ipcRenderer.on('fs:flushRequest', () => f()), closeReady: () => ipcRenderer.send('fs:closeReady'),
  saveFile: (name, text) => inv('file:save', name, text), openFile: () => inv('file:open')
});
contextBridge.exposeInMainWorld('leagueLogos', {
  info: () => inv('logos:info'), sync: force => inv('logos:sync', force), pick: key => inv('logos:pick', key), open: () => inv('logos:open'),
  onProgress: f => ipcRenderer.on('logos:progress', (_e, p) => f(p))
});
