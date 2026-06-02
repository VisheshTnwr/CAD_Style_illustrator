import React, { useState, useEffect } from 'react';
import { useCAD } from '../context/CADContext';

export default function Sidebar() {
    const {
        currentTool,
        changeTool,
        points,
        lines,
        circles,
        arcs,
        constraints,
        appMode,
        selectedEntities,
        selectElement,
        deleteEntity,
        clearAll,
        customColors,
        saveCustomColor,
        currentFillColor,
        setCurrentFillColor,
        currentFillOpacity,
        setCurrentFillOpacity
    } = useCAD();

    const [showColorPicker, setShowColorPicker] = useState(false);

    // Synchronize color picker visibility with tool changes
    useEffect(() => {
        if (currentTool === 'fill') {
            setShowColorPicker(true);
        } else {
            setShowColorPicker(false);
        }
    }, [currentTool]);

    // Handle fill tool picker closure
    const handleCloseColorPicker = (e) => {
        e.stopPropagation();
        changeTool('select');
    };

    // Browser tree items listing
    const entitiesCount = lines.length + circles.length + arcs.length;
    const constraintsCount = constraints.length;

    // Entity selector classes
    const getEntityIcon = (type) => {
        if (type === 'line') return 'timeline';
        if (type === 'circle') return 'radio_button_unchecked';
        return 'architecture';
    };

    return (
        <aside className="w-[260px] bg-bg-secondary border-r border-border-color flex flex-col h-full shrink-0 z-30 select-none overflow-y-auto">
            {/* Tools Section */}
            <div className="p-4 border-b border-border-color shrink-0">
                <h3 className="text-[11px] font-bold text-text-secondary uppercase tracking-wider mb-2.5 select-none">
                    Tools
                </h3>
                <div className="grid grid-cols-2 gap-1.5">
                    <button
                        onClick={() => changeTool('select')}
                        className={`flex flex-col items-center justify-center py-2.5 rounded border text-center transition-all cursor-pointer ${
                            currentTool === 'select'
                                ? 'bg-cad-orange text-white border-transparent shadow-md'
                                : 'bg-bg-tertiary border-border-highlight/40 text-text-primary hover:text-white hover:bg-white/5'
                        }`}
                        title="Select Pointer (V)"
                    >
                        <span className="material-symbols-rounded text-[20px] mb-1">near_me</span>
                        <span className="text-[10px] font-medium leading-none">Select</span>
                    </button>

                    <button
                        onClick={() => changeTool('line')}
                        className={`flex flex-col items-center justify-center py-2.5 rounded border text-center transition-all cursor-pointer ${
                            currentTool === 'line'
                                ? 'bg-cad-orange text-white border-transparent shadow-md'
                                : 'bg-bg-tertiary border-border-highlight/40 text-text-primary hover:text-white hover:bg-white/5'
                        }`}
                        title="Line (L)"
                    >
                        <span className="material-symbols-rounded text-[20px] mb-1">timeline</span>
                        <span className="text-[10px] font-medium leading-none">Line</span>
                    </button>

                    <button
                        onClick={() => changeTool('rect')}
                        className={`flex flex-col items-center justify-center py-2.5 rounded border text-center transition-all cursor-pointer ${
                            currentTool === 'rect'
                                ? 'bg-cad-orange text-white border-transparent shadow-md'
                                : 'bg-bg-tertiary border-border-highlight/40 text-text-primary hover:text-white hover:bg-white/5'
                        }`}
                        title="2-Point Rectangle (R)"
                    >
                        <span className="material-symbols-rounded text-[20px] mb-1">crop_square</span>
                        <span className="text-[10px] font-medium leading-none">Rectangle</span>
                    </button>

                    <button
                        onClick={() => changeTool('circle')}
                        className={`flex flex-col items-center justify-center py-2.5 rounded border text-center transition-all cursor-pointer ${
                            currentTool === 'circle'
                                ? 'bg-cad-orange text-white border-transparent shadow-md'
                                : 'bg-bg-tertiary border-border-highlight/40 text-text-primary hover:text-white hover:bg-white/5'
                        }`}
                        title="Center Diameter Circle (C)"
                    >
                        <span className="material-symbols-rounded text-[20px] mb-1">radio_button_unchecked</span>
                        <span className="text-[10px] font-medium leading-none">Circle</span>
                    </button>

                    <button
                        onClick={() => changeTool('arc')}
                        className={`flex flex-col items-center justify-center py-2.5 rounded border text-center transition-all cursor-pointer ${
                            currentTool === 'arc'
                                ? 'bg-cad-orange text-white border-transparent shadow-md'
                                : 'bg-bg-tertiary border-border-highlight/40 text-text-primary hover:text-white hover:bg-white/5'
                        }`}
                        title="3-Point Arc (A)"
                    >
                        <span className="material-symbols-rounded text-[20px] mb-1">architecture</span>
                        <span className="text-[10px] font-medium leading-none">Arc</span>
                    </button>

                    <button
                        onClick={() => changeTool('point')}
                        className={`flex flex-col items-center justify-center py-2.5 rounded border text-center transition-all cursor-pointer ${
                            currentTool === 'point'
                                ? 'bg-cad-orange text-white border-transparent shadow-md'
                                : 'bg-bg-tertiary border-border-highlight/40 text-text-primary hover:text-white hover:bg-white/5'
                        }`}
                        title="Point"
                    >
                        <span className="material-symbols-rounded text-[20px] mb-1">adjust</span>
                        <span className="text-[10px] font-medium leading-none">Point</span>
                    </button>

                    <button
                        onClick={() => changeTool('dimension')}
                        className={`flex flex-col items-center justify-center py-2.5 rounded border text-center transition-all cursor-pointer ${
                            currentTool === 'dimension'
                                ? 'bg-cad-orange text-white border-transparent shadow-md'
                                : 'bg-bg-tertiary border-border-highlight/40 text-text-primary hover:text-white hover:bg-white/5'
                        }`}
                        title="Sketch Dimension (D)"
                    >
                        <span className="material-symbols-rounded text-[20px] mb-1">straighten</span>
                        <span className="text-[10px] font-medium leading-none">Dimension</span>
                    </button>

                    <button
                        onClick={() => changeTool('fill')}
                        className={`flex flex-col items-center justify-center py-2.5 rounded border text-center transition-all cursor-pointer ${
                            currentTool === 'fill'
                                ? 'bg-cad-orange text-white border-transparent shadow-md'
                                : 'bg-bg-tertiary border-border-highlight/40 text-text-primary hover:text-white hover:bg-white/5'
                        }`}
                        title="Fill Color (F)"
                    >
                        <span className="material-symbols-rounded text-[20px] mb-1">format_color_fill</span>
                        <span className="text-[10px] font-medium leading-none">Fill Shape</span>
                    </button>
                </div>

                {/* Inline Color Picker Box */}
                {showColorPicker && (
                    <div className="bg-bg-tertiary border border-border-highlight rounded-lg p-3 mt-3 flex flex-col gap-3">
                        <div className="text-[11px] font-bold text-white flex justify-between items-center border-b border-border-color pb-1.5">
                            <span>Fill Tool Color</span>
                            <span 
                                onClick={handleCloseColorPicker}
                                className="material-symbols-rounded text-[16px] text-text-muted hover:text-white cursor-pointer transition-colors"
                            >
                                close
                            </span>
                        </div>
                        
                        <div className="flex flex-col gap-2.5">
                            <div className="flex flex-col gap-1.5">
                                <label className="text-[10px] text-text-secondary">Select Color</label>
                                <div className="flex gap-2 items-center">
                                    <input 
                                        type="color" 
                                        value={currentFillColor} 
                                        onChange={(e) => setCurrentFillColor(e.target.value)}
                                        className="w-[36px] h-[26px] bg-transparent border-none p-0 cursor-pointer rounded overflow-hidden"
                                    />
                                    <input 
                                        type="text" 
                                        value={currentFillColor} 
                                        onChange={(e) => setCurrentFillColor(e.target.value)}
                                        className="bg-bg-tertiary border border-border-highlight rounded text-white text-[11px] font-mono py-1 px-2 w-[110px] uppercase outline-none focus:border-cad-orange"
                                    />
                                </div>
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-[10px] text-text-secondary">Custom Palette</label>
                                <div className="flex flex-wrap gap-1.5 items-center">
                                    {customColors.map((color, idx) => (
                                        <div 
                                            key={idx} 
                                            onClick={() => setCurrentFillColor(color)}
                                            className={`w-[22px] h-[22px] rounded border cursor-pointer hover:scale-110 transition-transform ${
                                                currentFillColor === color ? 'border-white scale-105' : 'border-border-color'
                                            }`}
                                            style={{ backgroundColor: color }}
                                            title={color}
                                        />
                                    ))}
                                    <button
                                        onClick={() => saveCustomColor(currentFillColor)}
                                        className="w-[22px] h-[22px] rounded border border-dashed border-border-highlight text-text-secondary hover:text-white bg-bg-tertiary flex items-center justify-center cursor-pointer transition-colors"
                                        title="Save color to palette"
                                    >
                                        <span className="material-symbols-rounded text-[14px]">add</span>
                                    </button>
                                </div>
                            </div>

                            <div className="flex flex-col gap-1">
                                <div className="flex justify-between items-center text-[10px] text-text-secondary">
                                    <span>Opacity</span>
                                    <span className="font-mono">{Math.round(currentFillOpacity * 100)}%</span>
                                </div>
                                <input 
                                    type="range" 
                                    min="0" 
                                    max="100" 
                                    value={Math.round(currentFillOpacity * 100)} 
                                    onChange={(e) => setCurrentFillOpacity(parseFloat(e.target.value) / 100)}
                                    className="w-full h-1.5 bg-bg-tertiary rounded-lg appearance-none cursor-pointer accent-cad-orange"
                                />
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Modify Section */}
            <div className="p-4 border-b border-border-color shrink-0">
                <h3 className="text-[11px] font-bold text-text-secondary uppercase tracking-wider mb-2.5 select-none">
                    Modify Actions
                </h3>
                <div className="grid grid-cols-2 gap-1.5">
                    <button
                        onClick={() => {
                            if (selectedEntities.length > 0) {
                                selectedEntities.forEach(ent => {
                                    if (ent.type === 'line' || ent.type === 'circle' || ent.type === 'arc') {
                                        deleteEntity(ent.type, ent.id);
                                    }
                                });
                            }
                        }}
                        disabled={selectedEntities.length === 0 || !selectedEntities.some(e => ['line', 'circle', 'arc'].includes(e.type))}
                        className="flex items-center justify-center gap-1.5 py-2.5 rounded border border-border-highlight/40 text-text-primary hover:text-white hover:bg-white/5 disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-text-primary transition-all cursor-pointer"
                        title="Trim selected line/circle/arc entity"
                    >
                        <span className="material-symbols-rounded text-[18px]">content_cut</span>
                        <span className="text-[10px] font-semibold">Trim</span>
                    </button>

                    <button
                        onClick={clearAll}
                        className="flex items-center justify-center gap-1.5 py-2.5 rounded border border-border-highlight/40 text-text-primary hover:bg-rose-950/20 hover:text-rose-200 hover:border-rose-900/50 transition-all cursor-pointer"
                        title="Clear all sketch entities"
                    >
                        <span className="material-symbols-rounded text-[18px]">delete_sweep</span>
                        <span className="text-[10px] font-semibold font-sans">Clear All</span>
                    </button>
                </div>
            </div>

            {/* Browser Tree Section (Fusion 360 style directory tree) */}
            <div className="flex-1 min-h-[220px] p-4 flex flex-col">
                <h3 className="text-[11px] font-bold text-text-secondary uppercase tracking-wider mb-2 shrink-0">
                    Browser Tree
                </h3>
                
                <div className="flex-1 overflow-y-auto pr-1">
                    <ul className="text-[12px] font-medium text-text-primary">
                        {/* Parent Node: Sketch Browser */}
                        <li className="mb-2">
                            <div className="flex items-center gap-1.5 font-semibold text-white py-1 cursor-default select-none">
                                <span className="material-symbols-rounded text-[18px] text-cad-orange">folder_open</span>
                                <span>Sketch Browser</span>
                            </div>

                            <ul className="pl-4 mt-1 flex flex-col gap-1.5">
                                {/* Sub Node: Entities Folder */}
                                <li>
                                    <div className="flex items-center justify-between py-1 text-white/90 cursor-default select-none group">
                                        <div className="flex items-center gap-1.5">
                                            <span className="material-symbols-rounded text-[16px] text-text-secondary group-hover:text-cad-orange transition-colors">folder</span>
                                            <span>Entities</span>
                                        </div>
                                        <span className="bg-bg-tertiary border border-border-highlight px-1.5 py-0.5 rounded text-[10px] font-semibold text-text-secondary select-none">
                                            {entitiesCount}
                                        </span>
                                    </div>

                                    {/* Items List: Lines, Circles, Arcs */}
                                    <ul className="pl-4 mt-0.5 flex flex-col gap-0.5 max-h-[160px] overflow-y-auto border-l border-border-highlight/30">
                                        {entitiesCount === 0 ? (
                                            <li className="text-[11px] text-text-muted italic py-1 pl-2 select-none">Empty sketch</li>
                                        ) : (
                                            <>
                                                {lines.map(l => {
                                                    const isSelected = selectedEntities.some(e => e.type === 'line' && e.id === l.id);
                                                    return (
                                                        <li 
                                                            key={l.id}
                                                            onClick={() => selectElement('line', l.id)}
                                                            className={`flex items-center justify-between py-1 px-2 rounded cursor-pointer group/item transition-all ${
                                                                isSelected 
                                                                    ? 'bg-cad-orange/15 text-cad-orange border-l border-cad-orange' 
                                                                    : 'hover:bg-white/3'
                                                            }`}
                                                        >
                                                            <div className="flex items-center gap-1.5 truncate">
                                                                <span className={`material-symbols-rounded text-[14px] ${isSelected ? 'text-cad-orange' : 'text-text-muted'}`}>
                                                                    {getEntityIcon('line')}
                                                                </span>
                                                                <span className="truncate">Line ({l.id})</span>
                                                            </div>
                                                            <button 
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    deleteEntity('line', l.id);
                                                                }}
                                                                className="text-text-muted hover:text-red-400 opacity-0 group-hover/item:opacity-100 p-0.5 rounded transition-all cursor-pointer flex items-center"
                                                                title="Delete entity"
                                                            >
                                                                <span className="material-symbols-rounded text-[12px]">close</span>
                                                            </button>
                                                        </li>
                                                    );
                                                })}
                                                {circles.map(c => {
                                                    const isSelected = selectedEntities.some(e => e.type === 'circle' && e.id === c.id);
                                                    return (
                                                        <li 
                                                            key={c.id}
                                                            onClick={() => selectElement('circle', c.id)}
                                                            className={`flex items-center justify-between py-1 px-2 rounded cursor-pointer group/item transition-all ${
                                                                isSelected 
                                                                    ? 'bg-cad-orange/15 text-cad-orange border-l border-cad-orange' 
                                                                    : 'hover:bg-white/3'
                                                            }`}
                                                        >
                                                            <div className="flex items-center gap-1.5 truncate">
                                                                <span className={`material-symbols-rounded text-[14px] ${isSelected ? 'text-cad-orange' : 'text-text-muted'}`}>
                                                                    {getEntityIcon('circle')}
                                                                </span>
                                                                <span className="truncate">Circle ({c.id})</span>
                                                            </div>
                                                            <button 
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    deleteEntity('circle', c.id);
                                                                }}
                                                                className="text-text-muted hover:text-red-400 opacity-0 group-hover/item:opacity-100 p-0.5 rounded transition-all cursor-pointer flex items-center"
                                                                title="Delete entity"
                                                            >
                                                                <span className="material-symbols-rounded text-[12px]">close</span>
                                                            </button>
                                                        </li>
                                                    );
                                                })}
                                                {arcs.map(a => {
                                                    const isSelected = selectedEntities.some(e => e.type === 'arc' && e.id === a.id);
                                                    return (
                                                        <li 
                                                            key={a.id}
                                                            onClick={() => selectElement('arc', a.id)}
                                                            className={`flex items-center justify-between py-1 px-2 rounded cursor-pointer group/item transition-all ${
                                                                isSelected 
                                                                    ? 'bg-cad-orange/15 text-cad-orange border-l border-cad-orange' 
                                                                    : 'hover:bg-white/3'
                                                            }`}
                                                        >
                                                            <div className="flex items-center gap-1.5 truncate">
                                                                <span className={`material-symbols-rounded text-[14px] ${isSelected ? 'text-cad-orange' : 'text-text-muted'}`}>
                                                                    {getEntityIcon('arc')}
                                                                </span>
                                                                <span className="truncate">Arc ({a.id})</span>
                                                            </div>
                                                            <button 
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    deleteEntity('arc', a.id);
                                                                }}
                                                                className="text-text-muted hover:text-red-400 opacity-0 group-hover/item:opacity-100 p-0.5 rounded transition-all cursor-pointer flex items-center"
                                                                title="Delete entity"
                                                            >
                                                                <span className="material-symbols-rounded text-[12px]">close</span>
                                                            </button>
                                                        </li>
                                                    );
                                                })}
                                            </>
                                        )}
                                    </ul>
                                </li>

                                {/* Constraints Folder removed */}
                            </ul>
                        </li>
                    </ul>
                </div>
            </div>
        </aside>
    );
}
