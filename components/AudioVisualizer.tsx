import React from 'react';

interface AudioVisualizerProps {
  isActive: boolean;
  volume: number; // 0 to 1
}

export const AudioVisualizer: React.FC<AudioVisualizerProps> = ({ isActive, volume }) => {
  // Normalize volume for visual scaling
  const scale = isActive ? 1 + Math.min(volume * 5, 2) : 1;
  const bars = [1, 2, 3, 4, 5];

  return (
    <div className="flex items-center justify-center gap-1 h-12">
      {isActive ? (
        bars.map((i) => (
          <div
            key={i}
            className="w-2 bg-construction-orange rounded-full transition-all duration-75"
            style={{
              height: `${Math.max(15, Math.random() * 40 * scale)}%`,
              opacity: 0.8
            }}
          />
        ))
      ) : (
        <div className="text-gray-500 text-xs font-medium">המיקרופון כבוי</div>
      )}
    </div>
  );
};
