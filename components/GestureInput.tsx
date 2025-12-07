// @ts-nocheck
import React, { useEffect, useRef, useState } from 'react';
import { FilesetResolver, GestureRecognizer } from '@mediapipe/tasks-vision';

interface GestureInputProps {
  onGesture: (gesture: string) => void;
  onHandMove: (x: number, y: number) => void;
  onCursorUpdate: (cursor: { x: number, y: number, active: boolean }) => void;
}

const GestureInput: React.FC<GestureInputProps> = ({ onGesture, onHandMove, onCursorUpdate }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState("Initializing...");
  const [isModelReady, setIsModelReady] = useState(false);
  const gestureRecognizerRef = useRef<GestureRecognizer | null>(null);
  const lastVideoTimeRef = useRef(-1);
  const requestRef = useRef<number>();

  useEffect(() => {
    // Parallelize: Start camera AND Start Model Load simultaneously
    
    const loadModel = async () => {
      try {
        setStatus("Downloading AI Model...");
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.8/wasm"
        );
        
        setStatus("Compiling AI...");
        gestureRecognizerRef.current = await GestureRecognizer.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: "https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task",
            delegate: "GPU"
          },
          runningMode: "VIDEO",
          numHands: 1
        });
        
        setIsModelReady(true);
        setStatus("Active");
      } catch (err) {
        console.error("Failed to load gesture recognizer", err);
        setStatus("AI Load Failed");
      }
    };

    const startWebcam = async () => {
      if (!videoRef.current) return;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        videoRef.current.srcObject = stream;
        videoRef.current.addEventListener('loadeddata', predictWebcam);
      } catch (err) {
        console.error("Error accessing webcam", err);
        setStatus("Camera Denied");
      }
    };

    loadModel();
    startWebcam();
    
    return () => {
      if (videoRef.current && videoRef.current.srcObject) {
         const stream = videoRef.current.srcObject as MediaStream;
         stream.getTracks().forEach(track => track.stop());
      }
      if (requestRef.current) {
        cancelAnimationFrame(requestRef.current);
      }
    };
  }, []);

  const predictWebcam = () => {
    if (videoRef.current && !videoRef.current.paused && !videoRef.current.ended) {
       if (gestureRecognizerRef.current) {
          let nowInMs = Date.now();
          if (videoRef.current.currentTime !== lastVideoTimeRef.current) {
            lastVideoTimeRef.current = videoRef.current.currentTime;
            
            try {
              const results = gestureRecognizerRef.current.recognizeForVideo(videoRef.current, nowInMs);

              let currentGesture = "None";
              let cursorData = { x: 0, y: 0, active: false };

              if (results.gestures.length > 0) {
                const gesture = results.gestures[0][0];
                if (gesture.score > 0.4) {
                  currentGesture = gesture.categoryName;
                  onGesture(currentGesture);
                }
              } else {
                onGesture("None");
              }

              if (results.landmarks.length > 0) {
                const landmarks = results.landmarks[0];
                const wrist = landmarks[0];
                const indexTip = landmarks[8];

                // Coordinate Mapping (Normalized -1 to 1)
                // Mirror X: 0.5 - val (Assuming mirrored video display)
                // Invert Y: 0.5 - val (Top is +1 in 3D, 0 in video)
                
                // 1. General Hand Move (Parallax) - Use Wrist
                const moveX = (0.5 - wrist.x) * 2; 
                const moveY = (0.5 - wrist.y) * 2;
                onHandMove(moveX, moveY);

                // 2. Cursor (Pointing) - Use Index Tip
                if (currentGesture === "Pointing_Up") {
                  const cursorX = (0.5 - indexTip.x) * 2;
                  const cursorY = (0.5 - indexTip.y) * 2;
                  
                  cursorData = { x: cursorX, y: cursorY, active: true };
                }
              }
              
              onCursorUpdate(cursorData);

            } catch (e) {
              // Ignore transient errors
            }
          }
       }
    }
    requestRef.current = requestAnimationFrame(predictWebcam);
  };

  return (
    <div className="fixed bottom-4 right-4 w-40 h-32 overflow-hidden rounded-lg border-2 border-emerald-500/50 z-50 bg-black/80 backdrop-blur-md group shadow-[0_0_20px_rgba(16,185,129,0.3)]">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className={`w-full h-full object-cover transform scale-x-[-1] transition-opacity duration-500 ${isModelReady ? 'opacity-90' : 'opacity-40'}`} 
      />
      
      <div className="absolute top-1 left-2 text-[10px] text-emerald-400 font-mono tracking-wider z-10 pointer-events-none drop-shadow-md">
        SYS.VISUAL_INPUT
      </div>
      
      {!isModelReady && (
         <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 text-center">
           <div className="w-5 h-5 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin mb-2"></div>
           <span className="text-[9px] text-emerald-100/90 tracking-widest uppercase font-bold">{status}</span>
         </div>
      )}
    </div>
  );
};

export default GestureInput;