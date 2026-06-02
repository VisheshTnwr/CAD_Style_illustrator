import React, { useState, useEffect, useRef } from 'react';
import { useCAD } from '../context/CADContext';
import { 
    snap as snapUtil, 
    getPointAtCoords, 
    getLineAtCoords, 
    getCircleAtCoords, 
    getArcAtCoords,
    getComponentAtCoords,
    findConnectedPointsAndEntities,
    getCircleFromThreePoints,
    parseEntityKey,
    checkConstraintValidity
} from '../utils/cadUtils';

export default function Viewport() {
    const {
        points, setPoints,
        lines, setLines,
        circles, setCircles,
        arcs, setArcs,
        constraints, setConstraints,
        currentTool, changeTool,
        activeConstraintType, setActiveConstraintType,
        appMode,
        selectedEntities, setSelectedEntities,
        selectElement, clearSelection,
        zoom, setZoom,
        snapToGrid, setSnapToGrid,
        gridVisible, setGridVisible,
        currentFillColor,
        currentFillOpacity,
        pushState,
        solveConstraints,
        gridSize, snapRadius
    } = useCAD();

    // Viewport element refs for pan & zoom scroll tracking
    const viewportRef = useRef(null);
    const wrapperRef = useRef(null);
    const svgRef = useRef(null);

    // Viewport panning/dragging states
    const [dragMode, setDragMode] = useState(null); // 'pan', 'move-point', 'move-line', 'move-circle', 'move-arc', 'marquee', 'move-anchor'
    const [drawState, setDrawState] = useState('idle'); // 'idle', 'drawing-line', 'drawing-rect', 'drawing-circle', 'drawing-arc-1', 'drawing-arc-2'
    const [drawStartCoords, setDrawStartCoords] = useState({ x: 0, y: 0 });
    const [previewGeo, setPreviewGeo] = useState(null); // preview element definitions

    // Snap & Hover Coordinates
    const [mouseCoords, setMouseCoords] = useState({ x: 0, y: 0 });
    const [dimensionPrompt, setDimensionPrompt] = useState(null); // { x, y, value, onConfirm }
    
    // Marquee select outline state
    const [marqueeBox, setMarqueeBox] = useState(null); // { x, y, width, height, startX, startY }

    const [hoveredComponentEntities, setHoveredComponentEntities] = useState(null);

    // Compute closed/connected components once per render
    const allComponents = React.useMemo(() => {
        const visitedEntities = new Set();
        const comps = [];

        const allEntities = [];
        lines.forEach(l => allEntities.push({ type: 'line', id: l.id, item: l }));
        circles.forEach(c => allEntities.push({ type: 'circle', id: c.id, item: c }));
        arcs.forEach(a => allEntities.push({ type: 'arc', id: a.id, item: a }));

        allEntities.forEach(ent => {
            const key = ent.type + '_' + ent.id;
            if (visitedEntities.has(key)) return;

            const comp = findConnectedPointsAndEntities([ent], points, lines, circles, arcs, []);
            comp.entities.forEach(k => visitedEntities.add(k));
            comps.push(comp);
        });
        return comps;
    }, [points, lines, circles, arcs]);

    // Compute filled entity keys once per render
    const filledEntityKeys = React.useMemo(() => {
        const filledKeys = new Set();
        allComponents.forEach(comp => {
            // Check if this component has any filled entity
            const hasFill = comp.entities.some(key => {
                const [type, id] = parseEntityKey(key);
                let item = null;
                if (type === 'line') item = lines.find(l => l.id === id);
                else if (type === 'circle') item = circles.find(c => c.id === id);
                else if (type === 'arc') item = arcs.find(a => a.id === id);
                return item && item.fillColor && item.fillColor !== 'none';
            });

            if (hasFill) {
                comp.entities.forEach(key => filledKeys.add(key));
            }
        });
        return filledKeys;
    }, [allComponents, lines, circles, arcs]);

    const getComponentOfEntity = (type, id) => {
        const entityKey = type + '_' + id;
        return allComponents.find(comp => comp.entities.includes(entityKey));
    };

    // Refs to cache drag parameters without re-triggering mousemove effects excessively
    const dragStartCoordsRef = useRef({ x: 0, y: 0 });
    const activePointIdRef = useRef(null);
    const arcStartPointIdRef = useRef(null);
    const arcEndPointIdRef = useRef(null);
    const pointDragStartPositionsRef = useRef({});
    const draggedPointsRef = useRef([]);
    const activeDimensionIdRef = useRef(null);
    const dimensionDragStartOffsetRef = useRef(0);

    // Pan state refs
    const isPanningRef = useRef(false);
    const spacePressedRef = useRef(false);
    const panStartRef = useRef({ x: 0, y: 0 });
    const scrollStartRef = useRef({ x: 0, y: 0 });

    // Dimension prompt input ref
    const promptInputRef = useRef(null);

    // Setup viewport scale size dynamically
    useEffect(() => {
        if (wrapperRef.current) {
            wrapperRef.current.style.width = `${800 * zoom}px`;
            wrapperRef.current.style.height = `${600 * zoom}px`;
        }
    }, [zoom]);

    // Fit canvas viewport to screen on initial mount, mode changes, or window resizes
    useEffect(() => {
        const timer = setTimeout(() => {
            handleFitToView();
        }, 100);
        return () => clearTimeout(timer);
    }, [appMode]);

    useEffect(() => {
        const handleResize = () => {
            handleFitToView();
        };
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    // Update cursor style based on selected tool
    useEffect(() => {
        if (!viewportRef.current) return;
        if (currentTool === 'fill') {
            viewportRef.current.style.cursor = 'copy';
        } else if (['line', 'rect', 'circle', 'arc', 'point'].includes(currentTool)) {
            viewportRef.current.style.cursor = 'crosshair';
        } else {
            viewportRef.current.style.cursor = spacePressedRef.current ? 'grab' : 'default';
        }
    }, [currentTool]);

    // Handle pre-selections when Dimension tool is selected
    useEffect(() => {
        if (currentTool === 'dimension' && selectedEntities.length > 0) {
            const selLines = selectedEntities.filter(e => e.type === 'line');
            const selPoints = selectedEntities.filter(e => e.type === 'point');
            const selCircles = selectedEntities.filter(e => e.type === 'circle');
            const selArcs = selectedEntities.filter(e => e.type === 'arc');

            if (selLines.length === 1) {
                const line = lines.find(l => l.id === selLines[0].id);
                if (line) {
                    const p1 = points.find(p => p.id === line.p1);
                    const p2 = points.find(p => p.id === line.p2);
                    if (p1 && p2) {
                        const currentDist = Math.round(Math.hypot(p2.x - p1.x, p2.y - p1.y));
                        const midCoords = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
                        promptDimension(midCoords, currentDist, (val) => {
                            pushState();
                            setConstraints(prev => {
                                const next = [...prev, {
                                    id: 'c_' + Math.random().toString(36).substr(2, 9),
                                    type: 'distance',
                                    target1: p1.id,
                                    target2: p2.id,
                                    value: val,
                                    isDimension: true,
                                    labelOffset: -35
                                }];
                                const ptsCopy = JSON.parse(JSON.stringify(points));
                                const lnsCopy = JSON.parse(JSON.stringify(lines));
                                const circsCopy = JSON.parse(JSON.stringify(circles));
                                const arcsCopy = JSON.parse(JSON.stringify(arcs));
                                solveConstraints(ptsCopy, lnsCopy, circsCopy, arcsCopy, next);
                                setPoints(ptsCopy);
                                return next;
                            });
                        });
                    }
                }
                changeTool('select');
            }
            else if (selPoints.length === 2) {
                const p1 = points.find(p => p.id === selPoints[0].id);
                const p2 = points.find(p => p.id === selPoints[1].id);
                if (p1 && p2 && p1.id !== p2.id) {
                    const currentDist = Math.round(Math.hypot(p2.x - p1.x, p2.y - p1.y));
                    const midCoords = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
                    promptDimension(midCoords, currentDist, (val) => {
                        pushState();
                        setConstraints(prev => {
                            const next = [...prev, {
                                id: 'c_' + Math.random().toString(36).substr(2, 9),
                                type: 'distance',
                                target1: p1.id,
                                target2: p2.id,
                                value: val,
                                isDimension: true,
                                labelOffset: 35
                            }];
                            const ptsCopy = JSON.parse(JSON.stringify(points));
                            const lnsCopy = JSON.parse(JSON.stringify(lines));
                            const circsCopy = JSON.parse(JSON.stringify(circles));
                            const arcsCopy = JSON.parse(JSON.stringify(arcs));
                            solveConstraints(ptsCopy, lnsCopy, circsCopy, arcsCopy, next);
                            setPoints(ptsCopy);
                            return next;
                        });
                    });
                }
                changeTool('select');
            }
            else if (selCircles.length === 1) {
                const circle = circles.find(c => c.id === selCircles[0].id);
                if (circle) {
                    const pc = points.find(p => p.id === circle.pc);
                    const promptCoords = pc ? { x: pc.x + circle.r / Math.sqrt(2), y: pc.y - circle.r / Math.sqrt(2) } : { x: 400, y: 300 };
                    promptDimension(promptCoords, circle.r, (val) => {
                        pushState();
                        setConstraints(prev => {
                            const next = [...prev, {
                                id: 'c_' + Math.random().toString(36).substr(2, 9),
                                type: 'radius',
                                target1: circle.id,
                                value: val,
                                isDimension: true,
                                labelOffset: 45
                            }];
                            const ptsCopy = JSON.parse(JSON.stringify(points));
                            const lnsCopy = JSON.parse(JSON.stringify(lines));
                            const circsCopy = JSON.parse(JSON.stringify(circles));
                            const arcsCopy = JSON.parse(JSON.stringify(arcs));
                            solveConstraints(ptsCopy, lnsCopy, circsCopy, arcsCopy, next);
                            setPoints(ptsCopy);
                            return next;
                        });
                    });
                }
                changeTool('select');
            }
            else if (selArcs.length === 1) {
                const arc = arcs.find(a => a.id === selArcs[0].id);
                if (arc) {
                    const pS = points.find(p => p.id === arc.pStart);
                    const pC = points.find(p => p.id === arc.pCenter);
                    if (pS && pC) {
                        const currentR = Math.round(Math.hypot(pS.x - pC.x, pS.y - pC.y));
                        const promptCoords = { x: (pS.x + pC.x) / 2, y: (pS.y + pC.y) / 2 };
                        promptDimension(promptCoords, currentR, (val) => {
                            pushState();
                            setConstraints(prev => {
                                const next = [...prev, {
                                    id: 'c_' + Math.random().toString(36).substr(2, 9),
                                    type: 'radius',
                                    target1: arc.id,
                                    value: val,
                                    isDimension: true,
                                    labelOffset: 45
                                }];
                                const ptsCopy = JSON.parse(JSON.stringify(points));
                                const lnsCopy = JSON.parse(JSON.stringify(lines));
                                const circsCopy = JSON.parse(JSON.stringify(circles));
                                const arcsCopy = JSON.parse(JSON.stringify(arcs));
                                solveConstraints(ptsCopy, lnsCopy, circsCopy, arcsCopy, next);
                                setPoints(ptsCopy);
                                return next;
                            });
                        });
                    }
                }
                changeTool('select');
            }
        }
    }, [currentTool, selectedEntities]);

    // Fit canvas viewport to screen
    const handleFitToView = () => {
        if (!viewportRef.current) return;
        const containerWidth = viewportRef.current.clientWidth;
        const containerHeight = viewportRef.current.clientHeight;

        const scaleX = (containerWidth - 60) / 800;
        const scaleY = (containerHeight - 60) / 600;
        let scale = Math.min(scaleX, scaleY);
        
        // Clamp scale to allowed zoom limits [0.15, 4.0]
        scale = Math.max(0.15, Math.min(4.0, scale));

        setZoom(scale);

        // Center scroll
        setTimeout(() => {
            if (viewportRef.current) {
                viewportRef.current.scrollLeft = (viewportRef.current.scrollWidth - containerWidth) / 2;
                viewportRef.current.scrollTop = (viewportRef.current.scrollHeight - containerHeight) / 2;
            }
        }, 50);
    };

    // Zoom shortcuts
    const handleZoomIn = () => setZoom(prev => Math.min(4.0, prev + 0.1));
    const handleZoomOut = () => setZoom(prev => Math.max(0.15, prev - 0.1));

    // Focus dimension overlay input when rendered
    useEffect(() => {
        if (dimensionPrompt && promptInputRef.current) {
            promptInputRef.current.focus();
            promptInputRef.current.select();
        }
    }, [dimensionPrompt]);

    // Screen coordinates translator helper
    const getSvgCoords = (clientX, clientY) => {
        if (!svgRef.current) return { x: 0, y: 0 };
        const rect = svgRef.current.getBoundingClientRect();
        const x = (clientX - rect.left) * (800 / rect.width);
        const y = (clientY - rect.top) * (600 / rect.height);
        return { x, y };
    };

    // Keybindings: spacebar, escape, shortcuts
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (document.activeElement.tagName === 'INPUT') return;

            const key = e.key.toLowerCase();
            
            // Spacebar Panning toggle
            if (e.code === 'Space') {
                spacePressedRef.current = true;
                if (viewportRef.current) viewportRef.current.style.cursor = 'grab';
                e.preventDefault();
            }

            // Shortcuts
            if (key === 'escape') {
                changeTool('select');
                clearSelection();
                setDrawState('idle');
                setPreviewGeo(null);
                setMarqueeBox(null);
            }
            if (key === 'l') changeTool('line');
            if (key === 'r') changeTool('rect');
            if (key === 'c') changeTool('circle');
            if (key === 'd') changeTool('dimension');
            if (key === 'f') changeTool('fill');
            if (key === 'g') setGridVisible(prev => !prev);
            if (key === 's') setSnapToGrid(prev => !prev);

            // Undo / Redo
            if (e.ctrlKey) {
                // Done at app layout level or captured globally
            }
        };

        const handleKeyUp = (e) => {
            if (e.code === 'Space') {
                spacePressedRef.current = false;
                if (viewportRef.current) viewportRef.current.style.cursor = 'default';
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('keyup', handleKeyUp);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('keyup', handleKeyUp);
        };
    }, [changeTool, clearSelection]);

    // Viewport Wheel zooming (Ctrl + Wheel)
    const handleWheel = (e) => {
        if (e.ctrlKey) {
            e.preventDefault();
            const zoomSpeed = 0.05;
            if (e.deltaY < 0) {
                setZoom(prev => Math.min(4.0, prev + zoomSpeed));
            } else {
                setZoom(prev => Math.max(0.15, prev - zoomSpeed));
            }
        }
    };

    // Dimension confirmation helper
    const promptDimension = (coords, defaultValue, onConfirmCallback) => {
        if (!viewportRef.current || !svgRef.current) return;
        
        const bounds = viewportRef.current.getBoundingClientRect();
        const rect = svgRef.current.getBoundingClientRect();
        
        const sx = (coords.x * (rect.width / 800)) + rect.left - bounds.left;
        const sy = (coords.y * (rect.height / 600)) + rect.top - bounds.top;

        setDimensionPrompt({
            x: sx - 32,
            y: sy - 12,
            value: defaultValue,
            onConfirm: (val) => {
                onConfirmCallback(val);
                setDimensionPrompt(null);
            }
        });
    };

    // Close dimension prompt helper
    const closeDimensionPrompt = () => {
        setDimensionPrompt(null);
    };

    // Bounding Box check helper for Canva-style Move Gizmo
    const getSelectionBBox = () => {
        if (selectedEntities.length === 0) return null;
        const connected = findConnectedPointsAndEntities(selectedEntities, points, lines, circles, arcs, constraints);
        const pts = connected.points;
        if (pts.length === 0) return null;

        let minX = Infinity, minY = Infinity;
        let maxX = -Infinity, maxY = -Infinity;

        pts.forEach(p => {
            if (p.x < minX) minX = p.x;
            if (p.x > maxX) maxX = p.x;
            if (p.y < minY) minY = p.y;
            if (p.y > maxY) maxY = p.y;
        });

        connected.entities.forEach(key => {
            const [type, id] = parseEntityKey(key);
            if (type === 'circle') {
                const c = circles.find(circ => circ.id === id);
                if (c) {
                    const pc = points.find(p => p.id === c.pc);
                    if (pc) {
                        if (pc.x - c.r < minX) minX = pc.x - c.r;
                        if (pc.x + c.r > maxX) maxX = pc.x + c.r;
                        if (pc.y - c.r < minY) minY = pc.y - c.r;
                        if (pc.y + c.r > maxY) maxY = pc.y + c.r;
                    }
                }
            }
        });

        return { minX, minY, maxX, maxY, pts };
    };

    const bbox = getSelectionBBox();

    // VIEWPORT MOUSE ACTIONS
    const handleMouseDown = (e) => {
        const coords = getSvgCoords(e.clientX, e.clientY);
        const snapped = snapUtil(coords, points, snapToGrid, gridSize, snapRadius);

        // A. Panning Trigger
        if (spacePressedRef.current || e.button === 1) {
            setDragMode('pan');
            isPanningRef.current = true;
            panStartRef.current = { x: e.clientX, y: e.clientY };
            scrollStartRef.current = { x: viewportRef.current.scrollLeft, y: viewportRef.current.scrollTop };
            if (viewportRef.current) viewportRef.current.style.cursor = 'grabbing';
            e.preventDefault();
            return;
        }

        // B. Constraint Mode Click Trigger
        if (currentTool === 'constraint') {
            handleConstraintModeMouseDown(coords);
            return;
        }

        // C. Dimension Placement Click Trigger
        if (currentTool === 'dimension') {
            handleDimensionModeMouseDown(coords);
            return;
        }

        // D. Paint Bucket Shape Fill Trigger
        if (currentTool === 'fill') {
            handleFillModeMouseDown(coords);
            return;
        }

        // E. Drawing Shapes Trigger
        if (currentTool !== 'select' && currentTool !== 'constraint') {
            handleDrawingToolMouseDown(snapped);
            return;
        }

        // F. Selection Mode Click trigger (Drags endpoints / translations)
        if (currentTool === 'select') {
            const isShift = e.shiftKey;
            
            if (appMode === 'design') {
                // Check design mode Canva selection drag
                let clickedInsideBBox = false;
                if (bbox) {
                    const pad = 8;
                    if (coords.x >= bbox.minX - pad && coords.x <= bbox.maxX + pad && coords.y >= bbox.minY - pad && coords.y <= bbox.maxY + pad) {
                        clickedInsideBBox = true;
                    }
                }

                if (clickedInsideBBox) {
                    // Drag currently selected shape rigid component
                    startAnchorDrag(coords);
                } else {
                    const comp = getComponentAtCoords(coords, points, lines, circles, arcs);
                    if (comp) {
                        if (!isShift) setSelectedEntities([]);
                        
                        comp.entities.forEach(key => {
                            const [type, id] = parseEntityKey(key);
                            if (type !== 'point') {
                                selectElement(type, id, true);
                            }
                        });
                        startAnchorDrag(coords);
                    } else {
                        // Check curve click
                        const line = getLineAtCoords(coords, points, lines, appMode);
                        const circle = getCircleAtCoords(coords, points, circles, appMode);
                        const arc = getArcAtCoords(coords, points, arcs, appMode);
                        const curve = line || circle || arc;

                        if (curve) {
                            const type = line ? 'line' : (circle ? 'circle' : 'arc');
                            const connected = findConnectedPointsAndEntities([{ type, id: curve.id }], points, lines, circles, arcs, constraints);
                            
                            if (!isShift) setSelectedEntities([]);
                            connected.entities.forEach(key => {
                                const [t, i] = parseEntityKey(key);
                                if (t !== 'point') selectElement(t, i, true);
                            });
                            startAnchorDrag(coords);
                        } else {
                            // Marquee drag start
                            if (!isShift) clearSelection();
                            setDragMode('marquee');
                            setMarqueeBox({
                                x: coords.x,
                                y: coords.y,
                                width: 0,
                                height: 0,
                                startX: coords.x,
                                startY: coords.y
                            });
                        }
                    }
                }
            } else {
                // Sketch mode direct click and drag
                const clickedPt = getPointAtCoords(coords, points, appMode);
                const clickedLine = getLineAtCoords(coords, points, lines, appMode);
                const clickedCircle = getCircleAtCoords(coords, points, circles, appMode);
                const clickedArc = getArcAtCoords(coords, points, arcs, appMode);

                if (clickedPt) {
                    setDragMode('move-point');
                    activePointIdRef.current = clickedPt.id;
                    selectElement('point', clickedPt.id, isShift);
                    startCoordinateDrag(coords);
                } else if (clickedLine) {
                    setDragMode('move-line');
                    selectElement('line', clickedLine.id, isShift);
                    startCoordinateDrag(coords);
                } else if (clickedCircle) {
                    setDragMode('move-circle');
                    selectElement('circle', clickedCircle.id, isShift);
                    startCoordinateDrag(coords);
                } else if (clickedArc) {
                    setDragMode('move-arc');
                    selectElement('arc', clickedArc.id, isShift);
                    startCoordinateDrag(coords);
                } else {
                    // Marquee drag start
                    if (!isShift) clearSelection();
                    setDragMode('marquee');
                    setMarqueeBox({
                        x: coords.x,
                        y: coords.y,
                        width: 0,
                        height: 0,
                        startX: coords.x,
                        startY: coords.y
                    });
                }
            }
        }
    };

    const startCoordinateDrag = (coords) => {
        dragStartCoordsRef.current = coords;
        const cache = {};
        points.forEach(p => cache[p.id] = { x: p.x, y: p.y });
        pointDragStartPositionsRef.current = cache;
    };

    const startAnchorDrag = (coords) => {
        setDragMode('move-anchor');
        dragStartCoordsRef.current = coords;
        
        const cache = {};
        points.forEach(p => cache[p.id] = { x: p.x, y: p.y });
        pointDragStartPositionsRef.current = cache;

        const connected = findConnectedPointsAndEntities(selectedEntities, points, lines, circles, arcs, constraints);
        draggedPointsRef.current = connected.points;
    };

    const handleMouseMove = (e) => {
        const coords = getSvgCoords(e.clientX, e.clientY);
        setMouseCoords(coords);

        // 1. Viewport panning
        if (dragMode === 'pan' && isPanningRef.current) {
            const dx = e.clientX - panStartRef.current.x;
            const dy = e.clientY - panStartRef.current.y;
            if (viewportRef.current) {
                viewportRef.current.scrollLeft = scrollStartRef.current.x - dx;
                viewportRef.current.scrollTop = scrollStartRef.current.y - dy;
            }
            return;
        }

        // 1b. Dragging dimensions/labelOffsets
        if (dragMode === 'move-dimension' && activeDimensionIdRef.current) {
            const dx = coords.x - dragStartCoordsRef.current.x;
            const dy = coords.y - dragStartCoordsRef.current.y;

            const c = constraints.find(item => item.id === activeDimensionIdRef.current);
            if (c) {
                if (c.type === 'distance') {
                    const p1 = points.find(p => p.id === c.target1);
                    const p2 = points.find(p => p.id === c.target2);
                    if (p1 && p2) {
                        const len = Math.hypot(p2.x - p1.x, p2.y - p1.y);
                        if (len > 0) {
                            const nx = -(p2.y - p1.y) / len;
                            const ny = (p2.x - p1.x) / len;
                            const dOffset = dx * nx + dy * ny;
                            const newOffset = dimensionDragStartOffsetRef.current + dOffset;
                            setConstraints(prev => prev.map(item => item.id === c.id ? { ...item, labelOffset: newOffset } : item));
                        }
                    }
                } else if (c.type === 'radius') {
                    const circ = circles.find(circ => circ.id === c.target1);
                    const arc = arcs.find(a => a.id === c.target1);
                    let pc = null;
                    if (circ) {
                        pc = points.find(p => p.id === circ.pc);
                    } else if (arc) {
                        pc = points.find(p => p.id === arc.pCenter);
                    }
                    if (pc) {
                        const currentAngleRad = Math.atan2(coords.y - pc.y, coords.x - pc.x);
                        let currentAngleDeg = (currentAngleRad * 180) / Math.PI;
                        if (currentAngleDeg < 0) currentAngleDeg += 360;
                        setConstraints(prev => prev.map(item => item.id === c.id ? { ...item, labelOffset: currentAngleDeg } : item));
                    }
                }
            }
            return;
        }

        // 2. Marquee select rectangle bounding box
        if (dragMode === 'marquee' && marqueeBox) {
            const x = Math.min(marqueeBox.startX, coords.x);
            const y = Math.min(marqueeBox.startY, coords.y);
            const width = Math.abs(coords.x - marqueeBox.startX);
            const height = Math.abs(coords.y - marqueeBox.startY);
            setMarqueeBox(prev => ({ ...prev, x, y, width, height }));
            return;
        }

        // 3. Dynamic shape drawing preview overlays
        if (drawState !== 'idle') {
            updateDrawingPreview(coords);
            return;
        }

        // 4. Design Mode translation component rigid movements
        if (dragMode === 'move-anchor' && draggedPointsRef.current.length > 0) {
            const dx = coords.x - dragStartCoordsRef.current.x;
            const dy = coords.y - dragStartCoordsRef.current.y;

            setPoints(prev => {
                const next = prev.map(p => {
                    const isDragged = draggedPointsRef.current.some(dp => dp.id === p.id);
                    if (isDragged) {
                        return {
                            ...p,
                            x: pointDragStartPositionsRef.current[p.id].x + dx,
                            y: pointDragStartPositionsRef.current[p.id].y + dy
                        };
                    }
                    return p;
                });
                return next;
            });
            return;
        }

        // 5. Direct point coordinate move (updates constraints in real-time)
        if (dragMode === 'move-point' && activePointIdRef.current) {
            const dx = coords.x - dragStartCoordsRef.current.x;
            const dy = coords.y - dragStartCoordsRef.current.y;

            setPoints(prev => {
                let px = pointDragStartPositionsRef.current[activePointIdRef.current].x + dx;
                let py = pointDragStartPositionsRef.current[activePointIdRef.current].y + dy;

                if (snapToGrid) {
                    px = Math.round(px / gridSize) * gridSize;
                    py = Math.round(py / gridSize) * gridSize;
                }

                const next = prev.map(p => p.id === activePointIdRef.current ? { ...p, x: px, y: py } : p);
                
                // Solve constraints dynamically
                const lnsCopy = JSON.parse(JSON.stringify(lines));
                const circsCopy = JSON.parse(JSON.stringify(circles));
                const arcsCopy = JSON.parse(JSON.stringify(arcs));
                solveConstraints(next, lnsCopy, circsCopy, arcsCopy, constraints);
                return next;
            });
            return;
        }

        // 6. Direct line move (slides both points)
        if (dragMode === 'move-line') {
            const activeLineEnt = selectedEntities.find(e => e.type === 'line');
            if (activeLineEnt) {
                const line = lines.find(l => l.id === activeLineEnt.id);
                if (line) {
                    const dx = coords.x - dragStartCoordsRef.current.x;
                    const dy = coords.y - dragStartCoordsRef.current.y;

                    setPoints(prev => {
                        const next = prev.map(p => {
                            if ((p.id === line.p1 || p.id === line.p2) && !p.fixed) {
                                return {
                                    ...p,
                                    x: pointDragStartPositionsRef.current[p.id].x + dx,
                                    y: pointDragStartPositionsRef.current[p.id].y + dy
                                };
                            }
                            return p;
                        });
                        
                        const lnsCopy = JSON.parse(JSON.stringify(lines));
                        const circsCopy = JSON.parse(JSON.stringify(circles));
                        const arcsCopy = JSON.parse(JSON.stringify(arcs));
                        solveConstraints(next, lnsCopy, circsCopy, arcsCopy, constraints);
                        return next;
                    });
                }
            }
            return;
        }

        // 7. Direct circle move (slides center node)
        if (dragMode === 'move-circle') {
            const activeCircleEnt = selectedEntities.find(e => e.type === 'circle');
            if (activeCircleEnt) {
                const circle = circles.find(c => c.id === activeCircleEnt.id);
                if (circle) {
                    const dx = coords.x - dragStartCoordsRef.current.x;
                    const dy = coords.y - dragStartCoordsRef.current.y;

                    setPoints(prev => {
                        const next = prev.map(p => {
                            if (p.id === circle.pc && !p.fixed) {
                                return {
                                    ...p,
                                    x: pointDragStartPositionsRef.current[p.id].x + dx,
                                    y: pointDragStartPositionsRef.current[p.id].y + dy
                                };
                            }
                            return p;
                        });

                        const lnsCopy = JSON.parse(JSON.stringify(lines));
                        const circsCopy = JSON.parse(JSON.stringify(circles));
                        const arcsCopy = JSON.parse(JSON.stringify(arcs));
                        solveConstraints(next, lnsCopy, circsCopy, arcsCopy, constraints);
                        return next;
                    });
                }
            }
            return;
        }

        // 8. Direct arc move
        if (dragMode === 'move-arc') {
            const activeArcEnt = selectedEntities.find(e => e.type === 'arc');
            if (activeArcEnt) {
                const arc = arcs.find(a => a.id === activeArcEnt.id);
                if (arc) {
                    const dx = coords.x - dragStartCoordsRef.current.x;
                    const dy = coords.y - dragStartCoordsRef.current.y;

                    setPoints(prev => {
                        const next = prev.map(p => {
                            const isArcPt = [arc.pStart, arc.pEnd, arc.pCenter].includes(p.id);
                            if (isArcPt && !p.fixed) {
                                return {
                                    ...p,
                                    x: pointDragStartPositionsRef.current[p.id].x + dx,
                                    y: pointDragStartPositionsRef.current[p.id].y + dy
                                };
                            }
                            return p;
                        });

                        const lnsCopy = JSON.parse(JSON.stringify(lines));
                        const circsCopy = JSON.parse(JSON.stringify(circles));
                        const arcsCopy = JSON.parse(JSON.stringify(arcs));
                        solveConstraints(next, lnsCopy, circsCopy, arcsCopy, constraints);
                        return next;
                    });
                }
            }
            return;
        }
    };

    const handleMouseUp = () => {
        if (dragMode === 'pan') {
            setDragMode(null);
            isPanningRef.current = false;
            if (viewportRef.current) {
                viewportRef.current.style.cursor = spacePressedRef.current ? 'grab' : 'default';
            }
            return;
        }

        if (dragMode === 'move-dimension') {
            setDragMode(null);
            activeDimensionIdRef.current = null;
            pushState();
            return;
        }

        if (dragMode === 'marquee' && marqueeBox) {
            const { x, y, width, height } = marqueeBox;
            if (width > 4 && height > 4) {
                // Select elements inside marquee box bounds
                const selected = [];

                points.forEach(p => {
                    if (p.x >= x && p.x <= x+width && p.y >= y && p.y <= y+height) {
                        selected.push({ type: 'point', id: p.id, item: p });
                    }
                });

                lines.forEach(l => {
                    const p1 = points.find(p => p.id === l.p1);
                    const p2 = points.find(p => p.id === l.p2);
                    if (p1 && p2) {
                        if (p1.x >= x && p1.x <= x+width && p1.y >= y && p1.y <= y+height &&
                            p2.x >= x && p2.x <= x+width && p2.y >= y && p2.y <= y+height) {
                            selected.push({ type: 'line', id: l.id, item: l });
                        }
                    }
                });

                circles.forEach(c => {
                    const pc = points.find(p => p.id === c.pc);
                    if (pc) {
                        if (pc.x - c.r >= x && pc.x + c.r <= x+width && pc.y - c.r >= y && pc.y + c.r <= y+height) {
                            selected.push({ type: 'circle', id: c.id, item: c });
                        }
                    }
                });

                arcs.forEach(a => {
                    const pS = points.find(p => p.id === a.pStart);
                    const pE = points.find(p => p.id === a.pEnd);
                    if (pS && pE) {
                        if (pS.x >= x && pS.x <= x+width && pS.y >= y && pS.y <= y+height &&
                            pE.x >= x && pE.x <= x+width && pE.y >= y && pE.y <= y+height) {
                            selected.push({ type: 'arc', id: a.id, item: a });
                        }
                    }
                });

                setSelectedEntities(selected);
            }
            setDragMode(null);
            setMarqueeBox(null);
            return;
        }

        if (dragMode) {
            setDragMode(null);
            draggedPointsRef.current = [];
            
            // Recalculate constraints and save layout state
            const pts = JSON.parse(JSON.stringify(points));
            const lns = JSON.parse(JSON.stringify(lines));
            const circs = JSON.parse(JSON.stringify(circles));
            const ar = JSON.parse(JSON.stringify(arcs));
            solveConstraints(pts, lns, circs, ar, constraints);
            
            setPoints(pts);
            setLines(lns);
            setCircles(circs);
            setArcs(ar);
            pushState();
        }
    };

    // Constraint Application Clicks
    const handleConstraintModeMouseDown = (coords) => {
        const line = getLineAtCoords(coords, points, lines, appMode);
        const point = getPointAtCoords(coords, points, appMode);
        const circle = getCircleAtCoords(coords, points, circles, appMode);
        const arc = getArcAtCoords(coords, points, arcs, appMode);

        let applied = false;
        let nextConstraints = [...constraints];
        let nextPoints = [...points];

        if (activeConstraintType === 'horizontal-vertical') {
            if (line) {
                const p1 = points.find(p => p.id === line.p1);
                const p2 = points.find(p => p.id === line.p2);
                if (p1 && p2) {
                    const angle = Math.abs(Math.atan2(p2.y - p1.y, p2.x - p1.x) * (180/Math.PI));
                    const isHoriz = (angle <= 45 || angle >= 135);
                    
                    const candidate = {
                        type: isHoriz ? 'horizontal' : 'vertical',
                        target1: line.id
                    };
                    const validation = checkConstraintValidity(candidate, constraints, points, lines, circles, arcs);
                    if (!validation.valid) {
                        alert(`Cannot apply constraint: ${validation.reason}`);
                        return;
                    }

                    nextConstraints.push({
                        id: 'c_' + Math.random().toString(36).substr(2, 9),
                        ...candidate
                    });
                    applied = true;
                }
            }
        }
        else if (activeConstraintType === 'fix') {
            if (point) {
                nextPoints = nextPoints.map(pt => pt.id === point.id ? { ...pt, fixed: !pt.fixed } : pt);
                applied = true;
            }
        }
        else if (activeConstraintType === 'coincident') {
            if (point) {
                const pending = [...selectedEntities, { type: 'point', id: point.id }];
                if (pending.length === 2) {
                    if (pending[0].id !== pending[1].id) {
                        const candidate = {
                            type: 'coincident',
                            target1: pending[0].id,
                            target2: pending[1].id
                        };
                        const validation = checkConstraintValidity(candidate, constraints, points, lines, circles, arcs);
                        if (!validation.valid) {
                            alert(`Cannot apply constraint: ${validation.reason}`);
                            setSelectedEntities([]);
                            changeTool('select');
                            return;
                        }

                        nextConstraints.push({
                            id: 'c_' + Math.random().toString(36).substr(2, 9),
                            ...candidate
                        });
                        applied = true;
                    }
                    changeTool('select');
                } else {
                    setSelectedEntities(pending);
                }
            }
        }
        else if (activeConstraintType === 'concentric') {
            if (circle || arc) {
                const item = circle || arc;
                const type = circle ? 'circle' : 'arc';
                const pending = [...selectedEntities, { type, id: item.id }];
                if (pending.length === 2) {
                    if (pending[0].id !== pending[1].id) {
                        const candidate = {
                            type: 'concentric',
                            target1: pending[0].id,
                            target2: pending[1].id
                        };
                        const validation = checkConstraintValidity(candidate, constraints, points, lines, circles, arcs);
                        if (!validation.valid) {
                            alert(`Cannot apply constraint: ${validation.reason}`);
                            setSelectedEntities([]);
                            changeTool('select');
                            return;
                        }

                        nextConstraints.push({
                            id: 'c_' + Math.random().toString(36).substr(2, 9),
                            ...candidate
                        });
                        applied = true;
                    }
                    changeTool('select');
                } else {
                    setSelectedEntities(pending);
                }
            }
        }
        else if (activeConstraintType === 'parallel' || activeConstraintType === 'perpendicular') {
            if (line) {
                const pending = [...selectedEntities, { type: 'line', id: line.id }];
                if (pending.length === 2) {
                    if (pending[0].id !== pending[1].id) {
                        const candidate = {
                            type: activeConstraintType,
                            target1: pending[0].id,
                            target2: pending[1].id
                        };
                        const validation = checkConstraintValidity(candidate, constraints, points, lines, circles, arcs);
                        if (!validation.valid) {
                            alert(`Cannot apply constraint: ${validation.reason}`);
                            setSelectedEntities([]);
                            changeTool('select');
                            return;
                        }

                        nextConstraints.push({
                            id: 'c_' + Math.random().toString(36).substr(2, 9),
                            ...candidate
                        });
                        applied = true;
                    }
                    changeTool('select');
                } else {
                    setSelectedEntities(pending);
                }
            }
        }
        else if (activeConstraintType === 'equal') {
            const item = line || circle || arc;
            if (item) {
                const type = line ? 'line' : (circle ? 'circle' : 'arc');
                const pending = [...selectedEntities, { type, id: item.id }];
                if (pending.length === 2) {
                    if (pending[0].type === pending[1].type && pending[0].id !== pending[1].id) {
                        const candidate = {
                            type: 'equal',
                            target1: pending[0].id,
                            target2: pending[1].id
                        };
                        const validation = checkConstraintValidity(candidate, constraints, points, lines, circles, arcs);
                        if (!validation.valid) {
                            alert(`Cannot apply constraint: ${validation.reason}`);
                            setSelectedEntities([]);
                            changeTool('select');
                            return;
                        }

                        nextConstraints.push({
                            id: 'c_' + Math.random().toString(36).substr(2, 9),
                            ...candidate
                        });
                        applied = true;
                    }
                    changeTool('select');
                } else {
                    setSelectedEntities(pending);
                }
            }
        }

        if (applied) {
            pushState({
                projectName,
                points: nextPoints,
                lines,
                circles,
                arcs,
                constraints: nextConstraints
            });
            const pts = JSON.parse(JSON.stringify(nextPoints));
            const lns = JSON.parse(JSON.stringify(lines));
            const circs = JSON.parse(JSON.stringify(circles));
            const ar = JSON.parse(JSON.stringify(arcs));
            solveConstraints(pts, lns, circs, ar, nextConstraints);
            
            setPoints(pts);
            setConstraints(nextConstraints);
            changeTool('select');
        }
    };

    // Dimension Placements Clicks
    const handleDimensionModeMouseDown = (coords) => {
        const point = getPointAtCoords(coords, points, appMode);
        const line = getLineAtCoords(coords, points, lines, appMode);
        const circle = getCircleAtCoords(coords, points, circles, appMode);
        const arc = getArcAtCoords(coords, points, arcs, appMode);

        if (point) {
            const pending = [...selectedEntities, { type: 'point', id: point.id }];
            if (pending.length === 2) {
                const p1 = points.find(p => p.id === pending[0].id);
                const p2 = points.find(p => p.id === pending[1].id);
                if (p1 && p2 && p1.id !== p2.id) {
                    const currentDist = Math.round(Math.hypot(p2.x - p1.x, p2.y - p1.y));
                    promptDimension(coords, currentDist, (val) => {
                        const candidate = {
                            type: 'distance',
                            target1: p1.id,
                            target2: p2.id,
                            value: val,
                            isDimension: true
                        };
                        const validation = checkConstraintValidity(candidate, constraints, points, lines, circles, arcs);
                        if (!validation.valid) {
                            alert(`Cannot apply constraint: ${validation.reason}`);
                            return;
                        }

                        pushState();
                        setConstraints(prev => {
                            const next = [...prev, {
                                id: 'c_' + Math.random().toString(36).substr(2, 9),
                                ...candidate,
                                labelOffset: 35
                            }];
                            const ptsCopy = JSON.parse(JSON.stringify(points));
                            const lnsCopy = JSON.parse(JSON.stringify(lines));
                            const circsCopy = JSON.parse(JSON.stringify(circles));
                            const arcsCopy = JSON.parse(JSON.stringify(arcs));
                            solveConstraints(ptsCopy, lnsCopy, circsCopy, arcsCopy, next);
                            setPoints(ptsCopy);
                            return next;
                        });
                    });
                }
                changeTool('select');
            } else {
                setSelectedEntities(pending);
            }
        } else if (line) {
            const p1 = points.find(p => p.id === line.p1);
            const p2 = points.find(p => p.id === line.p2);
            if (p1 && p2) {
                const currentDist = Math.round(Math.hypot(p2.x - p1.x, p2.y - p1.y));
                promptDimension(coords, currentDist, (val) => {
                    const candidate = {
                        type: 'distance',
                        target1: p1.id,
                        target2: p2.id,
                        value: val,
                        isDimension: true
                    };
                    const validation = checkConstraintValidity(candidate, constraints, points, lines, circles, arcs);
                    if (!validation.valid) {
                        alert(`Cannot apply constraint: ${validation.reason}`);
                        return;
                    }

                    pushState();
                    setConstraints(prev => {
                        const next = [...prev, {
                            id: 'c_' + Math.random().toString(36).substr(2, 9),
                            ...candidate,
                            labelOffset: -35
                        }];
                        const ptsCopy = JSON.parse(JSON.stringify(points));
                        const lnsCopy = JSON.parse(JSON.stringify(lines));
                        const circsCopy = JSON.parse(JSON.stringify(circles));
                        const arcsCopy = JSON.parse(JSON.stringify(arcs));
                        solveConstraints(ptsCopy, lnsCopy, circsCopy, arcsCopy, next);
                        setPoints(ptsCopy);
                        return next;
                    });
                });
            }
            changeTool('select');
        } else if (circle) {
            promptDimension(coords, circle.r, (val) => {
                const candidate = {
                    type: 'radius',
                    target1: circle.id,
                    value: val,
                    isDimension: true
                };
                const validation = checkConstraintValidity(candidate, constraints, points, lines, circles, arcs);
                if (!validation.valid) {
                    alert(`Cannot apply constraint: ${validation.reason}`);
                    return;
                }

                pushState();
                setConstraints(prev => {
                    const next = [...prev, {
                        id: 'c_' + Math.random().toString(36).substr(2, 9),
                        ...candidate,
                        labelOffset: 45
                    }];
                    const ptsCopy = JSON.parse(JSON.stringify(points));
                    const lnsCopy = JSON.parse(JSON.stringify(lines));
                    const circsCopy = JSON.parse(JSON.stringify(circles));
                    const arcsCopy = JSON.parse(JSON.stringify(arcs));
                    solveConstraints(ptsCopy, lnsCopy, circsCopy, arcsCopy, next);
                    setPoints(ptsCopy);
                    return next;
                });
            });
            changeTool('select');
        } else if (arc) {
            const pS = points.find(p => p.id === arc.pStart);
            const pC = points.find(p => p.id === arc.pCenter);
            if (pS && pC) {
                const currentR = Math.round(Math.hypot(pS.x - pC.x, pS.y - pC.y));
                promptDimension(coords, currentR, (val) => {
                    const candidate = {
                        type: 'radius',
                        target1: arc.id,
                        value: val,
                        isDimension: true
                    };
                    const validation = checkConstraintValidity(candidate, constraints, points, lines, circles, arcs);
                    if (!validation.valid) {
                        alert(`Cannot apply constraint: ${validation.reason}`);
                        return;
                    }

                    pushState();
                    setConstraints(prev => {
                        const next = [...prev, {
                            id: 'c_' + Math.random().toString(36).substr(2, 9),
                            ...candidate,
                            labelOffset: 45
                        }];
                        const ptsCopy = JSON.parse(JSON.stringify(points));
                        const lnsCopy = JSON.parse(JSON.stringify(lines));
                        const circsCopy = JSON.parse(JSON.stringify(circles));
                        const arcsCopy = JSON.parse(JSON.stringify(arcs));
                        solveConstraints(ptsCopy, lnsCopy, circsCopy, arcsCopy, next);
                        setPoints(ptsCopy);
                        return next;
                    });
                });
            }
            changeTool('select');
        }
    };

    // Shape Color Bucket Fill Click
    const handleFillModeMouseDown = (coords) => {
        console.log("Fill Tool Click coords:", coords);
        const comp = getComponentAtCoords(coords, points, lines, circles, arcs);
        console.log("Matched component:", comp);
        if (comp) {
            pushState();
            
            // Paint all curves inside component with current selected colors
            const componentLineIds = comp.entities.filter(k => k.startsWith('line_')).map(k => parseEntityKey(k)[1]);
            const componentCircleIds = comp.entities.filter(k => k.startsWith('circle_')).map(k => parseEntityKey(k)[1]);
            const componentArcIds = comp.entities.filter(k => k.startsWith('arc_')).map(k => parseEntityKey(k)[1]);

            console.log("Fills components updated:", { componentLineIds, componentCircleIds, componentArcIds });

            setLines(prev => prev.map(l => componentLineIds.includes(l.id) ? { ...l, fillColor: currentFillColor, fillOpacity: currentFillOpacity } : l));
            setCircles(prev => prev.map(c => componentCircleIds.includes(c.id) ? { ...c, fillColor: currentFillColor, fillOpacity: currentFillOpacity } : c));
            setArcs(prev => prev.map(a => componentArcIds.includes(a.id) ? { ...a, fillColor: currentFillColor, fillOpacity: currentFillOpacity } : a));
        } else {
            alert("Error: Shape not closed!");
        }
        // Do not change tool back to select, keep fill tool active
    };

    // Basic Drawing Event clicks
    const handleDrawingToolMouseDown = (snapped) => {
        // A. LINE DRAWING TOOL
        if (currentTool === 'line') {
            if (drawState === 'idle') {
                pushState();
                let pStart;
                if (snapped.snappedEntity && snapped.snappedEntity.type === 'point') {
                    pStart = points.find(p => p.id === snapped.snappedEntity.id);
                } else {
                    pStart = { id: 'p_' + Math.random().toString(36).substr(2, 9), x: snapped.x, y: snapped.y, fixed: false };
                    setPoints(prev => [...prev, pStart]);
                }
                activePointIdRef.current = pStart.id;
                setDrawState('drawing-line');
                setDrawStartCoords({ x: pStart.x, y: pStart.y });
            } else if (drawState === 'drawing-line') {
                let pEnd;
                const exists = snapped.snappedEntity && snapped.snappedEntity.type === 'point';
                if (exists) {
                    pEnd = points.find(p => p.id === snapped.snappedEntity.id);
                } else {
                    pEnd = { id: 'p_' + Math.random().toString(36).substr(2, 9), x: snapped.x, y: snapped.y, fixed: false };
                    setPoints(prev => [...prev, pEnd]);
                }

                const newLine = { id: 'l_' + Math.random().toString(36).substr(2, 9), p1: activePointIdRef.current, p2: pEnd.id };
                setLines(prev => [...prev, newLine]);
                
                activePointIdRef.current = pEnd.id;
                setDrawStartCoords({ x: pEnd.x, y: pEnd.y });
                pushState();
            }
        }

        // B. RECTANGLE DRAWING TOOL (Creates 4 lines + H/V constraints)
        else if (currentTool === 'rect') {
            if (drawState === 'idle') {
                setDrawState('drawing-rect');
                setDrawStartCoords({ x: snapped.x, y: snapped.y });
            } else if (drawState === 'drawing-rect') {
                const x1 = drawStartCoords.x;
                const y1 = drawStartCoords.y;
                const x2 = snapped.x;
                const y2 = snapped.y;

                if (Math.abs(x2 - x1) > 5 && Math.abs(y2 - y1) > 5) {
                    pushState();
                    const pa = { id: 'p_' + Math.random().toString(36).substr(2, 9), x: x1, y: y1, fixed: false };
                    const pb = { id: 'p_' + Math.random().toString(36).substr(2, 9), x: x2, y: y1, fixed: false };
                    const pc = { id: 'p_' + Math.random().toString(36).substr(2, 9), x: x2, y: y2, fixed: false };
                    const pd = { id: 'p_' + Math.random().toString(36).substr(2, 9), x: x1, y: y2, fixed: false };
                    setPoints(prev => [...prev, pa, pb, pc, pd]);

                    const l1 = { id: 'l_' + Math.random().toString(36).substr(2, 9), p1: pa.id, p2: pb.id };
                    const l2 = { id: 'l_' + Math.random().toString(36).substr(2, 9), p1: pb.id, p2: pc.id };
                    const l3 = { id: 'l_' + Math.random().toString(36).substr(2, 9), p1: pc.id, p2: pd.id };
                    const l4 = { id: 'l_' + Math.random().toString(36).substr(2, 9), p1: pd.id, p2: pa.id };
                    setLines(prev => [...prev, l1, l2, l3, l4]);

                    setConstraints(prev => [
                        ...prev,
                        { id: 'c_' + Math.random().toString(36).substr(2, 9), type: 'horizontal', target1: l1.id },
                        { id: 'c_' + Math.random().toString(36).substr(2, 9), type: 'vertical', target1: l2.id },
                        { id: 'c_' + Math.random().toString(36).substr(2, 9), type: 'horizontal', target1: l3.id },
                        { id: 'c_' + Math.random().toString(36).substr(2, 9), type: 'vertical', target1: l4.id }
                    ]);
                }
                setDrawState('idle');
                setPreviewGeo(null);
                changeTool('select');
            }
        }

        // C. CIRCLE DRAWING TOOL
        else if (currentTool === 'circle') {
            if (drawState === 'idle') {
                pushState();
                let pCenter;
                if (snapped.snappedEntity && snapped.snappedEntity.type === 'point') {
                    pCenter = points.find(p => p.id === snapped.snappedEntity.id);
                } else {
                    pCenter = { id: 'p_' + Math.random().toString(36).substr(2, 9), x: snapped.x, y: snapped.y, fixed: false };
                    setPoints(prev => [...prev, pCenter]);
                }
                activePointIdRef.current = pCenter.id;
                setDrawState('drawing-circle');
                setDrawStartCoords({ x: pCenter.x, y: pCenter.y });
            } else if (drawState === 'drawing-circle') {
                const dx = snapped.x - drawStartCoords.x;
                const dy = snapped.y - drawStartCoords.y;
                const r = Math.max(5, Math.hypot(dx, dy));

                const newCirc = { id: 'c_' + Math.random().toString(36).substr(2, 9), pc: activePointIdRef.current, r: Math.round(r) };
                setCircles(prev => [...prev, newCirc]);

                setDrawState('idle');
                setPreviewGeo(null);
                changeTool('select');
                pushState();
            }
        }

        // D. 3-POINT ARC DRAWING TOOL
        else if (currentTool === 'arc') {
            if (drawState === 'idle') {
                pushState();
                let pStart;
                if (snapped.snappedEntity && snapped.snappedEntity.type === 'point') {
                    pStart = points.find(p => p.id === snapped.snappedEntity.id);
                } else {
                    pStart = { id: 'p_' + Math.random().toString(36).substr(2, 9), x: snapped.x, y: snapped.y, fixed: false };
                    setPoints(prev => [...prev, pStart]);
                }
                arcStartPointIdRef.current = pStart.id;
                setDrawState('drawing-arc-1');
                setDrawStartCoords({ x: pStart.x, y: pStart.y });
            } else if (drawState === 'drawing-arc-1') {
                let pEnd;
                if (snapped.snappedEntity && snapped.snappedEntity.type === 'point') {
                    pEnd = points.find(p => p.id === snapped.snappedEntity.id);
                } else {
                    pEnd = { id: 'p_' + Math.random().toString(36).substr(2, 9), x: snapped.x, y: snapped.y, fixed: false };
                    setPoints(prev => [...prev, pEnd]);
                }
                arcEndPointIdRef.current = pEnd.id;
                setDrawState('drawing-arc-2');
            } else if (drawState === 'drawing-arc-2') {
                const pStartPt = points.find(p => p.id === arcStartPointIdRef.current);
                const pEndPt = points.find(p => p.id === arcEndPointIdRef.current);
                if (pStartPt && pEndPt) {
                    const circ = getCircleFromThreePoints(pStartPt, snapped, pEndPt);
                    if (circ) {
                        pushState();
                        const pCenterPt = { id: 'p_' + Math.random().toString(36).substr(2, 9), x: circ.cx, y: circ.cy, fixed: false };
                        setPoints(prev => [...prev, pCenterPt]);

                        const val = (snapped.x - pStartPt.x) * (pEndPt.y - snapped.y) - (snapped.y - pStartPt.y) * (pEndPt.x - snapped.x);
                        const sweepFlag = val < 0 ? 1 : 0;

                        let a1 = Math.atan2(pStartPt.y - circ.cy, pStartPt.x - circ.cx);
                        let am = Math.atan2(snapped.y - circ.cy, snapped.x - circ.cx);
                        let a2 = Math.atan2(pEndPt.y - circ.cy, pEndPt.x - circ.cx);
                        if (a1 < 0) a1 += 2 * Math.PI;
                        if (am < 0) am += 2 * Math.PI;
                        if (a2 < 0) a2 += 2 * Math.PI;

                        let diff = 0;
                        if (sweepFlag === 1) {
                            let angle12 = a2 - a1;
                            if (angle12 < 0) angle12 += 2 * Math.PI;
                            diff = angle12;
                        } else {
                            let angle12 = a1 - a2;
                            if (angle12 < 0) angle12 += 2 * Math.PI;
                            diff = angle12;
                        }
                        const largeArcFlag = diff > Math.PI ? 1 : 0;

                        const newArc = {
                            id: 'a_' + Math.random().toString(36).substr(2, 9),
                            pStart: pStartPt.id,
                            pEnd: pEndPt.id,
                            pCenter: pCenterPt.id,
                            largeArcFlag: largeArcFlag,
                            sweepFlag: sweepFlag
                        };
                        setArcs(prev => [...prev, newArc]);
                    }
                }
                setDrawState('idle');
                setPreviewGeo(null);
                changeTool('select');
            }
        }
    };

    // Draw dynamic overlay previews on mouse movements
    const updateDrawingPreview = (coords) => {
        const snapped = snapUtil(coords, points, snapToGrid, gridSize, snapRadius, [activePointIdRef.current]);

        if (drawState === 'drawing-line') {
            setPreviewGeo(
                <line 
                    x1={drawStartCoords.x} 
                    y1={drawStartCoords.y} 
                    x2={snapped.x} 
                    y2={snapped.y} 
                    className="cad-drag-preview" 
                />
            );
        }
        else if (drawState === 'drawing-arc-1') {
            setPreviewGeo(
                <line 
                    x1={drawStartCoords.x} 
                    y1={drawStartCoords.y} 
                    x2={snapped.x} 
                    y2={snapped.y} 
                    className="cad-drag-preview" 
                />
            );
        }
        else if (drawState === 'drawing-arc-2') {
            const pStartPt = points.find(p => p.id === arcStartPointIdRef.current);
            const pEndPt = points.find(p => p.id === arcEndPointIdRef.current);
            if (pStartPt && pEndPt) {
                const circ = getCircleFromThreePoints(pStartPt, snapped, pEndPt);
                if (circ) {
                    const val = (snapped.x - pStartPt.x) * (pEndPt.y - snapped.y) - (snapped.y - pStartPt.y) * (pEndPt.x - snapped.x);
                    const sweepFlag = val < 0 ? 1 : 0;

                    let a1 = Math.atan2(pStartPt.y - circ.cy, pStartPt.x - circ.cx);
                    let am = Math.atan2(snapped.y - circ.cy, snapped.x - circ.cx);
                    let a2 = Math.atan2(pEndPt.y - circ.cy, pEndPt.x - circ.cx);
                    if (a1 < 0) a1 += 2 * Math.PI;
                    if (am < 0) am += 2 * Math.PI;
                    if (a2 < 0) a2 += 2 * Math.PI;

                    let diff = 0;
                    if (sweepFlag === 1) {
                        let angle12 = a2 - a1;
                        if (angle12 < 0) angle12 += 2 * Math.PI;
                        diff = angle12;
                    } else {
                        let angle12 = a1 - a2;
                        if (angle12 < 0) angle12 += 2 * Math.PI;
                        diff = angle12;
                    }
                    const largeArcFlag = diff > Math.PI ? 1 : 0;

                    const d = `M ${pStartPt.x} ${pStartPt.y} A ${circ.r} ${circ.r} 0 ${largeArcFlag} ${sweepFlag} ${pEndPt.x} ${pEndPt.y}`;
                    setPreviewGeo(
                        <g>
                            <path d={d} className="cad-drag-preview fill-none" />
                            <circle cx={circ.cx} cy={circ.cy} r="3" fill="#f39c12" />
                        </g>
                    );
                }
            }
        }
        else if (drawState === 'drawing-rect') {
            const x = Math.min(drawStartCoords.x, snapped.x);
            const y = Math.min(drawStartCoords.y, snapped.y);
            const width = Math.abs(snapped.x - drawStartCoords.x);
            const height = Math.abs(snapped.y - drawStartCoords.y);
            setPreviewGeo(
                <rect x={x} y={y} width={width} height={height} className="cad-drag-preview" />
            );
        }
        else if (drawState === 'drawing-circle') {
            const r = Math.hypot(snapped.x - drawStartCoords.x, snapped.y - drawStartCoords.y);
            setPreviewGeo(
                <g>
                    <circle cx={drawStartCoords.x} cy={drawStartCoords.y} r={r} className="cad-drag-preview-circle" />
                    <line x1={drawStartCoords.x} y1={drawStartCoords.y} x2={snapped.x} y2={snapped.y} stroke="#f39c12" strokeDasharray="2,2" />
                </g>
            );
        }
    };

    // RENDERING HELPERS
    // Generate closed component path coordinates (filled vector shapes)
    const renderFills = () => {
        const components = allComponents;

        // 1. Gather all line/arc boundary segments in this component using clustered coordinates
        const compEdges = (comp) => {
            const edges = [];
            comp.entities.forEach(key => {
                const [type, id] = parseEntityKey(key);
                if (type === 'line') {
                    const l = lines.find(line => line.id === id);
                    if (l) edges.push({ type: 'line', id: l.id, p1: l.p1, p2: l.p2, item: l });
                } else if (type === 'arc') {
                    const a = arcs.find(arc => arc.id === id);
                    if (a) edges.push({ type: 'arc', id: a.id, p1: a.pStart, p2: a.pEnd, item: a });
                }
            });
            return edges;
        };

        return components.map((comp, idx) => {
            // Check if circle only component
            const isCircleOnly = comp.entities.length === 1 && comp.entities[0].startsWith('circle_');
            
            let fill = 'none';
            let opacity = '0';
            for (const key of comp.entities) {
                const [type, id] = parseEntityKey(key);
                let item = null;
                if (type === 'line') item = lines.find(l => l.id === id);
                else if (type === 'circle') item = circles.find(c => c.id === id);
                else if (type === 'arc') item = arcs.find(a => a.id === id);

                if (item && item.fillColor) {
                    fill = item.fillColor;
                    opacity = (item.fillOpacity !== undefined ? item.fillOpacity : 1).toString();
                    break;
                }
            }

            const isInteractive = currentTool === 'select' || currentTool === 'fill';
            const pointerEvents = isInteractive ? 'auto' : 'none';

            let fillValue = fill;
            let opacValue = opacity;

            if (appMode !== 'design') {
                fillValue = fill !== 'none' ? fill : 'rgba(255,255,255,0.015)';
                opacValue = fill !== 'none' ? (parseFloat(opacity) * 0.3).toString() : '0.015';
            } else {
                if (fill === 'none') {
                    fillValue = 'rgba(255,255,255,0.001)';
                    opacValue = '1';
                }
            }

            if (isCircleOnly) {
                const cId = parseEntityKey(comp.entities[0])[1];
                const c = circles.find(circ => circ.id === cId);
                const pc = c ? points.find(p => p.id === c.pc) : null;
                if (pc && c) {
                    return (
                        <circle 
                            key={`fill-c-${idx}`} 
                            cx={pc.x} 
                            cy={pc.y} 
                            r={c.r} 
                            fill={fillValue} 
                            fillOpacity={opacValue} 
                            stroke="none" 
                            pointerEvents={pointerEvents}
                            className={isInteractive ? "cursor-pointer" : ""}
                            onMouseEnter={() => setHoveredComponentEntities(comp.entities)}
                            onMouseLeave={() => setHoveredComponentEntities(null)}
                        />
                    );
                }
            }

            const uniqueEdges = compEdges(comp);
            if (uniqueEdges.length === 0) return null;

            // Build coordinate values of the loops
            const uniquePtIds = new Set();
            uniqueEdges.forEach(e => { uniquePtIds.add(e.p1); uniquePtIds.add(e.p2); });

            const clusters = [];
            const ptToCluster = {};

            uniquePtIds.forEach(ptId => {
                const pt = points.find(p => p.id === ptId);
                if (!pt) return;
                
                let clusterIdx = clusters.findIndex(c => Math.hypot(c.x - pt.x, c.y - pt.y) < 8.0);
                if (clusterIdx === -1) {
                    clusters.push({ x: pt.x, y: pt.y });
                    clusterIdx = clusters.length - 1;
                }
                ptToCluster[ptId] = clusterIdx;
            });

            const mappedEdges = uniqueEdges.map(e => ({
                ...e,
                c1: ptToCluster[e.p1],
                c2: ptToCluster[e.p2]
            }));

            const clusterDegrees = {};
            mappedEdges.forEach(e => {
                if (e.c1 !== undefined) clusterDegrees[e.c1] = (clusterDegrees[e.c1] || 0) + 1;
                if (e.c2 !== undefined) clusterDegrees[e.c2] = (clusterDegrees[e.c2] || 0) + 1;
            });

            const loopEdges = mappedEdges.filter(e => 
                e.c1 !== undefined && e.c2 !== undefined && 
                clusterDegrees[e.c1] >= 2 && clusterDegrees[e.c2] >= 2
            );

            if (loopEdges.length < 2) return null;

            const visitedEdges = new Set();
            let d = '';

            let startCluster = loopEdges[0].c1;
            let currCluster = startCluster;
            const startCoord = clusters[startCluster];
            if (!startCoord) return null;

            d += `M ${startCoord.x} ${startCoord.y}`;

            let pathClosed = false;
            for (let step = 0; step < loopEdges.length; step++) {
                const edge = loopEdges.find(e => !visitedEdges.has(e.id) && (e.c1 === currCluster || e.c2 === currCluster));
                if (!edge) break;

                visitedEdges.add(edge.id);
                const nextCluster = edge.c1 === currCluster ? edge.c2 : edge.c1;
                const nextCoord = clusters[nextCluster];
                if (!nextCoord) break;

                if (edge.type === 'line') {
                    d += ` L ${nextCoord.x} ${nextCoord.y}`;
                } else if (edge.type === 'arc') {
                    const a = edge.item;
                    const pS = points.find(p => p.id === a.pStart);
                    const pC = points.find(p => p.id === a.pCenter);
                    if (pS && pC) {
                        const r = Math.hypot(pS.x - pC.x, pS.y - pC.y);
                        const isBackward = currCluster === edge.c2;
                        const sweep = isBackward ? (1 - a.sweepFlag) : a.sweepFlag;
                        d += ` A ${r} ${r} 0 ${a.largeArcFlag} ${sweep} ${nextCoord.x} ${nextCoord.y}`;
                    }
                }

                currCluster = nextCluster;
                if (currCluster === startCluster) {
                    d += ' Z';
                    pathClosed = true;
                    break;
                }
            }

            if (!pathClosed) return null;

            return (
                <path 
                    key={`fill-path-${idx}`} 
                    d={d} 
                    fill={fillValue} 
                    fillOpacity={opacValue} 
                    stroke="none" 
                    pointerEvents={pointerEvents}
                    className={isInteractive ? "cursor-pointer" : ""}
                    onMouseEnter={() => setHoveredComponentEntities(comp.entities)}
                    onMouseLeave={() => setHoveredComponentEntities(null)}
                />
            );
        });
    };

    // Render Dimension vectors (rulers, radii indicators)
    const renderDimensionGraphics = (c, idx) => {
        if (c.type === 'distance') {
            const p1 = points.find(p => p.id === c.target1);
            const p2 = points.find(p => p.id === c.target2);
            if (!p1 || !p2) return null;

            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const len = Math.hypot(dx, dy);
            if (len === 0) return null;

            const nx = -dy / len;
            const ny = dx / len;
            const offset = c.labelOffset || 30;

            const d1x = p1.x + nx * offset;
            const d1y = p1.y + ny * offset;
            const d2x = p2.x + nx * offset;
            const d2y = p2.y + ny * offset;

            const mx = (d1x + d2x) / 2;
            const my = (d1y + d2y) / 2;

            const handleDblClick = (e) => {
                e.stopPropagation();
                promptDimension({ x: mx, y: my }, c.value, (newVal) => {
                    setConstraints(prev => prev.map(item => item.id === c.id ? { ...item, value: newVal } : item));
                    // Solve Constraints immediately
                    setTimeout(solveConstraints, 20);
                    pushState();
                });
            };

            const handleMouseDownDim = (e) => {
                e.stopPropagation();
                activeDimensionIdRef.current = c.id;
                dimensionDragStartOffsetRef.current = c.labelOffset !== undefined ? c.labelOffset : 30;
                setDragMode('move-dimension');
                dragStartCoordsRef.current = getSvgCoords(e.clientX, e.clientY);
            };

            return (
                <g key={`dim-${idx}`} className="dimension-item select-none pointer-events-none">
                    {/* Extension lines */}
                    <line x1={p1.x} y1={p1.y} x2={d1x + nx * (offset > 0 ? 5 : -5)} y2={d1y + ny * (offset > 0 ? 5 : -5)} className="dimension-extension" />
                    <line x1={p2.x} y1={p2.y} x2={d2x + nx * (offset > 0 ? 5 : -5)} y2={d2y + ny * (offset > 0 ? 5 : -5)} className="dimension-extension" />
                    
                    {/* Ruler connector line */}
                    <line x1={d1x} y1={d1y} x2={d2x} y2={d2y} className="dimension-line" />
                    
                    {/* Floating dimension text value */}
                    <g 
                        className="dimension-text-group pointer-events-auto cursor-grab active:cursor-grabbing" 
                        onMouseDown={handleMouseDownDim}
                        onDoubleClick={handleDblClick}
                    >
                        <rect x={mx - 22} y={my - 8} width="44" height="16" className="dimension-bg-rect" />
                        <text x={mx} y={my} className="dimension-text">{c.value}mm</text>
                    </g>
                </g>
            );
        }
        else if (c.type === 'radius') {
            const circ = circles.find(circ => circ.id === c.target1);
            const arc = arcs.find(a => a.id === c.target1);
            let pc = null;
            let r = 0;
            if (circ) {
                pc = points.find(p => p.id === circ.pc);
                r = circ.r;
            } else if (arc) {
                pc = points.find(p => p.id === arc.pCenter);
                const pS = points.find(p => p.id === arc.pStart);
                r = pc && pS ? Math.hypot(pS.x - pc.x, pS.y - pc.y) : 0;
            }
            if (!pc) return null;

            const offset = c.labelOffset || 45;
            const rad = (offset * Math.PI) / 180;

            const lx = pc.x + (r + 20) * Math.cos(rad);
            const ly = pc.y + (r + 20) * Math.sin(rad);

            const handleDblClick = (e) => {
                e.stopPropagation();
                promptDimension({ x: lx, y: ly }, c.value, (newVal) => {
                    setConstraints(prev => prev.map(item => item.id === c.id ? { ...item, value: newVal } : item));
                    setTimeout(solveConstraints, 20);
                    pushState();
                });
            };

            const handleMouseDownDim = (e) => {
                e.stopPropagation();
                activeDimensionIdRef.current = c.id;
                dimensionDragStartOffsetRef.current = c.labelOffset !== undefined ? c.labelOffset : 45;
                setDragMode('move-dimension');
                dragStartCoordsRef.current = getSvgCoords(e.clientX, e.clientY);
            };

            return (
                <g key={`dim-r-${idx}`} className="dimension-item select-none pointer-events-none">
                    <line x1={pc.x} y1={pc.y} x2={lx} y2={ly} className="dimension-line" />
                    <circle cx={pc.x} cy={pc.y} r="2" fill="#f39c12" />
                    
                    <g 
                        className="dimension-text-group pointer-events-auto cursor-grab active:cursor-grabbing" 
                        onMouseDown={handleMouseDownDim}
                        onDoubleClick={handleDblClick}
                    >
                        <rect x={lx - 20} y={ly - 8} width="40" height="16" className="dimension-bg-rect" />
                        <text x={lx} y={ly} className="dimension-text">{circ ? `Ø${c.value * 2}` : `R${c.value}`}</text>
                    </g>
                </g>
            );
        }
        return null;
    };

    // Render visual constraint icons (H, V, conc, =, lock padlock)
    const renderConstraintGlyphs = (c, idx) => {
        let symbol = '';
        let x = 0, y = 0;

        if (c.type === 'horizontal' || c.type === 'vertical') {
            const line = lines.find(l => l.id === c.target1);
            if (!line) return null;
            const p1 = points.find(p => p.id === line.p1);
            const p2 = points.find(p => p.id === line.p2);
            if (!p1 || !p2) return null;

            x = (p1.x + p2.x) / 2;
            y = (p1.y + p2.y) / 2 - 12;
            symbol = c.type === 'horizontal' ? 'H' : 'V';
        }
        else if (c.type === 'coincident') {
            const p = points.find(pt => pt.id === c.target1);
            if (!p) return null;
            x = p.x + 8;
            y = p.y - 8;
            symbol = '•';
        }
        else if (c.type === 'concentric') {
            const circ = circles.find(circ => circ.id === c.target1);
            const arc = arcs.find(a => a.id === c.target1);
            let pc = null;
            if (circ) pc = points.find(p => p.id === circ.pc);
            else if (arc) pc = points.find(p => p.id === arc.pCenter);
            if (!pc) return null;
            x = pc.x - 12;
            y = pc.y - 12;
            symbol = '◎';
        }
        else if (c.type === 'parallel') {
            const line = lines.find(l => l.id === c.target1);
            if (!line) return null;
            const p1 = points.find(p => p.id === line.p1);
            const p2 = points.find(p => p.id === line.p2);
            if (!p1 || !p2) return null;

            x = (p1.x + p2.x) / 2 - 10;
            y = (p1.y + p2.y) / 2 - 14;
            symbol = '//';
        }
        else if (c.type === 'perpendicular') {
            const line = lines.find(l => l.id === c.target1);
            if (!line) return null;
            const p1 = points.find(p => p.id === line.p1);
            const p2 = points.find(p => p.id === line.p2);
            if (!p1 || !p2) return null;

            x = (p1.x + p2.x) / 2 + 10;
            y = (p1.y + p2.y) / 2 - 14;
            symbol = '⊥';
        }
        else if (c.type === 'equal') {
            const line = lines.find(l => l.id === c.target1);
            const circ = circles.find(c_ => c_.id === c.target1);
            const arc = arcs.find(a_ => a_.id === c.target1);
            if (line) {
                const p1 = points.find(p => p.id === line.p1);
                const p2 = points.find(p => p.id === line.p2);
                if (p1 && p2) {
                    x = (p1.x + p2.x) / 2 + 12;
                    y = (p1.y + p2.y) / 2 - 12;
                    symbol = '=';
                }
            } else if (circ) {
                const pc = points.find(p => p.id === circ.pc);
                if (pc) {
                    x = pc.x + circ.r * 0.7;
                    y = pc.y - circ.r * 0.7;
                    symbol = '=';
                }
            } else if (arc) {
                const pc = points.find(p => p.id === arc.pCenter);
                const pS = points.find(p => p.id === arc.pStart);
                if (pc && pS) {
                    const r = Math.hypot(pS.x - pc.x, pS.y - pc.y);
                    x = pc.x + r * 0.7;
                    y = pc.y - r * 0.7;
                    symbol = '=';
                }
            }
        }

        if (symbol === '') return null;

        return (
            <g 
                key={`glyph-${idx}`} 
                className="constraint-glyph-group select-none"
                onClick={(e) => {
                    e.stopPropagation();
                    selectElement('constraint', c.id);
                }}
            >
                <rect x={x - 6} y={y - 6} width="12" height="12" className="constraint-glyph-bg" />
                <text x={x} y={y} className="constraint-glyph-text">{symbol}</text>
            </g>
        );
    };



    return (
        <div className="flex-1 bg-[#0f1115] relative overflow-hidden flex flex-col p-4 select-none">
            {/* Viewport Box Container */}
            <div 
                ref={viewportRef}
                onWheel={handleWheel}
                className="flex-1 bg-bg-viewport border border-border-highlight rounded-lg shadow-2xl relative overflow-auto flex select-none"
            >
                {/* Engineering Draft Sheet grid lines layer */}
                <div className={`grid-layer ${gridVisible ? '' : 'hide'}`} />
                
                {/* Scalable inner wrapper container */}
                <div 
                    ref={wrapperRef}
                    className="relative bg-bg-viewport z-10 origin-top-left overflow-visible m-auto"
                    onMouseDown={handleMouseDown}
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUp}
                >
                    <svg 
                        id="svg-canvas" 
                        ref={svgRef}
                        viewBox="0 0 800 600" 
                        width="100%" 
                        height="100%"
                        className="block relative select-none"
                    >
                        {/* Fills layer (closes vector paths paints) */}
                        <g id="fills-layer">{renderFills()}</g>

                        {/* Lines Group */}
                        <g id="lines-group">
                            {lines.map((l, idx) => {
                                const p1 = points.find(p => p.id === l.p1);
                                const p2 = points.find(p => p.id === l.p2);
                                if (!p1 || !p2) return null;

                                const isConstrained = constraints.some(c => c.target1 === l.id || c.target2 === l.id);
                                const isSelected = selectedEntities.some(e => e.type === 'line' && e.id === l.id);
                                const isHovered = hoveredComponentEntities && hoveredComponentEntities.includes('line_' + l.id);
                                const isFilled = filledEntityKeys.has('line_' + l.id);

                                const strokeWidthVal = isSelected || isHovered 
                                    ? (l.strokeWidth !== undefined ? l.strokeWidth + 1.0 : 3.0)
                                    : (l.strokeWidth !== undefined ? l.strokeWidth : 2.0);

                                const strokeColorVal = isSelected 
                                    ? '#f39c12' 
                                    : (isHovered 
                                        ? '#00b0ff' 
                                        : (isFilled 
                                            ? 'transparent' 
                                            : (appMode === 'design' ? (l.strokeColor || '#ffffff') : (isConstrained ? '#e2e8f0' : '#00b0ff'))));

                                const isInteractive = currentTool === 'select' || currentTool === 'fill';

                                return (
                                    <line
                                        key={l.id}
                                        x1={p1.x}
                                        y1={p1.y}
                                        x2={p2.x}
                                        y2={p2.y}
                                        className={`cad-line ${isConstrained ? 'fully-constrained' : ''} ${isSelected ? 'selected' : ''} ${isHovered ? 'hovered' : ''}`}
                                        style={{
                                            stroke: strokeColorVal,
                                            strokeWidth: `${strokeWidthVal}px`,
                                            pointerEvents: isInteractive ? 'stroke' : 'none'
                                        }}
                                        onMouseEnter={() => {
                                            if (isInteractive) {
                                                const comp = getComponentOfEntity('line', l.id);
                                                setHoveredComponentEntities(comp ? comp.entities : ['line_' + l.id]);
                                            }
                                        }}
                                        onMouseLeave={() => {
                                            if (isInteractive) {
                                                setHoveredComponentEntities(null);
                                            }
                                        }}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            selectElement('line', l.id, e.shiftKey);
                                        }}
                                    />
                                );
                            })}
                        </g>

                        {/* Circles Group */}
                        <g id="circles-group">
                            {circles.map((c, idx) => {
                                const pc = points.find(p => p.id === c.pc);
                                if (!pc) return null;

                                const isConstrained = constraints.some(cons => cons.target1 === c.id || cons.target2 === c.id);
                                const isSelected = selectedEntities.some(e => e.type === 'circle' && e.id === c.id);
                                const isHovered = hoveredComponentEntities && hoveredComponentEntities.includes('circle_' + c.id);
                                const isFilled = filledEntityKeys.has('circle_' + c.id);

                                const strokeWidthVal = isSelected || isHovered 
                                    ? (c.strokeWidth !== undefined ? c.strokeWidth + 1.0 : 3.0)
                                    : (c.strokeWidth !== undefined ? c.strokeWidth : 2.0);

                                const strokeColorVal = isSelected 
                                    ? '#f39c12' 
                                    : (isHovered 
                                        ? '#00b0ff' 
                                        : (isFilled 
                                            ? 'transparent' 
                                            : (appMode === 'design' ? (c.strokeColor || '#ffffff') : (isConstrained ? '#e2e8f0' : '#00b0ff'))));

                                const isInteractive = currentTool === 'select' || currentTool === 'fill';

                                return (
                                    <circle
                                        key={c.id}
                                        cx={pc.x}
                                        cy={pc.y}
                                        r={c.r}
                                        className={`cad-circle ${isConstrained ? 'fully-constrained' : ''} ${isSelected ? 'selected' : ''} ${isHovered ? 'hovered' : ''}`}
                                        style={{
                                            stroke: strokeColorVal,
                                            strokeWidth: `${strokeWidthVal}px`,
                                            fill: 'none',
                                            pointerEvents: isInteractive ? 'stroke' : 'none'
                                        }}
                                        onMouseEnter={() => {
                                            if (isInteractive) {
                                                const comp = getComponentOfEntity('circle', c.id);
                                                setHoveredComponentEntities(comp ? comp.entities : ['circle_' + c.id]);
                                            }
                                        }}
                                        onMouseLeave={() => {
                                            if (isInteractive) {
                                                setHoveredComponentEntities(null);
                                            }
                                        }}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            selectElement('circle', c.id, e.shiftKey);
                                        }}
                                    />
                                );
                            })}
                        </g>

                        {/* Arcs Group */}
                        <g id="arcs-group">
                            {arcs.map((a, idx) => {
                                const pS = points.find(p => p.id === a.pStart);
                                const pE = points.find(p => p.id === a.pEnd);
                                const pC = points.find(p => p.id === a.pCenter);
                                if (!pS || !pE || !pC) return null;

                                const r = Math.hypot(pS.x - pC.x, pS.y - pC.y);
                                const isConstrained = constraints.some(cons => cons.target1 === a.id || cons.target2 === a.id);
                                const isSelected = selectedEntities.some(e => e.type === 'arc' && e.id === a.id);
                                const isHovered = hoveredComponentEntities && hoveredComponentEntities.includes('arc_' + a.id);
                                const isFilled = filledEntityKeys.has('arc_' + a.id);

                                const strokeWidthVal = isSelected || isHovered 
                                    ? (a.strokeWidth !== undefined ? a.strokeWidth + 1.0 : 3.0)
                                    : (a.strokeWidth !== undefined ? a.strokeWidth : 2.0);

                                const strokeColorVal = isSelected 
                                    ? '#f39c12' 
                                    : (isHovered 
                                        ? '#00b0ff' 
                                        : (isFilled 
                                            ? 'transparent' 
                                            : (appMode === 'design' ? (a.strokeColor || '#ffffff') : (isConstrained ? '#e2e8f0' : '#00b0ff'))));

                                const isInteractive = currentTool === 'select' || currentTool === 'fill';

                                return (
                                    <path
                                        key={a.id}
                                        d={`M ${pS.x} ${pS.y} A ${r} ${r} 0 ${a.largeArcFlag} ${a.sweepFlag} ${pE.x} ${pE.y}`}
                                        className={`cad-arc ${isConstrained ? 'fully-constrained' : ''} ${isSelected ? 'selected' : ''} ${isHovered ? 'hovered' : ''}`}
                                        style={{
                                            stroke: strokeColorVal,
                                            strokeWidth: `${strokeWidthVal}px`,
                                            fill: 'none',
                                            pointerEvents: isInteractive ? 'stroke' : 'none'
                                        }}
                                        onMouseEnter={() => {
                                            if (isInteractive) {
                                                const comp = getComponentOfEntity('arc', a.id);
                                                setHoveredComponentEntities(comp ? comp.entities : ['arc_' + a.id]);
                                            }
                                        }}
                                        onMouseLeave={() => {
                                            if (isInteractive) {
                                                setHoveredComponentEntities(null);
                                            }
                                        }}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            selectElement('arc', a.id, e.shiftKey);
                                        }}
                                    />
                                );
                            })}
                        </g>

                        {/* Points Group (Only render in Sketch Mode to avoid visual clutter in final design logo) */}
                        {appMode === 'sketch' && (
                            <g id="points-group">
                                {points.map((p, idx) => {
                                    const isSelected = selectedEntities.some(e => e.type === 'point' && e.id === p.id);
                                    const isConstrained = constraints.some(c => c.target1 === p.id || c.target2 === p.id);
                                    
                                    let cls = "cad-point";
                                    if (p.fixed) cls += " fixed";
                                    else if (isConstrained) cls += " fully-constrained";
                                    if (isSelected) cls += " selected";

                                    return (
                                        <circle
                                            key={p.id}
                                            cx={p.x}
                                            cy={p.y}
                                            r="4.5"
                                            className={cls}
                                            onMouseDown={(e) => {
                                                e.stopPropagation();
                                                selectElement('point', p.id, e.shiftKey);
                                                // Start coordinate dragging from point click
                                                setDragMode('move-point');
                                                activePointIdRef.current = p.id;
                                                startCoordinateDrag(getSvgCoords(e.clientX, e.clientY));
                                            }}
                                        />
                                    );
                                })}
                            </g>
                        )}



                        {/* Dynamic Drawing previews */}
                        {previewGeo && <g id="previews-layer">{previewGeo}</g>}

                        {/* Render active dimension vectors */}
                        {appMode === 'sketch' && (
                            <g id="dimensions-layer">
                                {constraints.filter(c => c.isDimension).map((c, idx) => renderDimensionGraphics(c, idx))}
                            </g>
                        )}

                        {/* Render active constraints glyph icons */}
                        {appMode === 'sketch' && (
                            <g id="constraints-glyphs-layer">
                                {constraints.filter(c => !c.isDimension).map((c, idx) => renderConstraintGlyphs(c, idx))}
                            </g>
                        )}
                    </svg>

                    {/* SVG overlay layer for selection boxes and Canva Move anchor gizmos */}
                    <svg 
                        id="svg-selection-overlay"
                        viewBox="0 0 800 600"
                        className="absolute top-0 left-0 w-full h-full pointer-events-none z-20 overflow-visible"
                    >
                        {/* 1. Marquee box outline */}
                        {dragMode === 'marquee' && marqueeBox && (
                            <rect
                                x={marqueeBox.x}
                                y={marqueeBox.y}
                                width={marqueeBox.width}
                                height={marqueeBox.height}
                                stroke="#f39c12"
                                strokeWidth="1"
                                strokeDasharray="4,4"
                                fill="rgba(243, 156, 18, 0.05)"
                                pointerEvents="none"
                            />
                        )}

                        {/* 2. Canva-style rigid selection boxes and handles (Design Mode only) */}
                        {appMode === 'design' && bbox && (
                            <g id="selected-shape-gizmo" className="select-none">
                                <rect
                                    x={bbox.minX - 8}
                                    y={bbox.minY - 8}
                                    width={bbox.maxX - bbox.minX + 16}
                                    height={bbox.maxY - bbox.minY + 16}
                                    stroke="#f39c12"
                                    strokeWidth="1.5"
                                    strokeDasharray="4,4"
                                    fill="rgba(243,156,18,0.03)"
                                    pointerEvents="none"
                                />
                                <line 
                                    x1={bbox.minX + (bbox.maxX - bbox.minX)/2} 
                                    y1={bbox.maxY + 8} 
                                    x2={bbox.minX + (bbox.maxX - bbox.minX)/2} 
                                    y2={bbox.maxY + 24} 
                                    stroke="#f39c12" 
                                    strokeWidth="1.5" 
                                    pointerEvents="none" 
                                />
                                <g 
                                    className="move-anchor-group"
                                    transform={`translate(${bbox.minX + (bbox.maxX - bbox.minX)/2}, ${bbox.maxY + 35})`}
                                    onMouseDown={(e) => {
                                        e.stopPropagation();
                                        e.preventDefault();
                                        startAnchorDrag(getSvgCoords(e.clientX, e.clientY));
                                    }}
                                >
                                    <circle r="15" fill="transparent" />
                                    <circle r="9" fill="none" stroke="#f39c12" strokeWidth="1.5" />
                                    <circle r="4" fill="#f39c12" />
                                    <title>Drag handle to move shape</title>
                                </g>
                            </g>
                        )}
                    </svg>
                </div>

                {/* Inline Dimension Input Overlay portal */}
                {dimensionPrompt && (
                    <input
                        ref={promptInputRef}
                        type="number"
                        defaultValue={dimensionPrompt.value}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                const val = parseInt(e.target.value);
                                if (!isNaN(val) && val > 0) {
                                    dimensionPrompt.onConfirm(val);
                                }
                            }
                            if (e.key === 'Escape') {
                                closeDimensionPrompt();
                            }
                        }}
                        onBlur={closeDimensionPrompt}
                        style={{
                            left: `${dimensionPrompt.x}px`,
                            top: `${dimensionPrompt.y}px`
                        }}
                        className="dimension-input-overlay"
                    />
                )}
            </div>

            {/* Viewport HUD controller shelf */}
            <div className="absolute bottom-6 right-8 z-30 flex items-center gap-3 bg-bg-secondary border border-border-highlight px-4 py-2 rounded-full shadow-xl select-none text-[12px] font-medium text-text-primary">
                
                {/* Snapping parameters toggles */}
                <div className="flex items-center gap-1.5 shrink-0">
                    <button
                        onClick={() => setGridVisible(prev => !prev)}
                        className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                            gridVisible ? 'bg-cad-orange text-white' : 'bg-bg-tertiary text-text-secondary hover:text-white'
                        }`}
                        title="Toggle grid sheet (G)"
                    >
                        <span className="material-symbols-rounded text-[18px]">grid_on</span>
                    </button>
                    <button
                        onClick={() => setSnapToGrid(prev => !prev)}
                        className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                            snapToGrid ? 'bg-cad-orange text-white' : 'bg-bg-tertiary text-text-secondary hover:text-white'
                        }`}
                        title="Toggle snap-to-grid (S)"
                    >
                        <span className="material-symbols-rounded text-[18px]">magnet</span>
                    </button>
                </div>

                <div className="w-[1px] h-[16px] bg-border-highlight shrink-0"></div>

                {/* Zoom percentage HUD */}
                <div className="flex items-center gap-1.5 font-mono select-none shrink-0 min-w-[45px] text-center">
                    <span id="zoom-value">{Math.round(zoom * 100)}%</span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                    <button 
                        onClick={handleZoomOut}
                        className="w-6 h-6 rounded bg-bg-tertiary border border-border-highlight/40 hover:bg-white/5 hover:text-white flex items-center justify-center cursor-pointer text-text-secondary transition-colors"
                        title="Zoom Out"
                    >
                        <span className="material-symbols-rounded text-[16px]">remove</span>
                    </button>
                    <button 
                        onClick={handleZoomIn}
                        className="w-6 h-6 rounded bg-bg-tertiary border border-border-highlight/40 hover:bg-white/5 hover:text-white flex items-center justify-center cursor-pointer text-text-secondary transition-colors"
                        title="Zoom In"
                    >
                        <span className="material-symbols-rounded text-[16px]">add</span>
                    </button>
                </div>

                <div className="w-[1px] h-[16px] bg-border-highlight shrink-0"></div>

                {/* Auto centering fit */}
                <button
                    id="btn-fit"
                    onClick={handleFitToView}
                    className="py-1 px-3.5 bg-bg-tertiary border border-border-highlight/40 rounded-full hover:bg-white/5 hover:text-white transition-colors cursor-pointer text-[11px] shrink-0"
                    title="Fit whole design canvas to view window"
                >
                    Fit View
                </button>
            </div>
        </div>
    );
}
