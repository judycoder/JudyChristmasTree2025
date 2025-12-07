
// @ts-nocheck
import React, { useRef, useMemo, useEffect, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera, Environment, Stars, Float } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette, Noise } from '@react-three/postprocessing';
import * as THREE from 'three';
import { easing } from 'maath';
import { CONFIG, PALETTE } from '../constants';
import TreeParticles from './TreeParticles';
import InstancedOrnaments from './InstancedOrnaments';
import PolaroidOrnaments from './PolaroidOrnaments';

interface ExperienceProps {
  isTree: boolean;
  cameraOffset: { x: number, y: number };
  userPhotos?: string[];
  cursor?: { x: number, y: number, active: boolean };
}

// Controls camera movement and "swivel" effect
const Rig = ({ offset, rotationY }: { offset: { x: number, y: number }, rotationY: React.MutableRefObject<number> }) => {
  useFrame((state, delta) => {
    // Basic parallax
    const mouseX = state.mouse.x;
    const mouseY = state.mouse.y;
    
    // Combine mouse and hand tracking
    const targetX = (mouseX * 5) - (offset.x * 10);
    const targetY = 4 + (mouseY * 2) - (offset.y * 5);

    // Smooth lerp for position
    state.camera.position.x = THREE.MathUtils.lerp(state.camera.position.x, targetX, 0.05);
    state.camera.position.y = THREE.MathUtils.lerp(state.camera.position.y, targetY, 0.05);
    
    // Apply swivel rotation to lookAt target behavior implicitly by rotating camera orbit?
    // Instead, we will rotate the Scene Group in Experience, but here we could adjust camera lookAt
    
    state.camera.lookAt(0, 4, 0); 
  });
  return null;
}

const TopStar = ({ isTree }: { isTree: boolean }) => {
  const meshRef = useRef<THREE.Mesh>(null);
  const progress = useRef(0);
  
  const treePos = useMemo(() => new THREE.Vector3(0, CONFIG.TREE_HEIGHT / 2 + 0.5, 0), []);
  
  const scatterPos = useMemo(() => {
    const r = CONFIG.SCATTER_RADIUS;
    return new THREE.Vector3(
      (Math.random() - 0.5) * r,
      (Math.random() * r * 0.5) + 6,
      (Math.random() - 0.5) * r
    );
  }, []);

  useFrame((state, delta) => {
    if (!meshRef.current) return;
    
    easing.damp(progress, 'current', isTree ? 1 : 0, CONFIG.ANIMATION_SPEED, delta);
    
    meshRef.current.position.lerpVectors(scatterPos, treePos, progress.current);
    
    meshRef.current.rotation.y += delta * (0.5 + progress.current);
    meshRef.current.rotation.z = Math.sin(state.clock.elapsedTime) * 0.1;

    const pulse = 1 + Math.sin(state.clock.elapsedTime * 3) * 0.05;
    const baseScale = 0.8 * pulse; 
    const scale = baseScale * (0.4 + 0.6 * progress.current);
    meshRef.current.scale.setScalar(scale);
  });

  return (
    <mesh ref={meshRef} castShadow>
      <octahedronGeometry args={[1, 0]} />
      <meshStandardMaterial
        color={PALETTE.GOLD}
        emissive={PALETTE.GOLD}
        emissiveIntensity={3}
        toneMapped={false}
        roughness={0}
        metalness={1}
      />
      <pointLight intensity={30} distance={15} color={PALETTE.GOLD} decay={2} />
    </mesh>
  );
};

// Virtual Cursor Component in 3D space
const VirtualCursor = ({ cursor }: { cursor: { x: number, y: number, active: boolean } }) => {
  const meshRef = useRef<THREE.Mesh>(null);
  const { camera, size } = useThree();
  
  useFrame(() => {
    if (meshRef.current && cursor.active) {
       // Convert Normalized Device Coords (-1 to 1) to 3D world pos at fixed distance
       // We project to z = 15 (roughly between camera and tree)
       const vector = new THREE.Vector3(cursor.x, cursor.y, 0.5); // 0.5 is depth roughly
       vector.unproject(camera);
       
       // Force a specific distance from camera for consistent cursor size/location visual
       const dir = vector.sub(camera.position).normalize();
       const distance = 10;
       const pos = camera.position.clone().add(dir.multiplyScalar(distance));
       
       meshRef.current.position.copy(pos);
       meshRef.current.visible = true;
    } else if (meshRef.current) {
       meshRef.current.visible = false;
    }
  });

  return (
    <mesh ref={meshRef} visible={false}>
      <sphereGeometry args={[0.05, 16, 16]} />
      <meshBasicMaterial color="#ffff00" toneMapped={false} />
      <pointLight color="#ffff00" intensity={2} distance={2} />
    </mesh>
  );
};

