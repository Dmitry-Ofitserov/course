
import React from 'react';

interface MedalProps {
    level: number;  
    size?: number;  
    showNumber?: boolean;  
    className?: string;  
}

export default function Medal({ 
    level, 
    size = 40, 
    showNumber = true,
    className = '' 
}: MedalProps) {
    const getMedalType = (levelNum: number): string => {
        if (levelNum === 1) return 'bronze';
        if (levelNum === 2) return 'silver';
        return 'gold';
    };

    const medalType = getMedalType(level);

    return (
        <svg 
            width={size} 
            height={size} 
            viewBox="0 0 40 40"
            className={className}
        >
            <circle 
                cx="20" 
                cy="20" 
                r="18" 
                fill={`var(--${medalType})`}
                stroke={`var(--${medalType}-dark)`}
                strokeWidth="3"
            />
            {showNumber && (
                <text
                    x="20"
                    y="25"
                    textAnchor="middle"
                    fontSize={size * 0.35} 
                    fontWeight="bold"
                    fill={`var(--${medalType}-dark)`}
                >
                    {level}
                </text>
            )}
        </svg>
    );
}