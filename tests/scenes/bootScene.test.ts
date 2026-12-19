import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BOOT_ERROR_FONT_SIZE,
  BOOT_ERROR_WRAP,
  BOOT_IMAGES,
  BOOT_SPRITESHEETS,
} from '../../src/bootConfig';
import { MAP_IDS } from '../../src/core/mapIds';
import {
  TILESET_ASSET,
  TILESET_IMAGE_HEIGHT,
  TILESET_IMAGE_WIDTH,
  TILESET_KEY,
} from '../../src/core/tilemapConfig';
import uiSpritesheets from '../../src/uiSpritesheets.json';

vi.mock('phaser', () => {
  class Scene {
    constructor() {}
  }
  return { default: { Scene } };
});

import { BootScene } from '../../src/scenes/BootScene';
import { SETTINGS_KEY, WARNING_SESSION_KEY } from '../../src/ui/settings';

interface LoadCall {
  kind: 'image' | 'spritesheet' | 'tilemap';
  key: string;
  url: string;
  config?: unknown;
}

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial));
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => {
      data.delete(key);
    },
    setItem: (key, value) => {
      data.set(key, String(value));
    },
  };
}

function textNode(x: number, y: number, value: string, style?: { fontSize?: string; wordWrap?: { width?: number } }) {
  return {
    x,
    y,
    text: value,
    style,
    origin: null as [number, number] | null,
    destroyed: false,
    setOrigin(ox: number, oy: number) {
      this.origin = [ox, oy];
      return this;
    },
    setText(next: string) {
      this.text = next;
      return this;
    },
    destroy() {
      this.destroyed = true;
    },
  };
}

function attachBoot() {
  const loadCalls: LoadCall[] = [];
  const texts: ReturnType<typeof textNode>[] = [];
  const started: string[] = [];
  const stopped: string[] = [];
  const listeners = new Map<string, Array<(...args: unknown[]) => void>>();
  const services = new Map<string, unknown>();
  const audio = { load: vi.fn(async (_base: string) => undefined) };
  services.set('audio', audio);
  let baseUrl = '';
  const graphics = {
    clear: () => undefined,
    fillStyle: () => undefined,
    fillRect: () => undefined,
    lineStyle: () => undefined,
    strokeRect: () => undefined,
    destroy: () => undefined,
  };
  const load = {
    setBaseURL: (url: string) => {
      baseUrl = url;
    },
    image: (key: string, url: string) => {
      loadCalls.push({ kind: 'image', key, url });
    },
    tilemapTiledJSON: (key: string, url: string) => {
      loadCalls.push({ kind: 'tilemap', key, url });
    },
    spritesheet: (key: string, url: string, config: unknown) => {
      loadCalls.push({ kind: 'spritesheet', key, url, config });
    },
    on: (event: string, fn: (...args: unknown[]) => void) => {
      const list = listeners.get(event) ?? [];
      list.push(fn);
      listeners.set(event, list);
    },
    off: (event: string, fn: (...args: unknown[]) => void) => {
      const list = listeners.get(event);
      if (!list) return;
      const index = list.indexOf(fn);
      if (index >= 0) list.splice(index, 1);
    },
  };
  const scene = new BootScene();
  const host = scene as unknown as {
    load: typeof load;
    add: {
      graphics: () => typeof graphics;
      text: (x: number, y: number, value: string, style?: { fontSize?: string; wordWrap?: { width?: number } }) => ReturnType<typeof textNode>;
      rectangle?: () => unknown;
    };
    registry: { get: (key: string) => unknown; set: (key: string, value: unknown) => void };
    textures: { exists: (key: string) => boolean; get: (key: string) => unknown };
    scene: { start: (key: string) => void; stop: (key: string) => void };
    cameras: { main: { setBackgroundColor: (color: string) => void } };
  };
  host.load = load;
  host.add = {
    graphics: () => graphics,
    text: (x, y, value, style) => {
      const node = textNode(x, y, value, style);
      texts.push(node);
      return node;
    },
  };
  host.registry = {
    get: (key) => services.get(key),
    set: (key, value) => {
      services.set(key, value);
    },
  };
  const sheetConfig = uiSpritesheets.sheets as Record<
    string,
    { targetColumns: number; targetRows: number }
  >;
  const textureSizes: Record<string, { width: number; height: number }> = {
    [TILESET_KEY]: { width: TILESET_IMAGE_WIDTH, height: TILESET_IMAGE_HEIGHT },
  };
  for (const [key, sheet] of Object.entries(BOOT_SPRITESHEETS)) {
    const config = sheetConfig[key];
    textureSizes[key] = {
      width: (config?.targetColumns ?? 1) * sheet.frameWidth,
      height: (config?.targetRows ?? 1) * sheet.frameHeight,
    };
  }
  host.textures = {
    exists: (key) => key in textureSizes,
    get: (key) => {
      const size = textureSizes[key];
      return size ? { getSourceImage: () => size } : null;
    },
  };
  host.scene = {
    start: (key) => {
      started.push(key);
    },
    stop: (key) => {
      stopped.push(key);
    },
  };
  host.cameras = { main: { setBackgroundColor: () => undefined } };
  return {
    scene,
    loadCalls,
    texts,
    started,
    stopped,
    services,
    audio,
    baseUrl: () => baseUrl,
    loadErrorHandler: () => [...(listeners.get('loaderror') ?? [])][0] as ((file: { key?: string; url?: string }) => void) | undefined,
  };
}

