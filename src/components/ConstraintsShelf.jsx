import React from 'react';
import { useCAD } from '../context/CADContext';

export default function ConstraintsShelf() {
    const { 
        activeConstraintType, 
        triggerConstraintMode,
        appMode 
    } = useCAD();

    // Do not render shelf in Design Mode to keep UI clean and focused on colors/styling
    if (appMode === 'design') return null;

    const constraintButtons = [
        {
            type: 'horizontal-vertical',
            label: 'Horizontal / Vertical',
            icon: 'align_horizontal_center',
            tooltip: 'Constrain lines to be horizontal or vertical (H)'
        },
        {
            type: 'coincident',
            label: 'Coincident',
            icon: 'link',
            tooltip: 'Join two points, or lock a point onto a line/circle'
        },
        {
            type: 'concentric',
            label: 'Concentric',
            icon: 'filter_tilt_shift',
            tooltip: 'Make circles or arcs share the same center point'
        },
        {
            type: 'parallel',
            label: 'Parallel',
            icon: 'density_medium',
            tooltip: 'Force two lines to run in the same direction'
        },
        {
            type: 'perpendicular',
            label: 'Perpendicular',
            icon: 'straight',
            tooltip: 'Force two lines to cross at a 90° angle'
        },
        {
            type: 'equal',
            label: 'Equal Size',
            icon: 'drag_handle',
            tooltip: 'Force lines to be equal length, or circles to be equal diameter'
        },
        {
            type: 'fix',
            label: 'Fix / Lock',
            icon: 'lock',
            tooltip: 'Lock a point in place to anchor the design'
        }
    ];

    return (
        <div className="h-[52px] bg-bg-secondary border-b-2 border-border-color flex items-center justify-center px-5 shrink-0 z-40 select-none">
            <div className="flex items-center gap-3 bg-bg-primary border border-border-highlight py-1 px-4 rounded-full shadow-lg max-w-[95%]">
                <div className="flex items-center gap-2 text-[11px] font-bold uppercase text-cad-orange tracking-wider select-none shrink-0">
                    <span className="material-symbols-rounded text-[18px]">architecture</span>
                    <span>Constraints</span>
                </div>
                
                <div className="w-[1px] h-[20px] bg-border-highlight mx-1"></div>
                
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {constraintButtons.map(btn => {
                        const isActive = activeConstraintType === btn.type;
                        return (
                            <button
                                key={btn.type}
                                onClick={() => triggerConstraintMode(btn.type)}
                                className={`flex items-center gap-2 border py-1.5 px-3.5 rounded-full cursor-pointer text-[11px] font-medium transition-all whitespace-nowrap ${
                                    isActive
                                        ? 'bg-cad-orange text-white border-transparent shadow-md scale-102'
                                        : 'bg-transparent border-transparent text-text-primary hover:text-white hover:bg-white/5'
                                }`}
                                title={btn.tooltip}
                            >
                                <span className="material-symbols-rounded text-[16px]">{btn.icon}</span>
                                <span>{btn.label}</span>
                            </button>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
