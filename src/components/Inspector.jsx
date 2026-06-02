import React from 'react';
import { useCAD } from '../context/CADContext';

export default function Inspector() {
    const {
        points,
        setPoints,
        lines,
        circles,
        setCircles,
        arcs,
        constraints,
        setConstraints,
        selectedEntities,
        selectElement,
        deleteEntity,
        appMode,
        solveConstraints
    } = useCAD();

    // Find the first selected entity of each type
    const selectedPointEnt = selectedEntities.find(e => e.type === 'point');
    const selectedLineEnt = selectedEntities.find(e => e.type === 'line');
    const selectedCircleEnt = selectedEntities.find(e => e.type === 'circle');
    const selectedArcEnt = selectedEntities.find(e => e.type === 'arc');
    const selectedConstraintEnt = selectedEntities.find(e => e.type === 'constraint');

    const selectedPoint = selectedPointEnt ? points.find(p => p.id === selectedPointEnt.id) : null;
    const selectedLine = selectedLineEnt ? lines.find(l => l.id === selectedLineEnt.id) : null;
    const selectedCircle = selectedCircleEnt ? circles.find(c => c.id === selectedCircleEnt.id) : null;
    const selectedArc = selectedArcEnt ? arcs.find(a => a.id === selectedArcEnt.id) : null;
    const selectedConstraint = selectedConstraintEnt ? constraints.find(c => c.id === selectedConstraintEnt.id) : null;

    const hasSelection = selectedPoint || selectedLine || selectedCircle || selectedArc || selectedConstraint;

    if (!hasSelection) {
        return (
            <aside className="w-[260px] bg-bg-secondary border-l border-border-color flex flex-col h-full shrink-0 z-30 select-none overflow-y-auto p-4 justify-center items-center text-center text-text-muted">
                <span className="material-symbols-rounded text-[36px] mb-2 opacity-40 select-none">info</span>
                <p className="text-[12px] max-w-[200px]">
                    {appMode === 'design' 
                        ? "Select a sketch element to inspect its properties, or use the Fill tool (F) to paint closed shapes."
                        : "Select a sketch element (point, line, circle, or constraint) to inspect and constrain its properties."}
                </p>
            </aside>
        );
    }

    // Associated constraints listing for selected entities
    let associatedConstraints = [];
    let title = "";
    let icon = "";

    if (selectedPoint) {
        title = `Point (${selectedPoint.id})`;
        icon = "adjust";
        associatedConstraints = constraints.filter(c => c.target1 === selectedPoint.id || c.target2 === selectedPoint.id);
    } else if (selectedLine) {
        title = `Line (${selectedLine.id})`;
        icon = "timeline";
        associatedConstraints = constraints.filter(c => c.target1 === selectedLine.id || c.target2 === selectedLine.id);
    } else if (selectedCircle) {
        title = `Circle (${selectedCircle.id})`;
        icon = "radio_button_unchecked";
        associatedConstraints = constraints.filter(c => c.target1 === selectedCircle.id || c.target2 === selectedCircle.id);
    } else if (selectedArc) {
        title = `Arc (${selectedArc.id})`;
        icon = "architecture";
        associatedConstraints = constraints.filter(c => c.target1 === selectedArc.id || c.target2 === selectedArc.id);
    } else if (selectedConstraint) {
        title = `Constraint`;
        icon = "align_horizontal_center";
    }

    // Geometry details values
    const getPointCoords = (ptId) => {
        const p = points.find(pt => pt.id === ptId);
        return p ? `(${Math.round(p.x)}, ${Math.round(p.y)})` : "(0, 0)";
    };

    const getLineStats = () => {
        if (!selectedLine) return { len: 0, slope: 0 };
        const p1 = points.find(p => p.id === selectedLine.p1);
        const p2 = points.find(p => p.id === selectedLine.p2);
        if (!p1 || !p2) return { len: 0, slope: 0 };
        return {
            len: Math.round(Math.hypot(p2.x - p1.x, p2.y - p1.y)),
            slope: Math.round(Math.atan2(p2.y - p1.y, p2.x - p1.x) * (180/Math.PI))
        };
    };

    const getArcStats = () => {
        if (!selectedArc) return 0;
        const pS = points.find(p => p.id === selectedArc.pStart);
        const pC = points.find(p => p.id === selectedArc.pCenter);
        if (!pS || !pC) return 0;
        return Math.round(Math.hypot(pS.x - pC.x, pS.y - pC.y));
    };

    return (
        <aside className="w-[260px] bg-bg-secondary border-l border-border-color flex flex-col h-full shrink-0 z-30 select-none overflow-y-auto">
            {/* Inspector Panel Title */}
            <div className="p-4 border-b border-border-color flex items-center gap-2 text-white font-bold text-[13px] tracking-tight">
                <span className="material-symbols-rounded text-cad-orange text-[20px]" id="selected-type-icon">{icon}</span>
                <span id="selected-type-label">{title}</span>
            </div>

            {/* Properties Editor */}
            <div className="p-4 border-b border-border-color flex-1 overflow-y-auto">
                <h4 className="text-[10px] font-bold text-text-secondary uppercase tracking-wider mb-3">Geometry Details</h4>
                <div id="inspector-geometry-body" className="flex flex-col gap-3">
                    
                    {/* POINT PANEL */}
                    {selectedPoint && (
                        <div className="flex flex-col gap-3">
                            <div className="grid grid-cols-2 gap-2">
                                <div className="flex flex-col gap-1">
                                    <label className="text-[10px] text-text-secondary font-medium">Coordinate X</label>
                                    <input 
                                        type="number" 
                                        value={Math.round(selectedPoint.x)} 
                                        onChange={(e) => {
                                            const val = parseFloat(e.target.value);
                                            if (!isNaN(val)) {
                                                setPoints(prev => {
                                                    const next = prev.map(p => p.id === selectedPoint.id ? { ...p, x: val } : p);
                                                    const nextLns = JSON.parse(JSON.stringify(lines));
                                                    const nextCircs = JSON.parse(JSON.stringify(circles));
                                                    const nextArcs = JSON.parse(JSON.stringify(arcs));
                                                    solveConstraints(next, nextLns, nextCircs, nextArcs, constraints);
                                                    return next;
                                                });
                                            }
                                        }}
                                        className="bg-bg-tertiary border border-border-highlight rounded text-white text-[11px] font-mono py-1.5 px-2 outline-none focus:border-cad-orange"
                                    />
                                </div>
                                <div className="flex flex-col gap-1">
                                    <label className="text-[10px] text-text-secondary font-medium">Coordinate Y</label>
                                    <input 
                                        type="number" 
                                        value={Math.round(selectedPoint.y)} 
                                        onChange={(e) => {
                                            const val = parseFloat(e.target.value);
                                            if (!isNaN(val)) {
                                                setPoints(prev => {
                                                    const next = prev.map(p => p.id === selectedPoint.id ? { ...p, y: val } : p);
                                                    const nextLns = JSON.parse(JSON.stringify(lines));
                                                    const nextCircs = JSON.parse(JSON.stringify(circles));
                                                    const nextArcs = JSON.parse(JSON.stringify(arcs));
                                                    solveConstraints(next, nextLns, nextCircs, nextArcs, constraints);
                                                    return next;
                                                });
                                            }
                                        }}
                                        className="bg-bg-tertiary border border-border-highlight rounded text-white text-[11px] font-mono py-1.5 px-2 outline-none focus:border-cad-orange"
                                    />
                                </div>
                            </div>
                            <div className="flex items-center gap-2 mt-1">
                                <input 
                                    type="checkbox" 
                                    id="insp-pt-fixed" 
                                    checked={selectedPoint.fixed || false}
                                    onChange={(e) => {
                                        setPoints(prev => {
                                            const next = prev.map(p => p.id === selectedPoint.id ? { ...p, fixed: e.target.checked } : p);
                                            const nextLns = JSON.parse(JSON.stringify(lines));
                                            const nextCircs = JSON.parse(JSON.stringify(circles));
                                            const nextArcs = JSON.parse(JSON.stringify(arcs));
                                            solveConstraints(next, nextLns, nextCircs, nextArcs, constraints);
                                            return next;
                                        });
                                    }}
                                    className="w-4 h-4 rounded bg-bg-tertiary border-border-highlight accent-cad-orange cursor-pointer"
                                />
                                <label htmlFor="insp-pt-fixed" className="text-[11px] text-text-primary font-medium cursor-pointer">
                                    Fix Coordinates Anchor
                                </label>
                            </div>
                        </div>
                    )}

                    {/* LINE PANEL */}
                    {selectedLine && (
                        <div className="flex flex-col gap-2.5">
                            <div className="flex justify-between items-center border-b border-border-highlight/20 py-1">
                                <span className="text-[11px] text-text-secondary font-medium">Line Length</span>
                                <span className="text-[11px] text-white font-mono">{getLineStats().len} mm</span>
                            </div>
                            <div className="flex justify-between items-center border-b border-border-highlight/20 py-1">
                                <span className="text-[11px] text-text-secondary font-medium">Line Slope</span>
                                <span className="text-[11px] text-white font-mono">{getLineStats().slope}°</span>
                            </div>
                            <div className="flex justify-between items-center border-b border-border-highlight/20 py-1">
                                <span className="text-[11px] text-text-secondary font-medium">Endpoint 1</span>
                                <span className="text-[11px] text-white font-mono">{getPointCoords(selectedLine.p1)}</span>
                            </div>
                            <div className="flex justify-between items-center border-b border-border-highlight/20 py-1">
                                <span className="text-[11px] text-text-secondary font-medium">Endpoint 2</span>
                                <span className="text-[11px] text-white font-mono">{getPointCoords(selectedLine.p2)}</span>
                            </div>
                        </div>
                    )}

                    {/* CIRCLE PANEL */}
                    {selectedCircle && (
                        <div className="flex flex-col gap-3">
                            <div className="flex flex-col gap-1">
                                <label className="text-[10px] text-text-secondary font-medium">Radius Size (r)</label>
                                <input 
                                    type="number" 
                                    value={selectedCircle.r} 
                                    min="2"
                                    onChange={(e) => {
                                        const val = parseFloat(e.target.value);
                                        if (!isNaN(val) && val >= 2) {
                                            setCircles(prev => {
                                                const next = prev.map(c => c.id === selectedCircle.id ? { ...c, r: val } : c);
                                                const ptsCopy = JSON.parse(JSON.stringify(points));
                                                const lnsCopy = JSON.parse(JSON.stringify(lines));
                                                const arcsCopy = JSON.parse(JSON.stringify(arcs));
                                                solveConstraints(ptsCopy, lnsCopy, next, arcsCopy, constraints);
                                                return next;
                                            });
                                        }
                                    }}
                                    className="bg-bg-tertiary border border-border-highlight rounded text-white text-[11px] font-mono py-1.5 px-2 outline-none focus:border-cad-orange w-full"
                                />
                            </div>
                            <div className="flex justify-between items-center border-b border-border-highlight/20 py-1">
                                <span className="text-[11px] text-text-secondary font-medium">Diameter (Ø)</span>
                                <span className="text-[11px] text-white font-mono">{selectedCircle.r * 2} mm</span>
                            </div>
                            <div className="flex justify-between items-center border-b border-border-highlight/20 py-1">
                                <span className="text-[11px] text-text-secondary font-medium">Center Node</span>
                                <span className="text-[11px] text-white font-mono">{getPointCoords(selectedCircle.pc)}</span>
                            </div>
                        </div>
                    )}

                    {/* ARC PANEL */}
                    {selectedArc && (
                        <div className="flex flex-col gap-2.5">
                            <div className="flex justify-between items-center border-b border-border-highlight/20 py-1">
                                <span className="text-[11px] text-text-secondary font-medium">Arc Radius</span>
                                <span className="text-[11px] text-white font-mono">{getArcStats()} mm</span>
                            </div>
                            <div className="flex justify-between items-center border-b border-border-highlight/20 py-1">
                                <span className="text-[11px] text-text-secondary font-medium">Start Node</span>
                                <span className="text-[11px] text-white font-mono">{getPointCoords(selectedArc.pStart)}</span>
                            </div>
                            <div className="flex justify-between items-center border-b border-border-highlight/20 py-1">
                                <span className="text-[11px] text-text-secondary font-medium">End Node</span>
                                <span className="text-[11px] text-white font-mono">{getPointCoords(selectedArc.pEnd)}</span>
                            </div>
                            <div className="flex justify-between items-center border-b border-border-highlight/20 py-1">
                                <span className="text-[11px] text-text-secondary font-medium">Center Node</span>
                                <span className="text-[11px] text-white font-mono">{getPointCoords(selectedArc.pCenter)}</span>
                            </div>
                        </div>
                    )}

                    {/* CONSTRAINT PANEL */}
                    {selectedConstraint && (
                        <div className="flex flex-col gap-3">
                            <div className="flex justify-between items-center py-1">
                                <span className="text-[11px] text-text-secondary font-medium">Constraint Type</span>
                                <span className="text-[11px] text-cad-orange font-bold font-mono uppercase">{selectedConstraint.type}</span>
                            </div>
                            <div className="text-[10px] text-text-muted break-words leading-snug py-0.5">
                                Target: {selectedConstraint.target1}
                                {selectedConstraint.target2 && ` / ${selectedConstraint.target2}`}
                            </div>
                            
                            {selectedConstraint.isDimension && (
                                <div className="flex flex-col gap-1.5 mt-1">
                                    <label className="text-[10px] text-text-secondary font-medium">Dimension Limit (mm)</label>
                                    <input 
                                        type="number" 
                                        value={selectedConstraint.value} 
                                        min="1"
                                        onChange={(e) => {
                                            const val = parseFloat(e.target.value);
                                            if (!isNaN(val) && val >= 1) {
                                                setConstraints(prev => {
                                                    const next = prev.map(c => c.id === selectedConstraint.id ? { ...c, value: val } : c);
                                                    const ptsCopy = JSON.parse(JSON.stringify(points));
                                                    const lnsCopy = JSON.parse(JSON.stringify(lines));
                                                    const circsCopy = JSON.parse(JSON.stringify(circles));
                                                    const arcsCopy = JSON.parse(JSON.stringify(arcs));
                                                    solveConstraints(ptsCopy, lnsCopy, circsCopy, arcsCopy, next);
                                                    return next;
                                                });
                                            }
                                        }}
                                        className="bg-bg-tertiary border border-border-highlight rounded text-white text-[11px] font-mono py-1.5 px-2 outline-none focus:border-cad-orange w-full"
                                    />
                                </div>
                            )}

                            <button 
                                onClick={() => deleteEntity('constraint', selectedConstraint.id)}
                                className="w-full mt-2 flex items-center justify-center gap-1.5 py-2 rounded bg-rose-500/10 hover:bg-rose-500/20 text-[11px] font-semibold text-red-400 border border-rose-500/25 cursor-pointer transition-colors"
                            >
                                <span className="material-symbols-rounded text-[14px]">delete</span>
                                <span>Delete Constraint</span>
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* Associated Constraints List */}
            {!selectedConstraint && (
                <div className="p-4 border-t border-border-color bg-bg-primary/20 shrink-0">
                    <h4 className="text-[10px] font-bold text-text-secondary uppercase tracking-wider mb-2.5">
                        Constraints On Selected
                    </h4>
                    <ul className="flex flex-col gap-1 max-h-[140px] overflow-y-auto pr-1">
                        {associatedConstraints.length === 0 ? (
                            <li className="text-[11px] text-text-muted italic py-1 select-none">No constraints on selected item</li>
                        ) : (
                            associatedConstraints.map(c => (
                                <li 
                                    key={c.id}
                                    onClick={() => selectElement('constraint', c.id)}
                                    className="flex items-center justify-between py-1.5 px-2 rounded hover:bg-white/3 group/assoc transition-all cursor-pointer"
                                >
                                    <div className="flex items-center gap-1.5 truncate">
                                        <span className="text-[11px] font-bold text-white font-mono uppercase truncate">{c.type}</span>
                                        <span className="text-[10px] text-text-muted font-mono">({c.id})</span>
                                    </div>
                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            deleteEntity('constraint', c.id);
                                        }}
                                        className="text-text-muted hover:text-red-400 opacity-0 group-hover/assoc:opacity-100 p-0.5 rounded cursor-pointer transition-all flex items-center"
                                        title="Delete constraint"
                                    >
                                        <span className="material-symbols-rounded text-[11px]">close</span>
                                    </button>
                                </li>
                            ))
                        )}
                    </ul>
                </div>
            )}
        </aside>
    );
}
