import React, { useState, useEffect } from 'react';
import { useCAD } from '../context/CADContext';
import { generateCAD_SVG, formatXML } from '../utils/cadUtils';

export default function ExportModal({ isOpen, onClose }) {
    const { projectName, points, lines, circles, arcs } = useCAD();
    const [svgCode, setSvgCode] = useState("");
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        if (isOpen) {
            const rawSvg = generateCAD_SVG(projectName, points, lines, circles, arcs);
            const formatted = formatXML(rawSvg);
            setSvgCode(formatted);
            setCopied(false);
        }
    }, [isOpen, projectName, points, lines, circles, arcs]);

    if (!isOpen) return null;

    const handleCopy = () => {
        navigator.clipboard.writeText(svgCode).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        });
    };

    const handleDownload = () => {
        const blob = new Blob([svgCode], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${projectName || 'logo'}.svg`;
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[999] flex items-center justify-center p-4">
            <div className="bg-bg-secondary border border-border-highlight rounded-xl w-full max-w-[650px] max-h-[85vh] overflow-hidden flex flex-col shadow-2xl animate-fade-in animate-duration-150">
                
                {/* Header */}
                <div className="p-4 border-b border-border-color flex justify-between items-center bg-bg-primary/20">
                    <h3 className="text-[14px] font-bold text-white flex items-center gap-2">
                        <span className="material-symbols-rounded text-cad-orange">code</span>
                        <span>Exported Clean SVG Source Code</span>
                    </h3>
                    <button 
                        onClick={onClose}
                        className="material-symbols-rounded text-[20px] text-text-muted hover:text-white cursor-pointer transition-colors p-1 hover:bg-white/5 rounded-full"
                    >
                        close
                    </button>
                </div>
                
                {/* Content */}
                <div className="p-5 flex-1 overflow-hidden flex flex-col gap-4">
                    <p className="text-[11px] text-text-secondary leading-relaxed select-none">
                        Here is your final clean vector logo. All constraints, guide points, grid lines, and indicators are removed. Only solid shapes and strokes are compiled.
                    </p>
                    
                    {/* Code Container */}
                    <div className="flex-1 bg-bg-primary border border-border-highlight/60 rounded-lg p-4 font-mono text-[11px] text-emerald-400 overflow-y-auto leading-relaxed select-text whitespace-pre-wrap max-h-[300px]">
                        {svgCode}
                    </div>
                </div>

                {/* Footer Controls */}
                <div className="p-4 border-t border-border-color bg-bg-primary/20 flex items-center justify-end gap-3.5">
                    <button 
                        onClick={handleCopy}
                        className="flex items-center gap-1.5 py-2 px-4 rounded border border-border-highlight bg-bg-tertiary text-text-primary text-[11px] font-semibold cursor-pointer hover:bg-white/5 transition-all shadow-sm shrink-0"
                    >
                        <span className="material-symbols-rounded text-[16px]">{copied ? 'check' : 'content_copy'}</span>
                        <span>{copied ? 'Copied!' : 'Copy Code'}</span>
                    </button>
                    
                    <button 
                        onClick={handleDownload}
                        className="flex items-center gap-1.5 py-2 px-4 rounded bg-cad-orange hover:bg-cad-orange-dark text-white text-[11px] font-semibold cursor-pointer hover:shadow-lg hover:shadow-cad-orange/15 transition-all shadow-sm shrink-0"
                    >
                        <span className="material-symbols-rounded text-[16px]">download</span>
                        <span>Download SVG File</span>
                    </button>
                </div>
            </div>
        </div>
    );
}