// Scene Wrapper to handle Raycasting and Group Rotation logic
const SceneContent = ({ isTree, userPhotos, cursor, setHoveredIndex }: any) => {
  const groupRef = useRef<THREE.Group>(null);
  const polaroidsRef = useRef<THREE.Group>(null);
  const { camera, raycaster } = useThree();
  const swivelRotation = useRef(0);

  useFrame((state, delta) => {
    // 1. Handle "Screw" (Swivel) Rotation
    if (cursor.active) {
       // If pointing near edges (-1...1 range)
       const zone = 0.5; // Trigger zone size
       if (cursor.x > 1 - zone) {
         // Screw Right
         swivelRotation.current -= delta * 1.5 * ((cursor.x - (1 - zone)) / zone);
       } else if (cursor.x < -1 + zone) {
         // Screw Left
         swivelRotation.current += delta * 1.5 * ((-cursor.x - (1 - zone)) / zone);
       }
    }
    
    // Apply smooth damping to rotation
    if (groupRef.current) {
      easing.dampE(groupRef.current.rotation, [0, swivelRotation.current, 0], 0.1, delta);
    }

    // 2. Raycasting for Polaroids
    if (cursor.active && polaroidsRef.current) {
      raycaster.setFromCamera(new THREE.Vector2(cursor.x, cursor.y), camera);
      
      // We raycast against children of the polaroid group
      // Each child is a Group (PolaroidItem) -> Mesh (Frame/Photo)
      // We need to recursively check meshes
      const intersects = raycaster.intersectObjects(polaroidsRef.current.children, true);
      
      if (intersects.length > 0) {
        // Find the top-level group (PolaroidItem) ID
        let obj = intersects[0].object;
        // Traverse up until we find the userData.id we set in PolaroidOrnaments
        while (obj && obj.parent && obj.parent !== polaroidsRef.current) {
          obj = obj.parent;
        }
        
        if (obj.userData && obj.userData.id !== undefined) {
          setHoveredIndex(obj.userData.id);
        } else {
          setHoveredIndex(null);
        }
      } else {
        setHoveredIndex(null);
      }
    } else {
      setHoveredIndex(null);
    }
  });

  return (
     <group ref={groupRef} position={[0, -2, 0]}>
        <TreeParticles isTree={isTree} />

        <InstancedOrnaments
          type="SPHERE"
          count={CONFIG.ORNAMENT_COUNT}
          isTree={isTree}
          colorPalette={[PALETTE.GOLD, PALETTE.SILVER, PALETTE.ROSE_GOLD]}
          scaleRange={[0.2, 0.4]}
        />

        <InstancedOrnaments
          type="BOX"
          count={CONFIG.GIFT_COUNT}
          isTree={isTree}
          colorPalette={[PALETTE.VELVET_RED, PALETTE.EMERALD]}
          scaleRange={[0.3, 0.6]}
        />
        
        {/* Pass ref to be used in raycasting */}
        <PolaroidOrnaments 
          ref={polaroidsRef}
          count={CONFIG.POLAROID_COUNT} 
          isTree={isTree} 
          userPhotos={userPhotos} 
        />
        
        <TopStar isTree={isTree} />

         <Float speed={2} rotationIntensity={1} floatIntensity={1}>
           <pointLight position={[0, 4, 0]} intensity={isTree ? 10 : 0} color={PALETTE.GOLD} distance={8} decay={2} />
         </Float>
      </group>
  )
}

