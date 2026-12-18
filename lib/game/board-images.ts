const images = new Map<string, Promise<HTMLImageElement>>();

export function loadBoardImage(path: string) {
  let pending = images.get(path);
  if (!pending) {
    pending = new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.decoding = "async";
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error(`棋盘贴图加载失败：${path}`));
      image.src = path;
    }).catch(error => {
      images.delete(path);
      throw error;
    });
    images.set(path, pending);
  }
  return pending;
}
