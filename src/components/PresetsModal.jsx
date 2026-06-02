import React from 'react';
import { useCAD } from '../context/CADContext';
import { templates } from '../utils/cadUtils';

export default function PresetsModal({ isOpen, onClose }) {
    const { loadTemplate } = useCAD();

    if (!isOpen) return null;

    // Helper: generate template vector SVG preview
    const renderPreview = (t) => {
        let linePrevs = [];
        let circPrevs = [];
        let arcPrevs = [];

        t.lines.forEach((l, idx) => {
            const p1 = t.points.find(p => p.id === l.p1);
            const p2 = t.points.find(p => p.id === l.p2);
            if (p1 && p2) {
                linePrevs.push(
                    <line 
                        key={idx} 
                        x1={p1.x} 
                        y1={p1.y} 
                        x2={p2.x} 
                        y2={p2.y} 
                        stroke="#00b0ff" 
                        strokeWidth="3.5" 
                        strokeLinecap="round" 
                    />
                );
            }
        });

        t.circles.forEach((circ, idx) => {
            const pc = t.points.find(p => p.id === circ.pc);
            if (pc) {
                circPrevs.push(
                    <circle 
                        key={idx} 
                        cx={pc.x} 
                        cy={pc.y} 
                        r={circ.r} 
                        stroke="#00b0ff" 
                        strokeWidth="3.5" 
                        fill="none" 
                    />
                );
            }
        });

        if (t.arcs) {
            t.arcs.forEach((a, idx) => {
                const pS = t.points.find(p => p.id === a.pStart);
                const pE = t.points.find(p => p.id === a.pEnd);
                const pC = t.points.find(p => p.id === a.pCenter);
                if (pS && pE && pC) {
                    const r = Math.hypot(pS.x - pC.x, pS.y - pC.y);
                    arcPrevs.push(
                        <path 
                            key={idx}
                            d={`M ${pS.x} ${pS.y} A ${r} ${r} 0 ${a.largeArcFlag} ${a.sweepFlag} ${pE.x} ${pE.y}`} 
                            stroke="#00b0ff" 
                            strokeWidth="3.5" 
                            fill="none" 
                            strokeLinecap="round"
                        />
                    );
                }
            });
        }

        return (
            <svg viewBox="0 0 800 600" className="w-full h-full">
                <rect width="100%" height="100%" fill="#1e2227" />
                <g>{linePrevs}</g>
                <g>{circPrevs}</g>
                <g>{arcPrevs}</g>
            </svg>
        );
    };

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[999] flex items-center justify-center p-4">
            <div className="bg-bg-secondary border border-border-highlight rounded-xl w-full max-w-[700px] max-h-[85vh] overflow-hidden flex flex-col shadow-2xl animate-fade-in animate-duration-150">
                
                {/* Header */}
                <div className="p-4 border-b border-border-color flex justify-between items-center bg-bg-primary/20">
                    <h3 className="text-[14px] font-bold text-white flex items-center gap-2">
                        <span className="material-symbols-rounded text-cad-orange">menu_book</span>
                        <span>Load CAD Demo Presets</span>
                    </h3>
                    <button 
                        onClick={onClose}
                        className="material-symbols-rounded text-[20px] text-text-muted hover:text-white cursor-pointer transition-colors p-1 hover:bg-white/5 rounded-full"
                    >
                        close
                    </button>
                </div>
                
                {/* Content */}
                <div className="p-5 flex-1 overflow-y-auto pr-3">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4" id="templates-grid">
                        {templates.map(t => (
                            <div 
                                key={t.id}
                                onClick={() => {
                                    loadTemplate(t.id);
                                    onClose();
                                }}
                                className="bg-bg-primary/50 border border-border-highlight/30 hover:border-cad-orange rounded-lg overflow-hidden flex flex-col cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-lg duration-150 group"
                            >
                                <div className="h-[135px] border-b border-border-highlight/25 overflow-hidden">
                                    {renderPreview(t)}
                                </div>
                                <div className="p-3 flex-1 flex flex-col">
                                    <h4 className="text-[12px] font-bold text-white group-hover:text-cad-orange transition-colors mb-1.5 leading-snug">
                                        {t.name}
                                    </h4>
                                    <p className="text-[10px] text-text-secondary leading-relaxed flex-1">
                                        {t.description}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Footer */}
                <div className="p-3 border-t border-border-color bg-bg-primary/20 text-center text-[10px] text-text-muted select-none">
                    Select a preset layout to load it into the CadSketcher engine. Current work will be replaced.
                </div>
            </div>
        </div>
    );
}
