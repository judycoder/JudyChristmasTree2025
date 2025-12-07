// @ts-nocheck
import React, { useMemo, useRef, useLayoutEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CONFIG, PALETTE } from '../constants';
import { easing } from 'maath';

type OrnamentType = 'SPHERE' | 'BOX';

interface InstancedOrnamentsProps {
  type: OrnamentType;
  count: number;
  isTree: boolean;
  colorPalette: THREE.Color[];
  scaleRange: [number, number];
}

const InstancedOrnaments: React.FC<InstancedOrnamentsProps> = ({
  type,
  count,
  isTree,
  colorPalette,
  scaleRange,
}) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  
  // Data generation
  const data = useMemo(() => {
    const treeData = new Float32Array(count * 3);
    const scatterData = new Float32Array(count * 3);
    const rotations = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const colors = new Float32Array(count * 3);
    
    const tempColor = new THREE.Color();

    for (let i = 0; i < count; i++) {
      // --- Tree Position ---
      // Distribute randomly on the surface of the cone
      const yNorm = Math.random(); // 0 to 1
      const height = (yNorm - 0.5) * CONFIG.TREE_HEIGHT;
      // Linear radius for perfect cone, but let's inset them slightly into foliage
      const maxRadius = (1 - yNorm) * CONFIG.TREE_RADIUS * 0.9; 
      const radius = maxRadius * (0.8 + Math.random() * 0.2); // Random depth
      const angle = Math.random() * Math.PI * 2;

      treeData[i * 3] = Math.cos(angle) * radius;
      treeData[i * 3 + 1] = height;
      treeData[i * 3 + 2] = Math.sin(angle) * radius;

      // --- Scatter Position ---
      const sr = (CONFIG.SCATTER_RADIUS + 5) * Math.cbrt(Math.random());
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      
      scatterData[i * 3] = sr * Math.sin(phi) * Math.cos(theta);
      scatterData[i * 3 + 1] = sr * Math.sin(phi) * Math.sin(theta);
      scatterData[i * 3 + 2] = sr * Math.cos(phi);

      // --- Rotation & Scale ---
      rotations[i * 3] = Math.random() * Math.PI;
      rotations[i * 3 + 1] = Math.random() * Math.PI;
      rotations[i * 3 + 2] = Math.random() * Math.PI;

      scales[i] = scaleRange[0] + Math.random() * (scaleRange[1] - scaleRange[0]);

      // --- Color ---
      const paletteCol = colorPalette[Math.floor(Math.random() * colorPalette.length)];
      tempColor.set(paletteCol);
      colors[i * 3] = tempColor.r;
      colors[i * 3 + 1] = tempColor.g;
      colors[i * 3 + 2] = tempColor.b;
    }

    return { treeData, scatterData, rotations, scales, colors };
  }, [count, scaleRange, colorPalette]);

  // Set colors once
  useLayoutEffect(() => {
    if (meshRef.current) {
      const tempColor = new THREE.Color();
      for (let i = 0; i < count; i++) {
        tempColor.setRGB(
          data.colors[i * 3],
          data.colors[i * 3 + 1],
          data.colors[i * 3 + 2]
        );
        meshRef.current.setColorAt(i, tempColor);
      }
      meshRef.current.instanceColor!.needsUpdate = true;
    }
  }, [data, count]);

  // Animation Loop
  const tempObj = new THREE.Object3D();
  const currentPos = new THREE.Vector3();
  const targetPos = new THREE.Vector3();
  
  // We need to store current animated state to prevent jumping if toggled mid-animation
  // However, for pure performance in this demo, we'll calculate mix in real-time derived from a progress ref
  const progress = useRef(0);

  useFrame((state, delta) => {
    if (!meshRef.current) return;

    // Smoothly interpolate the global progress for this mesh
    easing.damp(progress, 'current', isTree ? 1 : 0, CONFIG.ANIMATION_SPEED, delta);

    const t = progress.current;
    // Optimization: if t is 0 or 1 stable, we could skip updates, but we want rotation
    
    for (let i = 0; i < count; i++) {
      // Get positions
      const tx = data.treeData[i * 3];
      const ty = data.treeData[i * 3 + 1];
      const tz = data.treeData[i * 3 + 2];

      const sx = data.scatterData[i * 3];
      const sy = data.scatterData[i * 3 + 1];
      const sz = data.scatterData[i * 3 + 2];

      // Interpolate
      // Using a cubic ease for the movement itself to feel "weighty"
      // Note: `t` is already smoothed by damp, so linear mix is fine, 
      // but mixing math curves can look better.
      currentPos.set(
        THREE.MathUtils.lerp(sx, tx, t),
        THREE.MathUtils.lerp(sy, ty, t),
        THREE.MathUtils.lerp(sz, tz, t)
      );

      // Add a slow rotation spin that is faster when scattered
      const spinSpeed = 0.5 * (1 - t) + 0.1;
      const time = state.clock.elapsedTime;
      
      tempObj.position.copy(currentPos);
      tempObj.rotation.set(
        data.rotations[i * 3] + time * spinSpeed * 0.5,
        data.rotations[i * 3 + 1] + time * spinSpeed,
        data.rotations[i * 3 + 2]
      );
      tempObj.scale.setScalar(data.scales[i]);
      
      tempObj.updateMatrix();
      meshRef.current.setMatrixAt(i, tempObj.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, count]}
      castShadow
      receiveShadow
    >
      {type === 'SPHERE' ? (
        <sphereGeometry args={[1, 32, 32]} />
      ) : (
        <boxGeometry args={[1, 1, 1]} />
      )}
      <meshStandardMaterial
        roughness={0.15}
        metalness={0.9}
        envMapIntensity={1.5}
      />
    </instancedMesh>
  );
};

export default InstancedOrnaments;