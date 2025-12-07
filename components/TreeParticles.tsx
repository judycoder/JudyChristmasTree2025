// @ts-nocheck
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CONFIG, PALETTE } from '../constants';
import { shaderMaterial } from '@react-three/drei';
import { extend } from '@react-three/fiber';
import { easing } from 'maath';

// --- Custom Shader Material ---
const FoliageMaterial = shaderMaterial(
  {
    uTime: 0,
    uProgress: 0,
    uColorBase: PALETTE.EMERALD,
    uColorTip: PALETTE.GOLD,
    uPixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio : 2,
  },
  // Vertex Shader
  `
    uniform float uTime;
    uniform float uProgress;
    uniform float uPixelRatio;
    
    attribute vec3 aScatterPos;
    attribute vec3 aTreePos;
    attribute float aRandom;
    
    varying float vAlpha;
    varying vec3 vWorldPos;

    // Cubic Bezier Ease In Out approximation for shader
    float easeInOutCubic(float x) {
      return x < 0.5 ? 4.0 * x * x * x : 1.0 - pow(-2.0 * x + 2.0, 3.0) / 2.0;
    }

    void main() {
      // Smooth transition
      float t = easeInOutCubic(uProgress);
      
      // Interpolate position
      vec3 pos = mix(aScatterPos, aTreePos, t);
      
      // Add "breathing" / wind effect
      float wind = sin(uTime * 1.5 + pos.y * 0.5 + aRandom * 10.0) * 0.05;
      pos.x += wind * (1.0 - t * 0.5); // Less wind when compacted
      pos.z += wind * (1.0 - t * 0.5);

      vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
      
      // Size attenuation
      gl_PointSize = (40.0 * aRandom + 20.0) * (1.0 / -mvPosition.z) * uPixelRatio;
      
      // Hide particles that are too close (clipping)
      vAlpha = smoothstep(1.0, 3.0, -mvPosition.z);
      vWorldPos = pos;
      
      gl_Position = projectionMatrix * mvPosition;
    }
  `,
  // Fragment Shader
  `
    uniform vec3 uColorBase;
    uniform vec3 uColorTip;
    varying float vAlpha;
    varying vec3 vWorldPos;

    void main() {
      // Circular particle
      vec2 center = gl_PointCoord - 0.5;
      float dist = length(center);
      if (dist > 0.5) discard;

      // Radial gradient (soft particle)
      float strength = 1.0 - (dist * 2.0);
      strength = pow(strength, 2.0);

      // Mix colors based on height (y) for the tree
      // vWorldPos.y ranges roughly from -6 to 6
      float heightMix = smoothstep(-6.0, 6.0, vWorldPos.y);
      vec3 color = mix(uColorBase, uColorTip, heightMix * 0.3); // Hint of gold at top
      
      // Make center bright (glow)
      color += vec3(0.1, 0.1, 0.0) * strength;

      gl_FragColor = vec4(color, strength * vAlpha);
    }
  `
);

extend({ FoliageMaterial });

type Props = {
  isTree: boolean;
};

const TreeParticles: React.FC<Props> = ({ isTree }) => {
  const materialRef = useRef<any>(null);
  
  // Generate Geometry Data Once
  const { positions, scatterPositions, randoms } = useMemo(() => {
    const count = CONFIG.FOLIAGE_COUNT;
    const treePos = new Float32Array(count * 3);
    const scatterPos = new Float32Array(count * 3);
    const rands = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      // --- Tree Shape (Cone-ish) ---
      // We use a spiral distribution for better coverage
      const t = i / count;
      const angle = t * Math.PI * 200; // Many turns
      // Normalized height 0 to 1
      const yNorm = i / count; 
      const height = (yNorm - 0.5) * CONFIG.TREE_HEIGHT;
      
      // Cone radius at this height (wider at bottom, narrow at top)
      // Use power function to make it slightly curved (Christmas tree look)
      const radiusAtHeight = (1 - yNorm) * CONFIG.TREE_RADIUS;
      
      // Add randomness to radius for "fluffy" branches
      const r = radiusAtHeight * (0.8 + Math.random() * 0.4);
      
      treePos[i * 3] = Math.cos(angle) * r;
      treePos[i * 3 + 1] = height;
      treePos[i * 3 + 2] = Math.sin(angle) * r;

      // --- Scatter Shape (Sphere/Cloud) ---
      const phi = Math.acos(-1 + (2 * i) / count);
      const theta = Math.sqrt(count * Math.PI) * phi;
      const scatterR = CONFIG.SCATTER_RADIUS * Math.cbrt(Math.random()); // Uniform sphere dist

      scatterPos[i * 3] = scatterR * Math.cos(theta) * Math.sin(phi);
      scatterPos[i * 3 + 1] = scatterR * Math.sin(theta) * Math.sin(phi);
      scatterPos[i * 3 + 2] = scatterR * Math.cos(phi);

      // --- Randoms ---
      rands[i] = Math.random();
    }

    return {
      positions: treePos, // Attribute needs a name, but we feed it via 'aTreePos'
      scatterPositions: scatterPos,
      randoms: rands,
    };
  }, []);

  useFrame((state, delta) => {
    if (materialRef.current) {
      materialRef.current.uTime = state.clock.elapsedTime;
      // Smoothly damp the progress value
      easing.damp(
        materialRef.current,
        'uProgress',
        isTree ? 1 : 0,
        CONFIG.ANIMATION_SPEED, // smoothing time
        delta
      );
    }
  });

  return (
    <points>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position" // Threejs needs 'position' for bounding box calc, though we ignore it in shader
          count={positions.length / 3}
          array={positions}
          itemSize={3}
        />
        <bufferAttribute
          attach="attributes-aTreePos"
          count={positions.length / 3}
          array={positions}
          itemSize={3}
        />
        <bufferAttribute
          attach="attributes-aScatterPos"
          count={scatterPositions.length / 3}
          array={scatterPositions}
          itemSize={3}
        />
        <bufferAttribute
          attach="attributes-aRandom"
          count={randoms.length}
          array={randoms}
          itemSize={1}
        />
      </bufferGeometry>
      {/* @ts-ignore - shaderMaterial is extended */}
      <foliageMaterial
        ref={materialRef}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
};

export default TreeParticles;