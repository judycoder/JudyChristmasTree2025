import { Color } from 'three';

// Palette: Emerald Green, Deep Gold, Velvet Red, Metallic Silver
export const PALETTE = {
  EMERALD: new Color('#004225'),
  GOLD: new Color('#FFD700'),
  ROSE_GOLD: new Color('#B76E79'),
  VELVET_RED: new Color('#4a0404'),
  SILVER: new Color('#C0C0C0'),
  WARM_WHITE: new Color('#FFFDD0'),
  PAPER_WHITE: new Color('#F5F5F0'), // For Polaroids
  FILM_BLACK: new Color('#1a1a1a'), // For Polaroid center
};

export const CONFIG = {
  FOLIAGE_COUNT: 12000,
  ORNAMENT_COUNT: 250,
  GIFT_COUNT: 80,
  POLAROID_COUNT: 60,
  TREE_HEIGHT: 12,
  TREE_RADIUS: 4.5,
  SCATTER_RADIUS: 25,
  ANIMATION_SPEED: 1.5, // Speed of interpolation
};

// Shader uniforms types
export type FoliageUniforms = {
  uTime: { value: number };
  uProgress: { value: number }; // 0 = scatter, 1 = tree
  uColorBase: { value: Color };
  uColorTip: { value: Color };
};