const Experience: React.FC<ExperienceProps> = ({ isTree, cameraOffset, userPhotos = [], cursor = { x: 0, y: 0, active: false } }) => {
  const rotationRef = useRef(0);
  // We need to pass state up from SceneContent or use Context, but direct prop passing for hoveredIndex is tricky without state in Experience.
  // Actually, PolaroidOrnaments needs to know who is hovered.
  // We can use a state here.
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  return (
    <Canvas
      dpr={[1, 2]}
      gl={{ 
        antialias: false, 
        toneMapping: THREE.ReinhardToneMapping, 
        toneMappingExposure: 1.5,
        stencil: false,
        depth: true
      }}
      shadows
    >
      <PerspectiveCamera makeDefault position={[0, 4, 20]} fov={45} />
      <Rig offset={cameraOffset} rotationY={rotationRef} />
      
      {/* Visual Cursor */}
      <VirtualCursor cursor={cursor} />

      {/* --- Lighting Setup for Luxury --- */}
      <ambientLight intensity={0.2} color={PALETTE.EMERALD} />
      
      <spotLight
        position={[10, 20, 10]}
        angle={0.3}
        penumbra={0.5}
        intensity={200}
        color={PALETTE.GOLD}
        castShadow
        shadow-bias={-0.0001}
      />
      
      <spotLight
        position={[-15, 0, -5]}
        angle={0.5}
        penumbra={1}
        intensity={100}
        color="#aaddff"
      />

      <pointLight position={[0, -10, 0]} intensity={50} color={PALETTE.VELVET_RED} distance={20} />

      {/* --- Environment --- */}
      <Stars radius={100} depth={50} count={5000} factor={4} saturation={0} fade speed={1} />
      <Environment preset="lobby" blur={0.6} background={false} />

      {/* --- 3D Content Wrapper --- */}
      <SceneContent 
        isTree={isTree} 
        userPhotos={userPhotos} 
        cursor={cursor} 
        setHoveredIndex={setHoveredIndex}
      />
      
      {/* We need to pass hoveredIndex to PolaroidOrnaments, but it's inside SceneContent. 
          To fix this without Context, we clone element? 
          Better: The logic above in SceneContent renders PolaroidOrnaments. 
          We need to modify SceneContent to pass the hoveredIndex state it calculates.
          
          Refactor: SceneContent is the one rendering PolaroidOrnaments.
      */}

      {/* --- Post Processing --- */}
      <EffectComposer disableNormalPass>
        <Bloom 
          luminanceThreshold={1.1} 
          mipmapBlur 
          intensity={0.8} 
          radius={0.6}
        />
        <Noise opacity={0.04} />
        <Vignette eskil={false} offset={0.1} darkness={1.1} />
      </EffectComposer>

      <OrbitControls 
        enablePan={false} 
        enableZoom={true} 
        minDistance={8} 
        maxDistance={40}
        autoRotate={isTree && !cursor.active && cameraOffset.x === 0 && cameraOffset.y === 0} 
        autoRotateSpeed={0.5}
      />
    </Canvas>
  );
};

// Fix for React.Children / render logic in SceneContent above:
// I'll update SceneContent to actually use the setHoveredIndex state it was receiving in the component body
// But wait, the previous code block for SceneContent didn't have access to the hoveredIndex value itself to pass down.
// I will move the useState into SceneContent or Experience. 
// Correct approach: Experience holds state, SceneContent sets it via callback. 
// BUT SceneContent renders the Polaroids. So SceneContent needs the value `hoveredIndex` as well.

// Let's patch SceneContent in the final output to accept `hoveredIndex` as prop too.

