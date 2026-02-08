import React, { useRef, useEffect, useState } from 'react';

const CanvasEditor = ({ originalUrl, processedUrl, onSave, onCancel }) => {
  const canvasRef = useRef(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [mode, setMode] = useState('erase'); // 'erase', 'restore', 'magic-erase', 'magic-restore'
  const [brushSize, setBrushSize] = useState(20);
  const [tolerance, setTolerance] = useState(30);
  const [originalImage, setOriginalImage] = useState(null);
  const [processedImageObj, setProcessedImageObj] = useState(null);
  const lastPos = useRef({ x: 0, y: 0 });

  // Initialize Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');

    const img1 = new Image();
    img1.src = processedUrl;
    img1.crossOrigin = "anonymous";
    
    const img2 = new Image();
    img2.src = originalUrl;
    img2.crossOrigin = "anonymous";

    let loadedCount = 0;
    const handleLoad = () => {
      loadedCount++;
      if (loadedCount === 2) {
        // Both loaded
        canvas.width = img1.naturalWidth;
        canvas.height = img1.naturalHeight;
        
        // Draw initial state (processed image)
        ctx.drawImage(img1, 0, 0);
        
        setProcessedImageObj(img1);
        setOriginalImage(img2);
      }
    };

    img1.onload = handleLoad;
    img2.onload = handleLoad;
  }, [originalUrl, processedUrl]);

  const getMousePos = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  };

  const floodFill = (startX, startY, isErase) => {
    if (!originalImage) return;
    
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;
    
    // Get image data
    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;
    
    // Create temporary canvas to read original pixels easily
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = width;
    tempCanvas.height = height;
    const tempCtx = tempCanvas.getContext('2d');
    tempCtx.drawImage(originalImage, 0, 0);
    const originalData = tempCtx.getImageData(0, 0, width, height).data;
    
    const startPos = (Math.floor(startY) * width + Math.floor(startX)) * 4;
    const startR = originalData[startPos];
    const startG = originalData[startPos + 1];
    const startB = originalData[startPos + 2];
    const startA = originalData[startPos + 3];

    // If clicking on transparent area in original image, nothing to do usually
    if (startA === 0) return;

    const visited = new Uint8Array(width * height);
    const queue = [startPos];
    visited[startPos / 4] = 1;

    const tol = tolerance;

    while (queue.length > 0) {
      const pos = queue.shift();
      const x = (pos / 4) % width;
      const y = Math.floor((pos / 4) / width);

      // Check color similarity with START pixel of ORIGINAL image
      const r = originalData[pos];
      const g = originalData[pos + 1];
      const b = originalData[pos + 2];
      const a = originalData[pos + 3];

      const diff = Math.abs(r - startR) + Math.abs(g - startG) + Math.abs(b - startB);
      
      // Max diff is 255*3 = 765. Normalize tolerance? 
      // Let's treat tolerance as average diff per channel or total diff.
      // Common way: Euclidean distance or sum of absolute diffs.
      // Let's use sum < tolerance * 3
      if (diff <= tol * 3 && a > 0) {
        // Match! Apply operation
        if (isErase) {
          data[pos + 3] = 0; // Make transparent
        } else {
          // Restore: Copy from original
          data[pos] = originalData[pos];
          data[pos + 1] = originalData[pos + 1];
          data[pos + 2] = originalData[pos + 2];
          data[pos + 3] = originalData[pos + 3];
        }

        // Add neighbors
        const neighbors = [
          pos - 4,       // left
          pos + 4,       // right
          pos - width * 4, // top
          pos + width * 4  // bottom
        ];

        for (let i = 0; i < neighbors.length; i++) {
          const nPos = neighbors[i];
          const nIndex = nPos / 4;
          
          // Boundary checks
          if (nIndex >= 0 && nIndex < width * height && visited[nIndex] === 0) {
            // Check row wrap-around for left/right
            if (i === 0 && x === 0) continue;
            if (i === 1 && x === width - 1) continue;

            visited[nIndex] = 1;
            queue.push(nPos);
          }
        }
      }
    }
    
    ctx.putImageData(imageData, 0, 0);
  };

  const draw = (e) => {
    if (!isDrawing || !originalImage) return;
    if (mode.includes('magic')) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const { x, y } = getMousePos(e);

    ctx.lineWidth = brushSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.moveTo(lastPos.current.x, lastPos.current.y);
    ctx.lineTo(x, y);
    ctx.stroke();

    if (mode === 'erase') {
      ctx.globalCompositeOperation = 'destination-out';
    } else if (mode === 'restore') {
      ctx.globalCompositeOperation = 'source-over';
      
      // For smooth restore, we need to draw the original image along the path
      // Standard stroke() with a pattern or clipping is complex for continuous lines.
      // Alternative: Use 'destination-atop' or similar? No.
      // Best way for "Restore Brush": 
      // 1. Draw the stroke on a separate "mask" canvas.
      // 2. Composite original image onto main canvas using that mask.
      
      // However, to keep it simple and performant in this loop:
      // We can use the "clip" trick but applied to the line segment? 
      // No, clip applies to shapes.
      
      // Simpler approach for Restore Brush smoothness:
      // Calculate intermediate points between lastPos and currentPos
      // and draw circles (like before) but at higher density.
      
      const dist = Math.hypot(x - lastPos.current.x, y - lastPos.current.y);
      const angle = Math.atan2(y - lastPos.current.y, x - lastPos.current.x);
      const step = Math.max(1, brushSize / 4); // Overlap circles
      
      for (let i = 0; i < dist; i += step) {
        const px = lastPos.current.x + Math.cos(angle) * i;
        const py = lastPos.current.y + Math.sin(angle) * i;
        
        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py, brushSize / 2, 0, Math.PI * 2);
        ctx.clip();
        
        // Draw original snippet
        const r = brushSize / 2 + 1;
        const sx = px - r;
        const sy = py - r;
        const sw = r * 2;
        const sh = r * 2;
        
        ctx.drawImage(originalImage, sx, sy, sw, sh, sx, sy, sw, sh);
        ctx.restore();
      }
    } else {
        // Erase mode with standard stroke
        ctx.stroke();
    }
    
    lastPos.current = { x, y };
  };

  const startDrawing = (e) => {
    const { x, y } = getMousePos(e);
    lastPos.current = { x, y };

    if (mode.includes('magic')) {
      floodFill(x, y, mode === 'magic-erase');
    } else {
      setIsDrawing(true);
      // Draw a single dot for click
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = brushSize;
      
      if (mode === 'erase') {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y);
        ctx.stroke();
      } else {
         // Single dot restore
        ctx.globalCompositeOperation = 'source-over';
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, brushSize / 2, 0, Math.PI * 2);
        ctx.clip();
        const r = brushSize / 2 + 1;
        ctx.drawImage(originalImage, x-r, y-r, r*2, r*2, x-r, y-r, r*2, r*2);
        ctx.restore();
      }
    }
  };

  const stopDrawing = () => {
    setIsDrawing(false);
  };

  const handleSave = () => {
    const canvas = canvasRef.current;
    const dataUrl = canvas.toDataURL('image/png');
    onSave(dataUrl);
  };

  return (
    <div className="flex flex-col items-center w-full">
      <div className="mb-4 flex flex-wrap gap-4 items-center justify-center bg-white p-4 rounded-lg shadow-sm border">
        <div className="flex space-x-2">
          <button
            onClick={() => setMode('erase')}
            className={`px-3 py-2 rounded-md font-medium text-sm transition-colors ${
              mode === 'erase' ? 'bg-red-100 text-red-700 border-red-300 border' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            Eraser
          </button>
          <button
            onClick={() => setMode('restore')}
            className={`px-3 py-2 rounded-md font-medium text-sm transition-colors ${
              mode === 'restore' ? 'bg-green-100 text-green-700 border-green-300 border' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            Restore
          </button>
          <button
            onClick={() => setMode('magic-erase')}
            className={`px-3 py-2 rounded-md font-medium text-sm transition-colors ${
              mode === 'magic-erase' ? 'bg-purple-100 text-purple-700 border-purple-300 border' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            Magic Erase
          </button>
          <button
            onClick={() => setMode('magic-restore')}
            className={`px-3 py-2 rounded-md font-medium text-sm transition-colors ${
              mode === 'magic-restore' ? 'bg-blue-100 text-blue-700 border-blue-300 border' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            Magic Restore
          </button>
        </div>

        {!mode.includes('magic') ? (
          <div className="flex items-center space-x-2">
            <span className="text-sm text-gray-600 font-medium">Brush:</span>
            <input
              type="range"
              min="5"
              max="100"
              value={brushSize}
              onChange={(e) => setBrushSize(parseInt(e.target.value))}
              className="w-24 h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
            />
            <span className="text-sm text-gray-500 w-8">{brushSize}px</span>
          </div>
        ) : (
          <div className="flex items-center space-x-2">
            <span className="text-sm text-gray-600 font-medium">Tolerance:</span>
            <input
              type="range"
              min="0"
              max="100"
              value={tolerance}
              onChange={(e) => setTolerance(parseInt(e.target.value))}
              className="w-24 h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
            />
            <span className="text-sm text-gray-500 w-8">{tolerance}</span>
          </div>
        )}
      </div>

      <div className="relative border rounded-lg overflow-hidden shadow-lg bg-[url('https://media.istockphoto.com/id/1226303273/vector/transparent-background-checkerboard-seamless-pattern.jpg?s=612x612&w=0&k=20&c=62XJ6pB1Qn0bM1o7jK8n3q4q5r6s7t8u9v0w1x2y3z')]">
        <canvas
          ref={canvasRef}
          onMouseDown={startDrawing}
          onMouseMove={draw}
          onMouseUp={stopDrawing}
          onMouseLeave={stopDrawing}
          className={`max-w-full max-h-[70vh] ${mode.includes('magic') ? 'cursor-alias' : 'cursor-crosshair'}`}
          style={{ touchAction: 'none' }}
        />
      </div>

      <div className="mt-6 flex space-x-4">
        <button
          onClick={onCancel}
          className="px-6 py-2 rounded-md bg-gray-200 text-gray-700 font-medium hover:bg-gray-300 transition-colors"
        >
          Cancel
        </button>
        <button
          onClick={handleSave}
          className="px-6 py-2 rounded-md bg-indigo-600 text-white font-medium hover:bg-indigo-700 transition-colors"
        >
          Save Changes
        </button>
      </div>
    </div>
  );
};

export default CanvasEditor;
