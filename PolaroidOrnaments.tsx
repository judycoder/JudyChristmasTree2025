
// @ts-nocheck
import React, { useMemo, useRef, useState, useEffect, forwardRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CONFIG, PALETTE } from '../constants';
import { easing } from 'maath';

interface PolaroidOrnamentsProps {
  count: number;
  isTree: boolean;
  userPhotos?: string[];
  hoveredIndex?: number | null;
}

// Single Polaroid Component that handles its own animation and texture
const PolaroidItem = ({ 
  data, 
  isTree, 
  photoUrl, 
  defaultColor,
  id,
  isHovered
}: { 
  data: any, 
  isTree: boolean, 
  photoUrl?: string,
  defaultColor: THREE.Color,
  id: number,
  isHovered: boolean
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const progress = useRef(0);
  const hoverProgress = useRef(0);
  const [texture, setTexture] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    if (photoUrl) {
      new THREE.TextureLoader().load(photoUrl, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        setTexture(tex);
      });
    }
  }, [photoUrl]);

  const vec3 = new THREE.Vector3();

  useFrame((state, delta) => {
    if (!groupRef.current) return;
    
    easing.damp(progress, 'current', isTree ? 1 : 0, CONFIG.ANIMATION_SPEED, delta);
    easing.damp(hoverProgress, 'current', isHovered ? 1 : 0, 0.2, delta); // Fast hover transition

    const t = progress.current;
    const h = hoverProgress.current;

    // Interpolate Base Position
    vec3.set(
      THREE.MathUtils.lerp(data.scatterPos.x, data.treePos.x, t),
      THREE.MathUtils.lerp(data.scatterPos.y, data.treePos.y, t),
      THREE.MathUtils.lerp(data.scatterPos.z, data.treePos.z, t)
    );

    // Floating effect
    const time = state.clock.elapsedTime;
    vec3.y += Math.sin(time * 0.5 + data.random * 10) * 0.1;
    
    // Hover Logic: Move towards camera (scaled normal) or just outward from center
    // Simple approach: Scale up and move slightly towards camera or out from center
    // Let's move it out from center (0,0,0) radially
    if (h > 0.01) {
       const dir = vec3.clone().normalize().multiplyScalar(3 * h); // Push out by 3 units when hovered
       vec3.add(dir);
    }
    
    groupRef.current.position.copy(vec3);

    // Rotation Logic
    if (t < 0.2) {
      // Scatter tumble
      groupRef.current.rotation.set(
        data.rotation.x + time * 0.2,
        data.rotation.y + time * 0.1,
        data.rotation.z + time * 0.1
      );
    } else {
      // Tree orientation
      groupRef.current.lookAt(0, vec3.y, 0); 
      groupRef.current.rotateY(Math.PI); 
      
      // If hovered, look at camera!
      if (h > 0.1) {
         // Create a temporary rotation looking at camera
         // We do this by manual lookAt in world space.
         // Actually, simpler: if hovered, cancel the "lookAt(0,0,0)" and instead lookAt(camera)
         // But we are inside a group hierarchy, world lookAt is easier.
         // For now, let's just reduce the dangle effect so it's readable.
         groupRef.current.rotation.x = THREE.MathUtils.lerp(groupRef.current.rotation.x, 0, h);
         groupRef.current.rotation.z = THREE.MathUtils.lerp(groupRef.current.rotation.z, 0, h);
      } else {
         // Dangle
         groupRef.current.rotateX(Math.sin(time + data.random * 5) * 0.1);
         groupRef.current.rotateZ(Math.cos(time * 0.8 + data.random) * 0.05);
      }
    }

    // Scale Logic
    const baseScale = 1;
    const targetScale = 1 + (h * 1.5); // 2.5x size when hovered
    groupRef.current.scale.setScalar(baseScale * targetScale);
  });

  return (
    <group ref={groupRef} userData={{ id }}>
      {/* Frame */}
      <mesh castShadow receiveShadow>
        <boxGeometry args={[0.85, 1.05, 0.02]} />
        <meshStandardMaterial color={PALETTE.PAPER_WHITE} roughness={0.8} />
      </mesh>
      
      {/* Photo */}
      <mesh position={[0, 0.05, 0.011]}>
        <planeGeometry args={[0.75, 0.75]} />
        {texture ? (
          <meshBasicMaterial map={texture} toneMapped={false} />
        ) : (
          <meshStandardMaterial 
            color={defaultColor} 
            roughness={0.2} 
            metalness={0.5} 
          />
        )}
      </mesh>
    </group>
  );
};

const PolaroidOrnaments = forwardRef<THREE.Group, PolaroidOrnamentsProps>(({ count, isTree, userPhotos = [], hoveredIndex }, ref) => {
  
  const items = useMemo(() => {
    const photoPalette = [PALETTE.EMERALD, PALETTE.VELVET_RED, PALETTE.GOLD, PALETTE.SILVER];
    const generated = [];

    for (let i = 0; i < count; i++) {
      // --- Tree Position ---
      const yNorm = Math.random(); 
      const height = (yNorm - 0.5) * CONFIG.TREE_HEIGHT;
      const maxRadius = (1 - yNorm) * CONFIG.TREE_RADIUS * 1.1; 
      const radius = maxRadius * (0.95 + Math.random() * 0.1); 
      const angle = Math.random() * Math.PI * 2;
      const treePos = new THREE.Vector3(Math.cos(angle) * radius, height, Math.sin(angle) * radius);

      // --- Scatter Position ---
      const sr = (CONFIG.SCATTER_RADIUS + 2) * Math.cbrt(Math.random());
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const scatterPos = new THREE.Vector3(
         sr * Math.sin(phi) * Math.cos(theta),
         sr * Math.sin(phi) * Math.sin(theta),
         sr * Math.cos(phi)
      );

      // --- Rotation ---
      const rotation = new THREE.Euler(
        Math.random() * Math.PI * 2,
        Math.random() * Math.PI * 2,
        Math.random() * Math.PI * 2
      );

      // --- Default Color ---
      const c = photoPalette[Math.floor(Math.random() * photoPalette.length)];
      const defaultColor = new THREE.Color(c);
      defaultColor.offsetHSL(0, 0, (Math.random() - 0.5) * 0.1);

      generated.push({ treePos, scatterPos, rotation, defaultColor, random: Math.random() });
    }
    return generated;
  }, [count]);

  return (
    <group ref={ref}>
      {items.map((data, i) => {
        // Cycle through user photos if available
        const photoUrl = userPhotos.length > 0 ? userPhotos[i % userPhotos.length] : undefined;
        return (
          <PolaroidItem 
            key={i} 
            id={i}
            data={data} 
            isTree={isTree} 
            photoUrl={photoUrl}
            defaultColor={data.defaultColor}
            isHovered={hoveredIndex === i}
          />
        );
      })}
    </group>
  );
});

export default PolaroidOrnaments;
