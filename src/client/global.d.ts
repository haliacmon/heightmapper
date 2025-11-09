export {};

declare global {
  interface Window {
    Tangram: any;
    gui: any;
    layer: any;
    scene: any;
    stop: () => void;
    go: () => void;
    dat: any;
  }

  const Tangram: any;
  const L: any;
  const saveAs: (data: Blob, filename: string) => void;
}
