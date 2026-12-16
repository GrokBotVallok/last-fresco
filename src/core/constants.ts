export const SCHEMA_VERSION = 2;
export const TILE = 16;
export const MAP_W = 24;
export const MAP_H = 16;
export const SCREEN_W = 480;
export const SCREEN_H = 320;
// HUD strip height and top edge. The values follow SCREEN_H so the deferred
// 480x270 / 46px switch (#5) only has to update the constants here.
export const HUD_H = 64;
export const HUD_Y = SCREEN_H - HUD_H;
export const MAP_OX = 48;
export const MAP_OY = 0;
export const SAVE_KEY = 'poslednyaya-freska:v1';
