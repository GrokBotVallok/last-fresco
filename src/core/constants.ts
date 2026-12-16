export const SCHEMA_VERSION = 2;
export const TILE = 16;
export const MAP_W = 30;
export const MAP_H = 14;
export const SCREEN_W = 480;
export const SCREEN_H = 320;
// HUD strip height and top edge. The 480x270 screen / 46px HUD switch is
// tracked in #18; prototype maps are 30x14 with no horizontal offset (#5).
export const HUD_H = 64;
export const HUD_Y = SCREEN_H - HUD_H;
export const MAP_OX = 0;
export const MAP_OY = 0;
export const SAVE_KEY = 'poslednyaya-freska:v1';
