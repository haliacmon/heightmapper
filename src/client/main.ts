/* eslint-disable @typescript-eslint/no-explicit-any */
(() => {
  'use strict';

  const mapStartLocationDefault: [number, number, number] = [0, 0, 2];
  let mapStartLocation: [number, number, number] = [...mapStartLocationDefault];
  let globalMin = 0;
  let uminValue: number | undefined;
  let umaxValue: number | undefined;
  let sceneLoaded = false;
  let moving = false;
  let analysing = false;
  let done = false;
  let tempCanvas: HTMLCanvasElement;
  let spread = 1;
  let lastUmax: number | null = null;
  let diff: number | null = null;
  let stopped = false;
  let widening = false;
  const tempFactor = 8; // size of tempCanvas relative to main canvas: 1/n

  // Renderer:
  // byte to mb factor:
  const mbFactor = 1.0 / (1024 * 1024);
  let zoomRender = 2;
  const minZoomRender = 1;
  const maxZoomRender = 8; // if you need more, fork this repo and use your own api key!

  const renderName = { name: 'render' };

  /*** URL parsing ***/

  // leaflet-style URL hash pattern:
  // #[zoom],[lat],[lng]
  const urlHash = window.location.hash.slice(1, window.location.hash.length).split('/');

  if (urlHash.length === 3) {
    mapStartLocation = [Number(urlHash[1]), Number(urlHash[2]), Number(urlHash[0])];
  }

  /*** Map ***/

  const mapInstance = L.map('map', {
    keyboardZoomOffset: 0.05,
    inertiaDeceleration: 10000,
    zoomSnap: 0.001
  });

  const layer = Tangram.leafletLayer({
    scene: 'scene.yaml',
    attribution:
      'Map by <a href="https://mapzen.com/tangram" target="_blank">Tangram</a> | <a href="https://github.com/tangrams/heightmapper" target="_blank">Fork This</a>',
    postUpdate() {
      if (window.gui.autoexpose && !stopped) {
        if (!analysing && !done) {
          expose();
        } else if (analysing && !done) {
          startAnalysis();
        } else if (done) {
          done = false;
        }
      }
    }
  });

  function debounce<T extends (...args: any[]) => void>(func: T, wait: number, immediate?: boolean) {
    let timeout: ReturnType<typeof setTimeout> | null = null;
    return function debounced(this: unknown, ...args: Parameters<T>) {
      const later = () => {
        timeout = null;
        if (!immediate) func.apply(this, args);
      };
      const callNow = immediate && !timeout;
      if (timeout) clearTimeout(timeout);
      timeout = setTimeout(later, wait);
      if (callNow) func.apply(this, args);
    };
  }

  function expose() {
    analysing = true;
    if (typeof window.gui !== 'undefined' && window.gui.autoexpose === false) return false;
    if (sceneLoaded) {
      startAnalysis();
    } else {
      layer.scene.initializing.then(() => {
        startAnalysis();
      });
    }
    return true;
  }

  function updateGUI() {
    for (const controller of window.gui.__controllers) {
      controller.updateDisplay();
    }
  }

  function startAnalysis() {
    const levels = analyse();
    if (!levels) {
      return;
    }
    diff = levels.max - (lastUmax ?? 0);
    if (typeof levels.max !== 'undefined') {
      lastUmax = levels.max;
    } else {
      diff = 1;
    }
    widening = diff < 0 ? false : true;
    if (levels) {
      layer.scene.styles.hillshade.shaders.uniforms.u_min = levels.min;
      layer.scene.styles.hillshade.shaders.uniforms.u_max = levels.max;
    }
    layer.scene.requestRedraw();
  }

  function analyse() {
    const ctx = tempCanvas.getContext('2d');
    if (!ctx) {
      return false;
    }
    ctx.clearRect(0, 0, tempCanvas.width, tempCanvas.height);

    ctx.drawImage(
      layer.scene.canvas,
      0,
      0,
      layer.scene.canvas.width / tempFactor,
      layer.scene.canvas.height / tempFactor
    );

    const pixels = ctx.getImageData(0, 0, tempCanvas.width, tempCanvas.height);

    let val: number;
    const counts: Record<number, number> = {};
    let empty = true;
    let max = 0;
    let min = 255;
    for (let i = 0; i < tempCanvas.height * tempCanvas.width * 4; i += 4) {
      val = pixels.data[i];
      const alpha = pixels.data[i + 3];
      if (alpha === 0) {
        continue;
      }
      empty = false;
      counts[val] = counts[val] ? counts[val] + 1 : 1;
      min = Math.min(min, val);
      max = Math.max(max, val);
    }

    if (empty) {
      return false;
    }
    if (max > 253 && min < 4 && !widening) {
      analysing = false;
      done = true;
      spread = 2;
      return false;
    }
    if (max > 252 && min < 4 && widening) {
      spread *= 2;
      spread = Math.min(spread, 512);
      max += spread;
      min -= spread;
    }

    const range = window.gui.u_max - window.gui.u_min;
    const minAdj = (min / 255) * range + window.gui.u_min;
    const maxAdj = (max / 255) * range + window.gui.u_min;

    const minClamped = Math.max(minAdj, -11000);
    const maxClamped = Math.min(maxAdj, 8900);
    const minFinal = window.gui.include_oceans ? minClamped : Math.max(minClamped, 0);
    let maxFinal = maxClamped;

    if (minFinal === maxFinal) maxFinal += 10;

    const zrange = window.gui.u_max - window.gui.u_min;
    const xscale = zrange / layer.scene.view.size.meters.x;
    window.gui.scaleFactor = `${xscale}`;

    layer.scene.styles.hillshade.shaders.uniforms.u_min = minFinal;
    layer.scene.styles.hillshade.shaders.uniforms.u_max = maxFinal;

    window.gui.u_min = minFinal;
    window.gui.u_max = maxFinal;
    updateGUI();

    return { max: maxFinal, min: minFinal };
  }

  window.layer = layer;
  const { scene } = layer;
  window.scene = scene;

  mapInstance.setView(mapStartLocation.slice(0, 3), mapStartLocation[2]);

  const hash = new L.Hash(mapInstance);
  void hash;

  let gui: any;

  function addGUI() {
    gui.domElement.parentNode.style.zIndex = 5;
    window.gui = gui;
    gui.u_max = 8848;
    gui
      .add(gui, 'u_max', -10916, 8848)
      .name('max elevation')
      .onChange((value: number) => {
        scene.styles.hillshade.shaders.uniforms.u_max = value;
        scene.requestRedraw();
      });
    gui.u_min = 0;
    gui
      .add(gui, 'u_min', -10916, 8848)
      .name('min elevation')
      .onChange((value: number) => {
        scene.styles.hillshade.shaders.uniforms.u_min = value;
        scene.requestRedraw();
      });

    gui.scaleFactor = '1';
    gui.add(gui, 'scaleFactor').name('z:x scale factor');

    gui.autoexpose = true;
    gui
      .add(gui, 'autoexpose')
      .name('auto-exposure')
      .onChange((value: boolean) => {
        sliderState(!value);
        if (value) {
          uminValue = gui.u_min;
          umaxValue = gui.u_max;
          lastUmax = 0;
          expose();
        } else if (typeof uminValue !== 'undefined') {
          scene.styles.hillshade.shaders.uniforms.u_min = uminValue;
          scene.styles.hillshade.shaders.uniforms.u_max = umaxValue;
          scene.requestRedraw();
          gui.u_min = uminValue;
          gui.u_max = umaxValue;
          updateGUI();
        }
      });

    gui.include_oceans = false;
    gui
      .add(gui, 'include_oceans')
      .name('include ocean data')
      .onChange((value: boolean) => {
        globalMin = value ? -11000 : 0;
        gui.u_min = globalMin;
        scene.styles.hillshade.shaders.uniforms.u_min = globalMin;
        expose();
      });

    gui.map_lines = false;
    gui.add(gui, 'map_lines').name('map lines').onChange((value: boolean) => {
      toggleLines(value);
    });

    gui.map_labels = false;
    gui.add(gui, 'map_labels').name('map labels').onChange((value: boolean) => {
      toggleLabels(value);
    });

    gui.export = function exportImage() {
      return scene.screenshot().then((screenshot: { blob: Blob }) => {
        saveAs(screenshot.blob, `heightmapper-${+new Date()}.png`);
      });
    };
    gui.add(gui, 'export');

    gui.zoomRender = zoomRender;
    gui
      .add(gui, 'zoomRender', minZoomRender, maxZoomRender, 1)
      .name('Render Multiplier')
      .onChange((value: number) => {
        zoomRender = Math.round(value);
      });

    gui.renderName = renderName.name;
    const rendernameInput = gui.add(gui, 'renderName').name('Render Name').onChange((value: string) => {
      renderName.name = value;
    });
    rendernameInput.domElement.id = 'renderName';

    gui.render = function render() {
      void renderView();
    };

    gui.add(gui, 'render');

    gui.help = function help() {
      toggleHelp(true);
    };
    gui.add(gui, 'help');
    gui.__controllers[2].domElement.firstChild.setAttribute('readonly', 'true');
  }

  function stop() {
    stopped = true;
  }
  function go() {
    stopped = false;
  }

  async function renderView() {
    const zoomFactor = zoomRender * window.devicePixelRatio;
    const originalX = scene.canvas.width;
    const originalY = scene.canvas.height;
    const outputX = originalX * zoomRender;
    const outputY = originalY * zoomRender;
    const sizeMb = Math.ceil(scene.canvas.width * scene.canvas.height * zoomFactor * mbFactor);
    const status = window.confirm(
      `Potential image size with ${zoomRender}x zoom render: ${sizeMb} MB\nEstimated dimensions: ${outputX}X${outputY} pixels.\nAn Alert will display when the render is complete.\nThis will take some time, continue?`
    );

    if (!status) {
      return;
    }

    mapInstance.invalidateSize(true);

    logRenderStep('Preparing render');

    const originalBounds = mapInstance.getBounds();

    const preRenderAutoExposureState = gui.autoexpose;
    gui.autoexpose = false;
    const widthPerCell = scene.canvas.width / zoomFactor;
    const heightPerCell = scene.canvas.height / zoomFactor;
    const captures: string[] = [];
    const captureOrigins: { x: number; y: number }[] = [];
    const cells: any[] = [];
    for (let i = 0; i < zoomRender; i++) {
      for (let j = 0; j < zoomRender; j++) {
        const nwPoint = L.point(i * widthPerCell, j * heightPerCell, false);
        const sePoint = L.point(nwPoint.x + widthPerCell, nwPoint.y + heightPerCell, false);
        const topLeftCoords = mapInstance.containerPointToLatLng(nwPoint);
        const bottomRightCoords = mapInstance.containerPointToLatLng(sePoint);
        const bounds = L.latLngBounds(topLeftCoords, bottomRightCoords);
        captureOrigins.push(nwPoint);
        cells.push(bounds);
      }
    }

    logRenderStep('Rendering cells');

    let count = 0;
    for (const bounds of cells) {
      await (async () =>
        new Promise<void>((resolve) => {
          mapInstance.once('moveend zoomend', resolve);
          mapInstance.fitBounds(bounds);
        }))();
      await awaitViewComplete().then(async () => {
        const renderedCell = await scene.screenshot();
        captures[count] = renderedCell.url;
        count++;
      });
    }

    logRenderStep('Stitching cells');

    const stitchedCanvas = document.createElement('canvas');
    stitchedCanvas.width = outputX;
    stitchedCanvas.height = outputY;

    const stitchedCanvasContext = stitchedCanvas.getContext('2d');
    if (!stitchedCanvasContext) {
      return;
    }

    const promises = captures.map((capture, index) => {
      const origin = captureOrigins[index];
      const image = document.createElement('img');
      image.crossOrigin = 'Anonymous';
      image.src = capture;
      return new Promise((resolve) => {
        image.onload = () => {
          stitchedCanvasContext.drawImage(image, origin.x, origin.y, widthPerCell, heightPerCell);
          resolve(true);
        };
      });
    });

    await Promise.all(promises);

    const renderNameValue = renderName.name || 'render';
    const blob = await getCanvasBlob(stitchedCanvas);
    if (blob) {
      saveAs(blob, `${renderNameValue}-${Date.now()}.png`);
    }

    logRenderStep('Restoring state');

    mapInstance.fitBounds(originalBounds);

    gui.autoexpose = preRenderAutoExposureState;
    await new Promise((resolve) => {
      const checkScene = () => {
        if (scene.view_complete === true) {
          resolve(true);
        } else {
          window.requestAnimationFrame(checkScene);
        }
      };
      window.requestAnimationFrame(checkScene);
    });

    expose();
  }

  function awaitViewComplete() {
    return new Promise<void>((resolve) => {
      const checkScene = () => {
        if (scene.view_complete === true) {
          resolve();
        } else {
          window.requestAnimationFrame(checkScene);
        }
      };
      window.requestAnimationFrame(checkScene);
    });
  }

  function getCanvasBlob(canvasElement: HTMLCanvasElement) {
    return new Promise<Blob | null>((resolve) => {
      canvasElement.toBlob((blob) => {
        resolve(blob);
      });
    });
  }

  function logRenderStep(title: string) {
    console.log('=========================');
    console.log(title);
    console.log('=========================');
  }

  window.stop = stop;
  window.go = go;

  function sliderState(active: boolean) {
    const pointerEvents = active ? 'auto' : 'none';
    const opacity = active ? 1 : 0.5;
    gui.__controllers[0].domElement.parentElement.style.pointerEvents = pointerEvents;
    gui.__controllers[0].domElement.parentElement.style.opacity = `${opacity}`;
    gui.__controllers[1].domElement.parentElement.style.pointerEvents = pointerEvents;
    gui.__controllers[1].domElement.parentElement.style.opacity = `${opacity}`;
  }

  function toggleHelp(active: boolean) {
    const visibility = active ? 'visible' : 'hidden';
    document.getElementById('help')!.style.visibility = visibility;
    document.getElementById('help-blocker')!.style.visibility = visibility;
  }

  function toggleNew(active: boolean) {
    const visibility = active ? 'visible' : 'hidden';
    document.getElementById('new')!.style.visibility = visibility;
    document.getElementById('help-blocker')!.style.visibility = visibility;
  }

  function toggleLines(active: boolean) {
    scene.styles.togglelines.shaders.uniforms.u_alpha = active ? 1 : 0;
    scene.requestRedraw();
  }
  function toggleLabels(active: boolean) {
    scene.styles.toggletext.shaders.uniforms.u_alpha = active ? 1 : 0;
    scene.requestRedraw();
  }

  document.onkeydown = function (e) {
    const event = e || window.event;
    if (event.which === 72 && document.activeElement !== document.querySelector('#renderName>input')) {
      const display = mapInstance._controlContainer.style.display;
      mapInstance._controlContainer.style.display = display === 'none' ? 'block' : 'none';
      (document.getElementsByClassName('dg')[0] as HTMLElement).style.display =
        display === 'none' ? 'block' : 'none';
    } else if (event.which === 27) {
      toggleHelp(false);
    }
  };

  window.addEventListener('load', () => {
    layer.on('init', () => {
      gui = new (window as any).dat.GUI({ autoPlace: true, hideable: true, width: 300 });
      addGUI();
      scene.subscribe({
        view_complete() {}
      });
      sceneLoaded = true;

      sliderState(false);
      tempCanvas = document.createElement('canvas');
      tempCanvas.width = scene.canvas.width / tempFactor;
      tempCanvas.height = scene.canvas.height / tempFactor;
    });
    layer.addTo(mapInstance);

    document.getElementById('help')!.onclick = () => {
      toggleHelp(false);
    };
    document.getElementById('new')!.onclick = () => {
      toggleNew(false);
    };
    document.getElementById('help-blocker')!.onclick = () => {
      toggleHelp(false);
      toggleNew(false);
    };

    const moveend = debounce(() => {
      moving = false;
      scene.resetViewComplete();
      scene.requestRedraw();
    }, 250);

    mapInstance.on('movestart', () => {
      moving = true;
    });
    mapInstance.on('moveend', (event: Event) => {
      void event;
      moveend();
    });
  });
})();
