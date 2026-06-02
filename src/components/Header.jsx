import React from 'react';
import { useCAD } from '../context/CADContext';

export default function Header({ onOpenPresets, onOpenExport }) {
    const {
        projectName,
        setProjectName,
        undo,
        redo,
        undoEnabled,
        redoEnabled,
        appMode,
        setAppMode,
        clearSelection,
        solveConstraints
    } = useCAD();

    const handleModeToggle = () => {
        if (appMode === 'sketch') {
            setAppMode('design');
        } else {
            setAppMode('sketch');
            solveConstraints();
        }
        clearSelection();
    };

    return (
        <header className="h-[56px] bg-bg-secondary border-b border-border-color flex items-center justify-between px-5 shrink-0 z-50 shadow-md">
            {/* Left side brand details */}
            <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                    <span className="material-symbols-rounded text-2xl text-cad-orange select-none">category</span>
                    <h1 className="text-[16px] font-bold text-white tracking-tight select-none">
                        Logo<span className="text-cad-orange">Sketch</span>
                    </h1>
                </div>
                
                <span className="bg-cad-orange/10 text-cad-orange border border-cad-orange/20 text-[10px] font-bold uppercase py-1 px-2.5 rounded-full tracking-wider shadow-sm select-none">
                    {appMode === 'sketch' ? '2D Vector Design' : 'Logo Design Mode'}
                </span>
                
                <div className="flex items-center ml-2">
                    <input 
                        type="text" 
                        id="project-name" 
                        value={projectName} 
                        onChange={(e) => setProjectName(e.target.value)}
                        className="bg-transparent border border-transparent text-text-secondary text-[13px] font-medium py-1 px-2 rounded hover:border-border-highlight hover:bg-white/5 focus:border-cad-orange focus:bg-bg-primary focus:text-white outline-none w-[130px] transition-all"
                        title="Rename project"
                    />
                </div>
            </div>
            
            {/* Right side controls */}
            <div className="flex items-center gap-4">
                <div className="flex items-center gap-1.5">
                    <button 
                        id="btn-undo" 
                        onClick={undo}
                        disabled={!undoEnabled}
                        className="bg-transparent border-none text-text-secondary hover:text-white hover:bg-bg-tertiary disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-text-secondary p-1.5 rounded cursor-pointer transition-all flex items-center"
                        title="Undo (Ctrl+Z)"
                    >
                        <span className="material-symbols-rounded text-[20px]">undo</span>
                    </button>
                    
                    <button 
                        id="btn-redo" 
                        onClick={redo}
                        disabled={!redoEnabled}
                        className="bg-transparent border-none text-text-secondary hover:text-white hover:bg-bg-tertiary disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-text-secondary p-1.5 rounded cursor-pointer transition-all flex items-center"
                        title="Redo (Ctrl+Y)"
                    >
                        <span className="material-symbols-rounded text-[20px]">redo</span>
                    </button>
                </div>
                
                <div className="w-[1px] h-[18px] bg-border-highlight"></div>
                
                <div className="flex items-center gap-2">
                    <button 
                        id="btn-toggle-mode" 
                        onClick={handleModeToggle}
                        className={`btn btn-sm flex items-center gap-1.5 py-1.5 px-3.5 rounded font-medium text-[12px] cursor-pointer border transition-all shadow-sm ${
                            appMode === 'sketch' 
                                ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-transparent' 
                                : 'bg-bg-tertiary hover:bg-white/5 text-text-primary border-border-highlight'
                        }`}
                        title={appMode === 'sketch' ? "Finish Sketch & switch to Logo Design Mode" : "Return to Sketch Mode to edit constraints and coordinates"}
                    >
                        {appMode === 'sketch' ? (
                            <>
                                <span className="material-symbols-rounded text-[16px]">check_circle</span>
                                <span>Finish Sketch</span>
                            </>
                        ) : (
                            <>
                                <span className="material-symbols-rounded text-[16px]">edit</span>
                                <span>Edit Sketch</span>
                            </>
                        )}
                    </button>
                    
                    <button 
                        id="btn-templates" 
                        onClick={onOpenPresets}
                        className="btn btn-secondary btn-sm flex items-center gap-1.5 py-1.5 px-3.5 rounded font-medium text-[12px] cursor-pointer bg-bg-tertiary text-text-primary border border-border-highlight hover:bg-white/5 transition-all shadow-sm"
                        title="Load Demo Presets"
                    >
                        <span className="material-symbols-rounded text-[16px]">menu_book</span>
                        <span>Presets</span>
                    </button>
                    
                    <button 
                        id="btn-export-svg" 
                        onClick={onOpenExport}
                        className="btn btn-primary btn-sm flex items-center gap-1.5 py-1.5 px-3.5 rounded font-medium text-[12px] cursor-pointer bg-cad-orange hover:bg-cad-orange-dark text-white hover:shadow-lg hover:shadow-cad-orange/15 transition-all shadow-sm"
                        title="Export Logo SVG"
                    >
                        <span className="material-symbols-rounded text-[16px]">download</span>
                        <span>Export SVG</span>
                    </button>
                </div>
            </div>
        </header>
    );
}