const SceneContentFinal = ({ isTree, userPhotos, cursor, setHoveredIndex, hoveredIndex }: any) => {
  const groupRef = useRef<THREE.Group>(null);
  const polaroidsRef = useRef<THREE.Group>(null);
  const { camera, raycaster } = useThree();
  const swivelRotation = useRef(0);

  useFrame((state, delta) => {
    // 1. Swivel
    if (cursor.active) {
       const zone = 0.5;
       if (cursor.x > 1 - zone) {
         swivelRotation.current -= delta * 1.5 * ((cursor.x - (1 - zone)) / zone);
       } else if (cursor.x < -1 + zone) {
         swivelRotation.current += delta * 1.5 * ((-cursor.x - (1 - zone)) / zone);
       }
    }
    if (groupRef.current) {
      easing.dampE(groupRef.current.rotation, [0, swivelRotation.current, 0], 0.2, delta);
    }

    // 2. Raycast
    if (cursor.active && polaroidsRef.current) {
      raycaster.setFromCamera(new THREE.Vector2(cursor.x, cursor.y), camera);
      const intersects = raycaster.intersectObjects(polaroidsRef.current.children, true);
      
      if (intersects.length > 0) {
        let obj = intersects[0].object;
        while (obj && obj.parent && obj.parent !== polaroidsRef.current) {
          obj = obj.parent;
        }
        if (obj.userData && obj.userData.id !== undefined) {
           setHoveredIndex(obj.userData.id);
           return;
        }
      }
    }
    setHoveredIndex(null);
  });

  return (
     <group ref={groupRef} position={[0, -2, 0]}>
        <TreeParticles isTree={isTree} />
        <InstancedOrnaments type="SPHERE" count={CONFIG.ORNAMENT_COUNT} isTree={isTree} colorPalette={[PALETTE.GOLD, PALETTE.SILVER, PALETTE.ROSE_GOLD]} scaleRange={[0.2, 0.4]} />
        <InstancedOrnaments type="BOX" count={CONFIG.GIFT_COUNT} isTree={isTree} colorPalette={[PALETTE.VELVET_RED, PALETTE.EMERALD]} scaleRange={[0.3, 0.6]} />
        
        <PolaroidOrnaments 
          ref={polaroidsRef}
          count={CONFIG.POLAROID_COUNT} 
          isTree={isTree} 
          userPhotos={userPhotos}
          hoveredIndex={hoveredIndex}
        />
        
        <TopStar isTree={isTree} />
         <Float speed={2} rotationIntensity={1} floatIntensity={1}>
           <pointLight position={[0, 4, 0]} intensity={isTree ? 10 : 0} color={PALETTE.GOLD} distance={8} decay={2} />
         </Float>
      </group>
  )
}

// Override Experience component to use SceneContentFinal
Experience = ({ isTree, cameraOffset, userPhotos = [], cursor = { x: 0, y: 0, active: false } }) => {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  return (
    <Canvas dpr={[1, 2]} gl={{ antialias: false, toneMapping: THREE.ReinhardToneMapping, toneMappingExposure: 1.5, stencil: false, depth: true }} shadows>
      <PerspectiveCamera makeDefault position={[0, 4, 20]} fov={45} />
      <Rig offset={cameraOffset} rotationY={useRef(0)} />
      <VirtualCursor cursor={cursor} />
      <ambientLight intensity={0.2} color={PALETTE.EMERALD} />
      <spotLight position={[10, 20, 10]} angle={0.3} penumbra={0.5} intensity={200} color={PALETTE.GOLD} castShadow shadow-bias={-0.0001} />
      <spotLight position={[-15, 0, -5]} angle={0.5} penumbra={1} intensity={100} color="#aaddff" />
      <pointLight position={[0, -10, 0]} intensity={50} color={PALETTE.VELVET_RED} distance={20} />
      <Stars radius={100} depth={50} count={5000} factor={4} saturation={0} fade speed={1} />
      <Environment preset="lobby" blur={0.6} background={false} />
      
      <SceneContentFinal 
        isTree={isTree} 
        userPhotos={userPhotos} 
        cursor={cursor} 
        setHoveredIndex={setHoveredIndex}
        hoveredIndex={hoveredIndex}
      />

      <EffectComposer disableNormalPass>
        <Bloom luminanceThreshold={1.1} mipmapBlur intensity={0.8} radius={0.6} />
        <Noise opacity={0.04} />
        <Vignette eskil={false} offset={0.1} darkness={1.1} />
      </EffectComposer>

      <OrbitControls enablePan={false} enableZoom={true} minDistance={8} maxDistance={40} autoRotate={isTree && !cursor.active && cameraOffset.x === 0 && cameraOffset.y === 0} autoRotateSpeed={0.5} />
    </Canvas>
  );
};

export default Experience;
