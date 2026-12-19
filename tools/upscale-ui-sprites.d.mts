export interface UiSheet {
  name: string;
  url: string;
  sourceColumns: number;
  sourceRows: number;
  sourceFrameW: number;
  sourceFrameH: number;
  targetColumns: number;
  targetRows: number;
  targetFrameW: number;
  targetFrameH: number;
}

export interface UpscaledSheet {
  buffer: Buffer;
  width: number;
  height: number;
}

export const DEFAULT_ROOT: string;
export const UI_SHEETS: UiSheet[];
export function targetSize(sheet: UiSheet): { width: number; height: number };
export function sourceSize(sheet: UiSheet): { width: number; height: number };
export function upscaleSheet(input: Buffer, sheet: UiSheet): Promise<UpscaledSheet>;
export function upscaleUiSprites(options?: {
  src?: string;
  out?: string;
}): Promise<Array<UiSheet & { status: string; width: number; height: number }>>;