function publicReadFetch(): typeof fetch {
  return vi.fn(async (input: string | URL | Request) => {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.pathname : input.url;
    const rel = raw.replace(/^\.\//, '').replace(/^\//, '');
    let text = '';
    try {
      text = readFileSync(path.resolve('public', rel), 'utf8');
    } catch {
      return { ok: false, status: 404, text: async () => '', arrayBuffer: async () => new ArrayBuffer(0) } as unknown as Response;
    }
    return { ok: true, status: 200, text: async () => text, arrayBuffer: async () => new ArrayBuffer(0) } as unknown as Response;
  }) as unknown as typeof fetch;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('BootScene behaviour', () => {
  it('preloads the tileset, maps, spritesheets and images from the boot config', () => {
    const host = attachBoot();
    host.scene.preload();

    expect(host.baseUrl()).toBe(import.meta.env.BASE_URL);
    const images = host.loadCalls.filter((call) => call.kind === 'image');
    const tilemaps = host.loadCalls.filter((call) => call.kind === 'tilemap');
    const sheets = host.loadCalls.filter((call) => call.kind === 'spritesheet');

    expect(images.map((call) => [call.key, call.url])).toEqual([[TILESET_KEY, TILESET_ASSET], ...BOOT_IMAGES]);
    expect(tilemaps.map((call) => [call.key, call.url])).toEqual(MAP_IDS.map((id) => [id, `maps/${id}.tmj`]));
    expect(sheets).toEqual(
      Object.entries(BOOT_SPRITESHEETS).map(([key, sheet]) => ({
        kind: 'spritesheet',
        key,
        url: sheet.url,
        config: { frameWidth: sheet.frameWidth, frameHeight: sheet.frameHeight },
      })),
    );
  });

  it('shows the configured error screen after a load error and does not route to another scene', async () => {
    const host = attachBoot();
    host.scene.preload();
    host.loadErrorHandler()?.({ key: 'mansion', url: 'tilesets/mansion.webp' });
    await host.scene.create();

    expect(host.started).toEqual([]);
    const error = host.texts.find((entry) => entry.text.includes('mansion'));
    expect(error).toBeDefined();
    expect(error?.style?.fontSize).toBe(`${BOOT_ERROR_FONT_SIZE}px`);
    expect(error?.style?.wordWrap?.width).toBe(BOOT_ERROR_WRAP);
  });

  it('loads content and routes to Warning first, then Title once the warning was consumed', async () => {
    const sessionStorage = memoryStorage();
    const localStorage = memoryStorage({ [SETTINGS_KEY]: JSON.stringify({ showWarning: false }) });
    vi.stubGlobal('localStorage', localStorage);
    vi.stubGlobal('sessionStorage', sessionStorage);
    vi.stubGlobal('fetch', publicReadFetch());
    vi.stubGlobal('document', { getElementById: () => null });

    const first = attachBoot();
    await first.scene.create();
    expect(first.started).toEqual(['Warning']);
    expect(first.services.get('content')).toBeDefined();
    expect(first.services.get('i18n')).toBeDefined();
    expect(first.audio.load).toHaveBeenCalledWith(import.meta.env.BASE_URL);

    const second = attachBoot();
    await second.scene.create();
    expect(second.started).toEqual(['Title']);
    expect(sessionStorage.getItem(WARNING_SESSION_KEY)).toBe('1');
  });
});
