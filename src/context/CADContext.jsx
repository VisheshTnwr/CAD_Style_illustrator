import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { 
    solveConstraints as solveConstraintsUtil, 
    snap as snapUtil, 
    getPointAtCoords, 
    getLineAtCoords, 
    getCircleAtCoords, 
    getArcAtCoords,
    findConnectedPointsAndEntities,
    templates
} from '../utils/cadUtils';

const CADContext = createContext(null);

export const useCAD = () => {
    const context = useContext(CADContext);
    if (!context) throw new Error("useCAD must be used within a CADProvider");
    return context;
};

export const CADProvider = ({ children }) => {
    // Project Database
    const [projectName, setProjectName] = useState("LogoSketch1");
    const [points, setPoints] = useState([]);
    const [lines, setLines] = useState([]);
    const [circles, setCircles] = useState([]);
    const [arcs, setArcs] = useState([]);
    const [constraints, setConstraints] = useState([]);

    // Selection & UI States
    const [currentTool, setCurrentTool] = useState("select"); // 'select', 'line', 'rect', 'circle', 'arc', 'point', 'dimension', 'fill'
    const [activeConstraintType, setActiveConstraintType] = useState(null);
    const [appMode, setAppMode] = useState("sketch"); // 'sketch' or 'design'
    const [selectedEntities, setSelectedEntities] = useState([]); // Array of { type, id, item }
    
    // Zoom & Pan
    const [zoom, setZoom] = useState(1.0);
    const [snapToGrid, setSnapToGrid] = useState(true);
    const [gridVisible, setGridVisible] = useState(true);
    
    // Colors & Swatches
    const [customColors, setCustomColors] = useState(() => {
        return JSON.parse(localStorage.getItem('logo-maker-custom-colors')) || [
            '#ff3b30', '#34c759', '#007aff', '#ffcc00', '#af52de', '#ff9500', '#5856d6', '#00c7be'
        ];
    });
    const [currentFillColor, setCurrentFillColor] = useState("#3498db");
    const [currentFillOpacity, setCurrentFillOpacity] = useState(1.0);

    // History (Undo / Redo stacks as serialized states)
    const [undoStack, setUndoStack] = useState([]);
    const [redoStack, setRedoStack] = useState([]);

    // Reference to check activeState serialization to prevent double pushes
    const activeStateRef = useRef(null);

    // Grid size settings
    const gridSize = 20;
    const snapRadius = 10;

    // Helper: Push current state to undo history
    const pushState = (customState = null) => {
        const stateObj = customState || {
            projectName,
            points,
            lines,
            circles,
            arcs,
            constraints
        };
        
        const serialized = JSON.stringify(stateObj);
        if (activeStateRef.current === serialized) return;

        if (activeStateRef.current) {
            setUndoStack(prev => {
                const next = [...prev, activeStateRef.current];
                if (next.length > 50) next.shift();
                return next;
            });
        }
        activeStateRef.current = serialized;
        setRedoStack([]);
    };

    // Helper: Restore state from serialized string
    const restoreState = (serialized) => {
        if (!serialized) return;
        activeStateRef.current = serialized;
        
        const stateObj = JSON.parse(serialized);
        setProjectName(stateObj.projectName);
        
        // Solve constraints before applying to avoid offset issues
        const pointsCopy = JSON.parse(JSON.stringify(stateObj.points));
        const linesCopy = JSON.parse(JSON.stringify(stateObj.lines));
        const circlesCopy = JSON.parse(JSON.stringify(stateObj.circles));
        const arcsCopy = JSON.parse(JSON.stringify(stateObj.arcs));
        const constraintsCopy = JSON.parse(JSON.stringify(stateObj.constraints));
        
        solveConstraintsUtil(pointsCopy, linesCopy, circlesCopy, arcsCopy, constraintsCopy);
        
        setPoints(pointsCopy);
        setLines(linesCopy);
        setCircles(circlesCopy);
        setArcs(arcsCopy);
        setConstraints(constraintsCopy);
        setSelectedEntities([]);
    };

    const undo = () => {
        if (undoStack.length > 0) {
            const prevState = undoStack[undoStack.length - 1];
            setUndoStack(prev => prev.slice(0, -1));
            setRedoStack(prev => [...prev, activeStateRef.current]);
            restoreState(prevState);
        }
    };

    const redo = () => {
        if (redoStack.length > 0) {
            const nextState = redoStack[redoStack.length - 1];
            setRedoStack(prev => prev.slice(0, -1));
            setUndoStack(prev => [...prev, activeStateRef.current]);
            restoreState(nextState);
        }
    };

    // Initialize state serialization on first load
    useEffect(() => {
        if (!activeStateRef.current && points.length === 0 && lines.length === 0) {
            activeStateRef.current = JSON.stringify({
                projectName,
                points,
                lines,
                circles,
                arcs,
                constraints
            });
        }
    }, []);

    // Load default truss layout on mount
    useEffect(() => {
        loadTemplate('triangle-truss');
    }, []);

    // Selection helper
    const selectElement = (type, id, append = false) => {
        let item = null;
        if (type === 'point') item = points.find(p => p.id === id);
        else if (type === 'line') item = lines.find(l => l.id === id);
        else if (type === 'circle') item = circles.find(c => c.id === id);
        else if (type === 'arc') item = arcs.find(a => a.id === id);
        else if (type === 'constraint') item = constraints.find(c => c.id === id);

        if (!item) return;

        setSelectedEntities(prev => {
            if (append) {
                const exists = prev.some(e => e.type === type && e.id === id);
                if (exists) return prev;
                return [...prev, { type, id, item }];
            } else {
                return [{ type, id, item }];
            }
        });
    };

    const clearSelection = () => {
        setSelectedEntities([]);
    };

    // Tool switching
    const changeTool = (tool) => {
        setCurrentTool(tool);
        setActiveConstraintType(null);
        if (tool !== 'select' && tool !== 'fill' && tool !== 'dimension') {
            clearSelection();
        }
    };

    // Fix / lock coordinates toggling
    const toggleFixPoint = (pointId) => {
        pushState();
        setPoints(prev => {
            const updated = prev.map(p => p.id === pointId ? { ...p, fixed: !p.fixed } : p);
            // Solve constraints
            const pts = JSON.parse(JSON.stringify(updated));
            const lns = JSON.parse(JSON.stringify(lines));
            const circs = JSON.parse(JSON.stringify(circles));
            const ar = JSON.parse(JSON.stringify(arcs));
            solveConstraintsUtil(pts, lns, circs, ar, constraints);
            return pts;
        });
    };

    // Trigger Constraint application modes
    const triggerConstraintMode = (type) => {
        setActiveConstraintType(type);
        setCurrentTool('constraint');

        if (selectedEntities.length > 0) {
            let applied = false;
            let nextConstraints = [...constraints];
            let nextPoints = [...points];

            if (type === 'horizontal-vertical') {
                selectedEntities.forEach(ent => {
                    if (ent.type === 'line') {
                        const line = lines.find(l => l.id === ent.id);
                        if (line) {
                            const p1 = points.find(p => p.id === line.p1);
                            const p2 = points.find(p => p.id === line.p2);
                            if (p1 && p2) {
                                const angle = Math.abs(Math.atan2(p2.y - p1.y, p2.x - p1.x) * (180/Math.PI));
                                const isHoriz = (angle <= 45 || angle >= 135);
                                nextConstraints.push({
                                    id: 'c_' + Math.random().toString(36).substr(2, 9),
                                    type: isHoriz ? 'horizontal' : 'vertical',
                                    target1: line.id
                                });
                                applied = true;
                            }
                        }
                    }
                });
            }
            else if (type === 'fix') {
                selectedEntities.forEach(ent => {
                    if (ent.type === 'point') {
                        nextPoints = nextPoints.map(pt => pt.id === ent.id ? { ...pt, fixed: !pt.fixed } : pt);
                        applied = true;
                    }
                });
            }
            else if (selectedEntities.length === 2) {
                const ent1 = selectedEntities[0];
                const ent2 = selectedEntities[1];

                if (type === 'coincident' && ent1.type === 'point' && ent2.type === 'point') {
                    if (ent1.id !== ent2.id) {
                        nextConstraints.push({
                            id: 'c_' + Math.random().toString(36).substr(2, 9),
                            type: 'coincident',
                            target1: ent1.id,
                            target2: ent2.id
                        });
                        applied = true;
                    }
                }
                else if (type === 'concentric' && (ent1.type === 'circle' || ent1.type === 'arc') && (ent2.type === 'circle' || ent2.type === 'arc')) {
                    if (ent1.id !== ent2.id) {
                        nextConstraints.push({
                            id: 'c_' + Math.random().toString(36).substr(2, 9),
                            type: 'concentric',
                            target1: ent1.id,
                            target2: ent2.id
                        });
                        applied = true;
                    }
                }
                else if ((type === 'parallel' || type === 'perpendicular') && ent1.type === 'line' && ent2.type === 'line') {
                    if (ent1.id !== ent2.id) {
                        nextConstraints.push({
                            id: 'c_' + Math.random().toString(36).substr(2, 9),
                            type: type,
                            target1: ent1.id,
                            target2: ent2.id
                        });
                        applied = true;
                    }
                }
                else if (type === 'equal' && ent1.type === ent2.type && ent1.id !== ent2.id) {
                    if (ent1.type === 'line' || ent1.type === 'circle' || ent1.type === 'arc') {
                        nextConstraints.push({
                            id: 'c_' + Math.random().toString(36).substr(2, 9),
                            type: 'equal',
                            target1: ent1.id,
                            target2: ent2.id
                        });
                        applied = true;
                    }
                }
            }

            if (applied) {
                pushState();
                const ptsCopy = JSON.parse(JSON.stringify(nextPoints));
                const lnsCopy = JSON.parse(JSON.stringify(lines));
                const circsCopy = JSON.parse(JSON.stringify(circles));
                const arcsCopy = JSON.parse(JSON.stringify(arcs));
                
                solveConstraintsUtil(ptsCopy, lnsCopy, circsCopy, arcsCopy, nextConstraints);
                
                setPoints(ptsCopy);
                setConstraints(nextConstraints);
                clearSelection();
                setCurrentTool('select');
                setActiveConstraintType(null);
            }
        }
    };

    // Save custom swatch colors
    const saveCustomColor = (color) => {
        if (!customColors.includes(color)) {
            const updated = [...customColors, color];
            setCustomColors(updated);
            localStorage.setItem('logo-maker-custom-colors', JSON.stringify(updated));
        }
    };

    // Delete single entities
    const deleteEntity = (type, id) => {
        pushState();
        let nextPoints = [...points];
        let nextLines = [...lines];
        let nextCircles = [...circles];
        let nextArcs = [...arcs];
        let nextConstraints = [...constraints];

        if (type === 'line') {
            nextLines = nextLines.filter(l => l.id !== id);
            nextConstraints = nextConstraints.filter(c => c.target1 !== id && c.target2 !== id);
        } else if (type === 'circle') {
            nextCircles = nextCircles.filter(c => c.id !== id);
            nextConstraints = nextConstraints.filter(c => c.target1 !== id && c.target2 !== id);
        } else if (type === 'arc') {
            nextArcs = nextArcs.filter(a => a.id !== id);
            nextConstraints = nextConstraints.filter(c => c.target1 !== id && c.target2 !== id);
        } else if (type === 'constraint') {
            nextConstraints = nextConstraints.filter(c => c.id !== id);
        } else if (type === 'point') {
            nextPoints = nextPoints.filter(p => p.id !== id);
            nextLines = nextLines.filter(l => l.p1 !== id && l.p2 !== id);
            nextCircles = nextCircles.filter(circ => circ.pc !== id);
            nextArcs = nextArcs.filter(a => a.pStart !== id && a.pEnd !== id && a.pCenter !== id);
            nextConstraints = nextConstraints.filter(c => c.target1 !== id && c.target2 !== id);
        }

        // Clean orphaned points
        const activePointIds = new Set();
        nextLines.forEach(l => { activePointIds.add(l.p1); activePointIds.add(l.p2); });
        nextCircles.forEach(c => { activePointIds.add(c.pc); });
        nextArcs.forEach(a => { activePointIds.add(a.pStart); activePointIds.add(a.pEnd); activePointIds.add(a.pCenter); });
        nextPoints = nextPoints.filter(p => p.fixed || activePointIds.has(p.id));

        // Solve and save
        solveConstraintsUtil(nextPoints, nextLines, nextCircles, nextArcs, nextConstraints);
        setPoints(nextPoints);
        setLines(nextLines);
        setCircles(nextCircles);
        setArcs(nextArcs);
        setConstraints(nextConstraints);
        clearSelection();
    };

    // Delete multiple selected elements at once
    const deleteSelected = () => {
        if (selectedEntities.length === 0) return;
        pushState();

        let nextPoints = [...points];
        let nextLines = [...lines];
        let nextCircles = [...circles];
        let nextArcs = [...arcs];
        let nextConstraints = [...constraints];

        selectedEntities.forEach(ent => {
            if (ent.type === 'line') {
                nextLines = nextLines.filter(item => item.id !== ent.id);
                nextConstraints = nextConstraints.filter(item => item.target1 !== ent.id && item.target2 !== ent.id);
            } else if (ent.type === 'circle') {
                nextCircles = nextCircles.filter(item => item.id !== ent.id);
                nextConstraints = nextConstraints.filter(item => item.target1 !== ent.id && item.target2 !== ent.id);
            } else if (ent.type === 'arc') {
                nextArcs = nextArcs.filter(item => item.id !== ent.id);
                nextConstraints = nextConstraints.filter(item => item.target1 !== ent.id && item.target2 !== ent.id);
            } else if (ent.type === 'point') {
                const pId = ent.id;
                nextPoints = nextPoints.filter(p => p.id !== pId);
                nextLines = nextLines.filter(l => l.p1 !== pId && l.p2 !== pId);
                nextCircles = nextCircles.filter(circ => circ.pc !== pId);
                nextArcs = nextArcs.filter(arc => arc.pStart !== pId && arc.pEnd !== pId && arc.pCenter !== pId);
                nextConstraints = nextConstraints.filter(c => c.target1 !== pId && c.target2 !== pId);
            } else if (ent.type === 'constraint') {
                nextConstraints = nextConstraints.filter(item => item.id !== ent.id);
            }
        });

        // Clean orphaned points
        const activePointIds = new Set();
        nextLines.forEach(l => { activePointIds.add(l.p1); activePointIds.add(l.p2); });
        nextCircles.forEach(c => { activePointIds.add(c.pc); });
        nextArcs.forEach(a => { activePointIds.add(a.pStart); activePointIds.add(a.pEnd); activePointIds.add(a.pCenter); });
        nextPoints = nextPoints.filter(p => p.fixed || activePointIds.has(p.id));

        solveConstraintsUtil(nextPoints, nextLines, nextCircles, nextArcs, nextConstraints);
        setPoints(nextPoints);
        setLines(nextLines);
        setCircles(nextCircles);
        setArcs(nextArcs);
        setConstraints(nextConstraints);
        clearSelection();
    };

    // Clear entire workspace
    const clearAll = () => {
        pushState();
        setPoints([]);
        setLines([]);
        setCircles([]);
        setArcs([]);
        setConstraints([]);
        clearSelection();
    };

    // Load templates
    const loadTemplate = (id) => {
        const t = templates.find(temp => temp.id === id);
        if (!t) return;
        
        pushState();
        setProjectName(t.name.replace(/\s+/g, ''));
        
        const ptsCopy = JSON.parse(JSON.stringify(t.points));
        const lnsCopy = JSON.parse(JSON.stringify(t.lines));
        const circsCopy = JSON.parse(JSON.stringify(t.circles));
        const arcsCopy = t.arcs ? JSON.parse(JSON.stringify(t.arcs)) : [];
        const constraintsCopy = JSON.parse(JSON.stringify(t.constraints));
        
        solveConstraintsUtil(ptsCopy, lnsCopy, circsCopy, arcsCopy, constraintsCopy);
        
        setPoints(ptsCopy);
        setLines(lnsCopy);
        setCircles(circsCopy);
        setArcs(arcsCopy);
        setConstraints(constraintsCopy);
        
        clearSelection();
        setUndoStack([]);
        setRedoStack([]);
        activeStateRef.current = null;
        
        // Timeout for viewport bounding fit
        setTimeout(() => {
            const fitBtn = document.getElementById('btn-fit');
            if (fitBtn) fitBtn.click();
        }, 100);
    };

    return (
        <CADContext.Provider value={{
            projectName, setProjectName,
            points, setPoints,
            lines, setLines,
            circles, setCircles,
            arcs, setArcs,
            constraints, setConstraints,
            currentTool, changeTool,
            activeConstraintType, setActiveConstraintType,
            appMode, setAppMode,
            selectedEntities, setSelectedEntities,
            selectElement, clearSelection,
            zoom, setZoom,
            snapToGrid, setSnapToGrid,
            gridVisible, setGridVisible,
            customColors, setCustomColors,
            currentFillColor, setCurrentFillColor,
            currentFillOpacity, setCurrentFillOpacity,
            undo, redo,
            undoEnabled: undoStack.length > 0,
            redoEnabled: redoStack.length > 0,
            pushState,
            solveConstraints: () => {
                const ptsCopy = JSON.parse(JSON.stringify(points));
                const lnsCopy = JSON.parse(JSON.stringify(lines));
                const circsCopy = JSON.parse(JSON.stringify(circles));
                const arcsCopy = JSON.parse(JSON.stringify(arcs));
                
                solveConstraintsUtil(ptsCopy, lnsCopy, circsCopy, arcsCopy, constraints);
                
                setPoints(ptsCopy);
                setLines(lnsCopy);
                setCircles(circsCopy);
                setArcs(arcsCopy);
            },
            toggleFixPoint,
            triggerConstraintMode,
            saveCustomColor,
            deleteEntity,
            deleteSelected,
            clearAll,
            loadTemplate,
            gridSize, snapRadius
        }}>
            {children}
        </CADContext.Provider>
    );
};
