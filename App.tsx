
import React, { useState, useCallback, useRef } from 'react';
import Experience from './components/Experience';
import GestureInput from './components/GestureInput';
import { Upload, Camera } from 'lucide-react';

const App: React.FC = () => {
  const [isTree, setIsTree] = useState(false);
  const [gestureStatus, setGestureStatus] = useState<string>("Waiting for Input...");
  const [cameraOffset, setCameraOffset] = useState({ x: 0, y: 0 });
  const [cursor, setCursor] = useState({ x: 0, y: 0, active: false });
  const [userPhotos, setUserPhotos] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleGesture = useCallback((gesture: string) => {
    // Open_Palm -> Unleash (Scatter)
    // Closed_Fist -> Tree
    if (gesture === "Open_Palm") {
      setIsTree(false);
      setGestureStatus("Gesture: Unleash");
    } else if (gesture === "Closed_Fist") {
      setIsTree(true);
      setGestureStatus("Gesture: Assemble");
    } else if (gesture === "Pointing_Up") {
       setGestureStatus("Mode: Select & Swivel");
    } else if (gesture !== "None") {
      setGestureStatus(`Gesture: ${gesture.replace('_', ' ')}`);
    }
  }, []);

  const handleHandMove = useCallback((x: number, y: number) => {
    setCameraOffset({ x, y });
  }, []);

  const handleCursorUpdate = useCallback((newCursor: { x: number, y: number, active: boolean }) => {
    setCursor(newCursor);
  }, []);

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files.length > 0) {
      const newPhotos: string[] = [];
      Array.from(event.target.files).forEach(file => {
        newPhotos.push(URL.createObjectURL(file));
      });
      setUserPhotos(prev => [...prev, ...newPhotos]);
    }
  };

  return (
    <div className="w-full h-screen relative bg-black text-white font-serif">
      {/* 3D Canvas Layer */}
      <div className="absolute inset-0 z-0">
        <Experience 
          isTree={isTree} 
          cameraOffset={cameraOffset} 
          userPhotos={userPhotos}
          cursor={cursor}
        />
      </div>

      {/* UI Overlay Layer */}
      <main className="absolute inset-0 z-10 pointer-events-none flex flex-col justify-between p-8 md:p-12">
        
        {/* Header */}
        <header className="flex justify-between items-start animate-fade-in-down">
          <div>
            <h1 className="text-4xl md:text-6xl font-bold tracking-tighter text-transparent bg-clip-text bg-gradient-to-r from-yellow-200 via-yellow-400 to-yellow-600 drop-shadow-lg" style={{ fontFamily: "'Cinzel', serif" }}>
              ARIX
            </h1>
            <p className="text-yellow-100/60 tracking-[0.3em] text-xs md:text-sm uppercase mt-2">
              Signature Holiday Collection
            </p>
          </div>
          <div className="hidden md:block text-right">
             <p className="text-xs text-emerald-500/80 font-mono">EST. 2024</p>
             <p className="text-xs text-emerald-500/80 font-mono">INTERACTIVE_MODE: GESTURE</p>
          </div>
        </header>

        {/* Center / Interaction Area */}
        <div className="flex flex-col items-center justify-center pointer-events-auto">
          {/* Status Text for Gestures */}
          <div className="bg-black/20 backdrop-blur-md px-6 py-2 rounded-full border border-white/10 text-xs tracking-widest uppercase text-yellow-100/80 mb-4 transition-all duration-300">
            {gestureStatus}
          </div>
        </div>

        {/* Footer / Controls */}
        <footer className="w-full flex flex-col md:flex-row justify-between items-end md:items-center gap-6">
          
          <div className="max-w-md pointer-events-auto">
            <h2 className="text-2xl font-light italic text-white/90 mb-2" style={{ fontFamily: "'Playfair Display', serif" }}>
              {isTree ? "The Grand Reveal" : "A Scattering of Joy"}
            </h2>
            <div className="flex gap-4 mt-4">
              <button 
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-2 text-xs uppercase tracking-widest text-emerald-400 hover:text-yellow-300 transition-colors"
              >
                <Upload size={14} />
                Upload Memories
              </button>
              <input 
                type="file" 
                ref={fileInputRef} 
                className="hidden" 
                multiple 
                accept="image/*" 
                onChange={handleFileUpload} 
              />
            </div>
            <p className="text-[10px] text-white/30 mt-2 uppercase tracking-widest">
              Tip: Point finger to select photos • Point to edges to rotate
            </p>
          </div>

          {/* Fallback Control Button */}
          <button
            onClick={() => setIsTree(!isTree)}
            className="pointer-events-auto group relative flex items-center gap-4 px-8 py-4 bg-emerald-950/80 backdrop-blur-md border border-emerald-500/30 hover:border-yellow-400/50 transition-all duration-500 rounded-full overflow-hidden"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-yellow-400/10 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700 ease-in-out" />
            
            <span className="relative z-10 text-yellow-100/90 font-medium tracking-widest uppercase text-sm">
              {isTree ? "Scatter Elements" : "Assemble Tree"}
            </span>
            <div className={`relative z-10 w-2 h-2 rounded-full ${isTree ? 'bg-yellow-400 shadow-[0_0_10px_#facc15]' : 'bg-emerald-500'}`} />
          </button>
        </footer>
      </main>

      {/* Gesture Input System */}
      <div className="pointer-events-auto">
        <GestureInput 
          onGesture={handleGesture} 
          onHandMove={handleHandMove} 
          onCursorUpdate={handleCursorUpdate}
        />
      </div>

      {/* Decorative corners */}
      <div className="absolute top-8 right-8 w-32 h-32 border-t border-r border-yellow-500/20 rounded-tr-3xl pointer-events-none" />
      <div className="absolute bottom-8 left-8 w-32 h-32 border-b border-l border-yellow-500/20 rounded-bl-3xl pointer-events-none" />
    </div>
  );
};

export default App;
