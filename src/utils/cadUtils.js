// Geometric CAD calculations, snapping, selections, and constraint solver

// CAD templates list
export const templates = [
    {
        id: "triangle-truss",
        name: "Triangle Truss",
        description: "Fully constrained structural triangular truss. Anchor point fixed, base dimensioned to 300px, equal sides of 250px.",
        points: [
            { id: "p_a", x: 250, y: 350, fixed: true },  // Left Anchor Fixed
            { id: "p_b", x: 550, y: 350, fixed: false }, // Right Anchor
            { id: "p_c", x: 400, y: 150, fixed: false }  // Top Apex
        ],
        lines: [
            { id: "l_base", p1: "p_a", p2: "p_b" },
            { id: "l_left", p1: "p_a", p2: "p_c" },
            { id: "l_right", p1: "p_b", p2: "p_c" }
        ],
        circles: [],
        constraints: [
            { id: "c_horiz", type: "horizontal", target1: "l_base" },
            { id: "c_dim_base", type: "distance", target1: "p_a", target2: "p_b", value: 300, isDimension: true, labelOffset: 40 },
            { id: "c_eq_sides", type: "equal", target1: "l_left", target2: "l_right" },
            { id: "c_dim_left", type: "distance", target1: "p_a", target2: "p_c", value: 250, isDimension: true, labelOffset: -40 }
        ]
    },
    {
        id: "concentric-flange",
        name: "Concentric Ring Flange",
        description: "Mechanical plate sketch. Outer circle (D180px) and inner cutout circle (D80px) constrained Concentric, anchored to fixed center.",
        points: [
            { id: "p_center", x: 400, y: 300, fixed: true },
            { id: "p_outer_r", x: 490, y: 300, fixed: false },
            { id: "p_inner_r", x: 440, y: 300, fixed: false }
        ],
        lines: [],
        circles: [
            { id: "c_outer", pc: "p_center", r: 90 },
            { id: "c_inner", pc: "p_center", r: 40 }
        ],
        constraints: [
            { id: "c_concentric", type: "concentric", target1: "c_outer", target2: "c_inner" },
            { id: "c_dim_outer", type: "radius", target1: "c_outer", value: 90, isDimension: true, labelOffset: 60 },
            { id: "c_dim_inner", type: "radius", target1: "c_inner", value: 40, isDimension: true, labelOffset: -30 }
        ]
    },
    {
        id: "parallel-slider",
        name: "Parallel Guide rails",
        description: "Two rails constrained Parallel. Bottom rail is fixed and horizontal (length 400px), top rail length 300px, vertical distance constrained to 100px.",
        points: [
            { id: "p1", x: 200, y: 400, fixed: true },
            { id: "p2", x: 600, y: 400, fixed: false },
            { id: "p3", x: 250, y: 250, fixed: false },
            { id: "p4", x: 550, y: 250, fixed: false }
        ],
        lines: [
            { id: "l_base", p1: "p1", p2: "p2" },
            { id: "l_top", p1: "p3", p2: "p4" }
        ],
        circles: [],
        constraints: [
            { id: "c_h1", type: "horizontal", target1: "l_base" },
            { id: "c_parallel", type: "parallel", target1: "l_base", target2: "l_top" },
            { id: "c_len_base", type: "distance", target1: "p1", target2: "p2", value: 400, isDimension: true, labelOffset: 40 },
            { id: "c_len_top", type: "distance", target1: "p3", target2: "p4", value: 300, isDimension: true, labelOffset: -40 },
            { id: "c_height", type: "distance", target1: "p1", target2: "p3", value: 180, isDimension: true, labelOffset: -50 }
        ]
    },
    {
        id: "arc-slot",
        name: "Rounded Arch Guide",
        description: "An arch sketch with endpoints fixed at spacing 300px. The arch is a 3-Point Arc with a radius constrained to 200px.",
        points: [
            { id: "p_a", x: 250, y: 350, fixed: true },
            { id: "p_b", x: 550, y: 350, fixed: true },
            { id: "p_c", x: 400, y: 250, fixed: false }
        ],
        lines: [
            { id: "l_base", p1: "p_a", p2: "p_b" }
        ],
        circles: [],
        arcs: [
            {
                id: "arc_top",
                pStart: "p_a",
                pEnd: "p_b",
                pCenter: "p_c",
                largeArcFlag: 0,
                sweepFlag: 0
            }
        ],
        constraints: [
            { id: "c_dim_base", type: "distance", target1: "p_a", target2: "p_b", value: 300, isDimension: true, labelOffset: 30 },
            { id: "c_arc_rad", type: "radius", target1: "arc_top", value: 200, isDimension: true, labelOffset: -40 }
        ]
    }
];

// Entity Key Parser
export function parseEntityKey(key) {
    const idx = key.indexOf('_');
    if (idx === -1) return [key, ''];
    return [key.substring(0, idx), key.substring(idx + 1)];
}

// 3-Point Circle calculation (used for Arcs)
export function getCircleFromThreePoints(p1, p2, p3) {
    const { x: x1, y: y1 } = p1;
    const { x: x2, y: y2 } = p2;
    const { x: x3, y: y3 } = p3;
    
    const d = 2 * (x1 * (y2 - y3) + x2 * (y3 - y1) + x3 * (y1 - y2));
    if (Math.abs(d) < 0.00001) {
        return null;
    }
    
    const ux = ((x1*x1 + y1*y1) * (y2 - y3) + (x2*x2 + y2*y2) * (y3 - y1) + (x3*x3 + y3*y3) * (y1 - y2)) / d;
    const uy = ((x1*x1 + y1*y1) * (x3 - x2) + (x2*x2 + y2*y2) * (x1 - x3) + (x3*x3 + y3*y3) * (x2 - x1)) / d;
    const r = Math.hypot(ux - x1, uy - y1);
    
    return { cx: ux, cy: uy, r };
}

// Ray intersection check for Even-Odd rule
export function rayIntersectSegment(px, py, x1, y1, x2, y2) {
    if ((y1 > py) !== (y2 > py)) {
        const xIntersect = x1 + (py - y1) * (x2 - x1) / (y2 - y1);
        if (px < xIntersect) {
            return true;
        }
    }
    return false;
}

// Snapping coordinates helper
export function snap(coords, points, snapToGrid, gridSize, snapRadius, excludePointIds = []) {
    let result = { x: coords.x, y: coords.y, snappedEntity: null };
    
    // 1. Snapping to endpoints
    let closestPoint = null;
    let minDist = snapRadius;
    
    points.forEach(p => {
        if (excludePointIds.includes(p.id)) return;
        const d = Math.hypot(p.x - coords.x, p.y - coords.y);
        if (d < minDist) {
            minDist = d;
            closestPoint = p;
        }
    });

    if (closestPoint) {
        result.x = closestPoint.x;
        result.y = closestPoint.y;
        result.snappedEntity = { type: 'point', id: closestPoint.id };
        return result;
    }

    // 2. Snapping to grid
    if (snapToGrid) {
        result.x = Math.round(coords.x / gridSize) * gridSize;
        result.y = Math.round(coords.y / gridSize) * gridSize;
    }
    
    return result;
}

// Get entity type by ID
export function getEntityTypeById(id, points, lines, circles, arcs) {
    if (!id) return null;
    if (points.some(p => p.id === id)) return 'point';
    if (lines.some(l => l.id === id)) return 'line';
    if (circles.some(c => c.id === id)) return 'circle';
    if (arcs.some(a => a.id === id)) return 'arc';
    return null;
}

// Find connected points and entities
export function findConnectedPointsAndEntities(startEntities, points, lines, circles, arcs, constraints) {
    const visitedPoints = new Set();
    const visitedEntities = new Set();
    
    // Seed points from starting entities
    startEntities.forEach(ent => {
        visitedEntities.add(ent.type + '_' + ent.id);
        if (ent.type === 'point') {
            visitedPoints.add(ent.id);
        } else if (ent.type === 'line') {
            const l = ent.item || lines.find(line => line.id === ent.id);
            if (l) { visitedPoints.add(l.p1); visitedPoints.add(l.p2); }
        } else if (ent.type === 'circle') {
            const c = ent.item || circles.find(circ => circ.id === ent.id);
            if (c) { visitedPoints.add(c.pc); }
        } else if (ent.type === 'arc') {
            const a = ent.item || arcs.find(ar => ar.id === ent.id);
            if (a) { visitedPoints.add(a.pStart); visitedPoints.add(a.pEnd); visitedPoints.add(a.pCenter); }
        }
    });
    
    let changed = true;
    while (changed) {
        changed = false;
        
        // 0. Coincident coordinate matching
        points.forEach(p => {
            if (!visitedPoints.has(p.id)) {
                let isCoincident = false;
                for (const vId of visitedPoints) {
                    const vp = points.find(p2 => p2.id === vId);
                    if (vp && Math.hypot(vp.x - p.x, vp.y - p.y) < 8.0) {
                        isCoincident = true;
                        break;
                    }
                }
                if (isCoincident) {
                    visitedPoints.add(p.id);
                    changed = true;
                }
            }
        });
        
        // 1. Add points connected to visited entities
        lines.forEach(l => {
            if (visitedEntities.has('line_' + l.id)) {
                if (!visitedPoints.has(l.p1)) { visitedPoints.add(l.p1); changed = true; }
                if (!visitedPoints.has(l.p2)) { visitedPoints.add(l.p2); changed = true; }
            }
        });
        
        circles.forEach(c => {
            if (visitedEntities.has('circle_' + c.id)) {
                if (!visitedPoints.has(c.pc)) { visitedPoints.add(c.pc); changed = true; }
            }
        });
        
        arcs.forEach(a => {
            if (visitedEntities.has('arc_' + a.id)) {
                if (!visitedPoints.has(a.pStart)) { visitedPoints.add(a.pStart); changed = true; }
                if (!visitedPoints.has(a.pEnd)) { visitedPoints.add(a.pEnd); changed = true; }
                if (!visitedPoints.has(a.pCenter)) { visitedPoints.add(a.pCenter); changed = true; }
            }
        });
        
        // 2. Add entities connected to visited points
        lines.forEach(l => {
            if (visitedPoints.has(l.p1) || visitedPoints.has(l.p2)) {
                const key = 'line_' + l.id;
                if (!visitedEntities.has(key)) { visitedEntities.add(key); changed = true; }
            }
        });
        
        circles.forEach(c => {
            if (visitedPoints.has(c.pc)) {
                const key = 'circle_' + c.id;
                if (!visitedEntities.has(key)) { visitedEntities.add(key); changed = true; }
            }
        });
        
        arcs.forEach(a => {
            if (visitedPoints.has(a.pStart) || visitedPoints.has(a.pEnd) || visitedPoints.has(a.pCenter)) {
                const key = 'arc_' + a.id;
                if (!visitedEntities.has(key)) { visitedEntities.add(key); changed = true; }
            }
        });

        // 3. Traverse constraints to add connected entities/points
        constraints.forEach(c => {
            if (!c.target1 || !c.target2) return;
            const t1Type = getEntityTypeById(c.target1, points, lines, circles, arcs);
            const t2Type = getEntityTypeById(c.target2, points, lines, circles, arcs);
            
            if (t1Type && t2Type) {
                const key1 = t1Type === 'point' ? c.target1 : (t1Type + '_' + c.target1);
                const key2 = t2Type === 'point' ? c.target2 : (t2Type + '_' + c.target2);
                
                const has1 = t1Type === 'point' ? visitedPoints.has(c.target1) : visitedEntities.has(key1);
                const has2 = t2Type === 'point' ? visitedPoints.has(c.target2) : visitedEntities.has(key2);
                
                if (has1 && !has2) {
                    if (t2Type === 'point') visitedPoints.add(c.target2);
                    else visitedEntities.add(key2);
                    changed = true;
                }
                if (has2 && !has1) {
                    if (t1Type === 'point') visitedPoints.add(c.target1);
                    else visitedEntities.add(key1);
                    changed = true;
                }
            }
        });
    }
    
    return {
        points: Array.from(visitedPoints).map(id => points.find(p => p.id === id)).filter(Boolean),
        entities: Array.from(visitedEntities)
    };
}

// Build standard closed path code representation for filling shapes
export function buildClosedPathD(comp, points, lines, arcs) {
    const compEdges = [];
    comp.entities.forEach(key => {
        const [type, id] = parseEntityKey(key);
        if (type === 'line') {
            const l = lines.find(line => line.id === id);
            if (l) compEdges.push({ type: 'line', id: l.id, p1: l.p1, p2: l.p2, item: l });
        } else if (type === 'arc') {
            const a = arcs.find(arc => arc.id === id);
            if (a) compEdges.push({ type: 'arc', id: a.id, p1: a.pStart, p2: a.pEnd, item: a });
        }
    });
    
    if (compEdges.length === 0) return null;
    
    const uniquePtIds = new Set();
    compEdges.forEach(e => {
        uniquePtIds.add(e.p1);
        uniquePtIds.add(e.p2);
    });
    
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
    
    const mappedEdges = compEdges.map(e => {
        return {
            ...e,
            c1: ptToCluster[e.p1],
            c2: ptToCluster[e.p2]
        };
    });
    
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
    
    return pathClosed ? d : null;
}

// Core geometric helper methods
export function isPointInsideComponent(px, py, comp, points, lines, circles, arcs) {
    // 1. Circles check
    for (const entityKey of comp.entities) {
        const [type, id] = parseEntityKey(entityKey);
        if (type === 'circle') {
            const c = circles.find(circ => circ.id === id);
            if (c) {
                const pc = points.find(p => p.id === c.pc);
                if (pc) {
                    const dist = Math.hypot(px - pc.x, py - pc.y);
                    if (dist <= c.r) {
                        return true;
                    }
                }
            }
        }
    }
    
    const compPtIds = new Set();
    comp.entities.forEach(entityKey => {
        const [type, id] = parseEntityKey(entityKey);
        if (type === 'line') {
            const l = lines.find(line => line.id === id);
            if (l) { compPtIds.add(l.p1); compPtIds.add(l.p2); }
        } else if (type === 'arc') {
            const a = arcs.find(arc => arc.id === id);
            if (a) { compPtIds.add(a.pStart); compPtIds.add(a.pEnd); }
        }
    });
    
    const clusters = [];
    const ptToCluster = {};
    compPtIds.forEach(ptId => {
        const pt = points.find(p => p.id === ptId);
        if (!pt) return;
        let clusterIdx = clusters.findIndex(c => Math.hypot(c.x - pt.x, c.y - pt.y) < 8.0);
        if (clusterIdx === -1) {
            clusters.push({ x: pt.x, y: pt.y });
            clusterIdx = clusters.length - 1;
        }
        ptToCluster[ptId] = clusterIdx;
    });
    
    const segments = [];
    comp.entities.forEach(entityKey => {
        const [type, id] = parseEntityKey(entityKey);
        if (type === 'line') {
            const l = lines.find(line => line.id === id);
            if (l) {
                const c1 = clusters[ptToCluster[l.p1]];
                const c2 = clusters[ptToCluster[l.p2]];
                if (c1 && c2) {
                    segments.push({ x1: c1.x, y1: c1.y, x2: c2.x, y2: c2.y });
                }
            }
        } else if (type === 'arc') {
            const a = arcs.find(arc => arc.id === id);
            if (a) {
                const cStart = clusters[ptToCluster[a.pStart]];
                const cEnd = clusters[ptToCluster[a.pEnd]];
                const pC = points.find(p => p.id === a.pCenter);
                if (cStart && cEnd && pC) {
                    const r = Math.hypot(cStart.x - pC.x, cStart.y - pC.y);
                    const aStart = Math.atan2(cStart.y - pC.y, cStart.x - pC.x);
                    const aEnd = Math.atan2(cEnd.y - pC.y, cEnd.x - pC.x);
                    
                    let diff = aEnd - aStart;
                    if (a.sweepFlag === 1 && diff < 0) diff += 2 * Math.PI;
                    if (a.sweepFlag === 0 && diff > 0) diff -= 2 * Math.PI;
                    
                    const steps = 16;
                    let prevX = cStart.x;
                    let prevY = cStart.y;
                    for (let i = 1; i <= steps; i++) {
                        const t = i / steps;
                        const angle = aStart + diff * t;
                        const currX = pC.x + r * Math.cos(angle);
                        const currY = pC.y + r * Math.sin(angle);
                        segments.push({ x1: prevX, y1: prevY, x2: currX, y2: currY });
                        prevX = currX;
                        prevY = currY;
                    }
                }
            }
        }
    });
    
    if (segments.length === 0) return false;
    
    let intersections = 0;
    segments.forEach(seg => {
        if (rayIntersectSegment(px, py, seg.x1, seg.y1, seg.x2, seg.y2)) {
            intersections++;
        }
    });
    
    return (intersections % 2) !== 0;
}

// Find closed component at screen coords
export function getComponentAtCoords(coords, points, lines, circles, arcs) {
    const visitedEntities = new Set();
    const components = [];
    
    const allEntities = [];
    lines.forEach(l => allEntities.push({ type: 'line', id: l.id, item: l }));
    circles.forEach(c => allEntities.push({ type: 'circle', id: c.id, item: c }));
    arcs.forEach(a => allEntities.push({ type: 'arc', id: a.id, item: a }));
    
    allEntities.forEach(ent => {
        const key = ent.type + '_' + ent.id;
        if (visitedEntities.has(key)) return;
        
        const comp = findConnectedPointsAndEntities([ent], points, lines, circles, arcs, []);
        comp.entities.forEach(k => visitedEntities.add(k));
        components.push(comp);
    });
    
    console.log("getComponentAtCoords components count:", components.length);
    for (const comp of components) {
        const isInside = isPointInsideComponent(coords.x, coords.y, comp, points, lines, circles, arcs);
        console.log("Checking component entities:", comp.entities, "clicked inside:", isInside);
        if (isInside) {
            return comp;
        }
    }
    return null;
}

// Click Selection Finders
export function getPointAtCoords(coords, points, appMode) {
    let clicked = null;
    const radius = appMode === 'design' ? 14 : 10;
    points.forEach(p => {
        if (Math.hypot(p.x - coords.x, p.y - coords.y) < radius) {
            clicked = p;
        }
    });
    return clicked;
}

export function getLineAtCoords(coords, points, lines, appMode) {
    let clicked = null;
    let minDist = appMode === 'design' ? 16 : 12;
    
    lines.forEach(l => {
        const p1 = points.find(p => p.id === l.p1);
        const p2 = points.find(p => p.id === l.p2);
        if (!p1 || !p2) return;
        
        const A = coords.x - p1.x;
        const B = coords.y - p1.y;
        const C = p2.x - p1.x;
        const D = p2.y - p1.y;
        
        const dot = A * C + B * D;
        const lenSq = C * C + D * D;
        let param = -1;
        if (lenSq !== 0) param = dot / lenSq;
        
        let xx, yy;
        if (param < 0) {
            xx = p1.x;
            yy = p1.y;
        } else if (param > 1) {
            xx = p2.x;
            yy = p2.y;
        } else {
            xx = p1.x + param * C;
            yy = p1.y + param * D;
        }
        
        const d = Math.hypot(coords.x - xx, coords.y - yy);
        if (d < minDist) {
            minDist = d;
            clicked = l;
        }
    });
    return clicked;
}

export function getCircleAtCoords(coords, points, circles, appMode) {
    let clicked = null;
    let minDist = appMode === 'design' ? 16 : 12;
    
    if (appMode === 'design') {
        circles.forEach(c => {
            const pc = points.find(p => p.id === c.pc);
            if (!pc) return;
            const dist = Math.hypot(coords.x - pc.x, coords.y - pc.y);
            if (dist <= c.r) {
                if (!clicked || c.r < clicked.r) {
                    clicked = c;
                }
            }
        });
    }
    
    if (!clicked) {
        circles.forEach(c => {
            const pc = points.find(p => p.id === c.pc);
            if (!pc) return;
            
            const dist = Math.hypot(coords.x - pc.x, coords.y - pc.y);
            const diff = Math.abs(dist - c.r);
            
            if (diff < minDist) {
                minDist = diff;
                clicked = c;
            }
        });
    }
    return clicked;
}

export function getArcAtCoords(coords, points, arcs, appMode) {
    let clicked = null;
    let minDist = appMode === 'design' ? 16 : 12;
    
    arcs.forEach(a => {
        const pS = points.find(p => p.id === a.pStart);
        const pE = points.find(p => p.id === a.pEnd);
        const pC = points.find(p => p.id === a.pCenter);
        if (!pS || !pE || !pC) return;
        
        const r = Math.hypot(pS.x - pC.x, pS.y - pC.y);
        const dist = Math.hypot(coords.x - pC.x, coords.y - pC.y);
        const diff = Math.abs(dist - r);
        
        if (diff < minDist) {
            const aS = Math.atan2(pS.y - pC.y, pS.x - pC.x);
            const aE = Math.atan2(pE.y - pC.y, pE.x - pC.x);
            const aMouse = Math.atan2(coords.y - pC.y, coords.x - pC.x);
            
            let a1 = aS;
            let a2 = aE;
            let am = aMouse;
            if (a1 < 0) a1 += 2 * Math.PI;
            if (a2 < 0) a2 += 2 * Math.PI;
            if (am < 0) am += 2 * Math.PI;
            
            let inRange = false;
            if (a.sweepFlag === 1) {
                let angle12 = a2 - a1;
                if (angle12 < 0) angle12 += 2 * Math.PI;
                let angle1m = am - a1;
                if (angle1m < 0) angle1m += 2 * Math.PI;
                inRange = angle1m <= angle12;
            } else {
                let angle21 = a1 - a2;
                if (angle21 < 0) angle21 += 2 * Math.PI;
                let angle2m = am - a2;
                if (angle2m < 0) angle2m += 2 * Math.PI;
                inRange = angle2m <= angle21;
            }
            
            if (inRange) {
                minDist = diff;
                clicked = a;
            }
        }
    });
    return clicked;
}


// --------------------------------------------------
// GEOMETRIC CONSTRAINT SOLVER
// --------------------------------------------------
export function solveConstraints(points, lines, circles, arcs, constraints) {
    const iterations = 80;
    
    // Store fixed point positions
    const fixedPositions = {};
    points.forEach(p => {
        if (p.fixed) {
            fixedPositions[p.id] = { x: p.x, y: p.y };
        }
    });

    for (let iter = 0; iter < iterations; iter++) {
        // Enforce fixed point coordinates
        points.forEach(p => {
            if (p.fixed && fixedPositions[p.id]) {
                p.x = fixedPositions[p.id].x;
                p.y = fixedPositions[p.id].y;
            }
        });

        // Arc radius constraints
        arcs.forEach(a => {
            const pS = points.find(p => p.id === a.pStart);
            const pE = points.find(p => p.id === a.pEnd);
            const pC = points.find(p => p.id === a.pCenter);
            if (!pS || !pE || !pC) return;
            
            const dS = Math.hypot(pS.x - pC.x, pS.y - pC.y);
            const dE = Math.hypot(pE.x - pC.x, pE.y - pC.y);
            const avg = (dS + dE) / 2;
            if (avg === 0) return;
            
            if (dS > 0 && !pS.fixed) {
                const ratioS = (avg - dS) / dS;
                pS.x += (pS.x - pC.x) * ratioS;
                pS.y += (pS.y - pC.y) * ratioS;
            }
            if (dE > 0 && !pE.fixed) {
                const ratioE = (avg - dE) / dE;
                pE.x += (pE.x - pC.x) * ratioE;
                pE.y += (pE.y - pC.y) * ratioE;
            }
        });

        // Solve individual constraints
        constraints.forEach(c => {
            if (c.type === 'horizontal') {
                const line = lines.find(l => l.id === c.target1);
                if (!line) return;
                const p1 = points.find(p => p.id === line.p1);
                const p2 = points.find(p => p.id === line.p2);
                if (!p1 || !p2) return;
                
                const yavg = (p1.y + p2.y) / 2;
                if (p1.fixed && p2.fixed) return;
                if (p1.fixed) {
                    p2.y = p1.y;
                } else if (p2.fixed) {
                    p1.y = p2.y;
                } else {
                    p1.y = yavg;
                    p2.y = yavg;
                }
            }
            else if (c.type === 'vertical') {
                const line = lines.find(l => l.id === c.target1);
                if (!line) return;
                const p1 = points.find(p => p.id === line.p1);
                const p2 = points.find(p => p.id === line.p2);
                if (!p1 || !p2) return;
                
                const xavg = (p1.x + p2.x) / 2;
                if (p1.fixed && p2.fixed) return;
                if (p1.fixed) {
                    p2.x = p1.x;
                } else if (p2.fixed) {
                    p1.x = p2.x;
                } else {
                    p1.x = xavg;
                    p2.x = xavg;
                }
            }
            else if (c.type === 'coincident') {
                const p1 = points.find(p => p.id === c.target1);
                const p2 = points.find(p => p.id === c.target2);
                if (!p1 || !p2) return;
                
                if (p1.fixed && p2.fixed) return;
                if (p1.fixed) {
                    p2.x = p1.x;
                    p2.y = p1.y;
                } else if (p2.fixed) {
                    p1.x = p2.x;
                    p1.y = p2.y;
                } else {
                    const x = (p1.x + p2.x) / 2;
                    const y = (p1.y + p2.y) / 2;
                    p1.x = x; p1.y = y;
                    p2.x = x; p2.y = y;
                }
            }
            else if (c.type === 'concentric') {
                const getCenterPtId = (targetId) => {
                    const circ = circles.find(circ => circ.id === targetId);
                    if (circ) return circ.pc;
                    const arc = arcs.find(a => a.id === targetId);
                    if (arc) return arc.pCenter;
                    return null;
                };
                
                const pc1Id = getCenterPtId(c.target1);
                const pc2Id = getCenterPtId(c.target2);
                if (!pc1Id || !pc2Id) return;
                
                const p1 = points.find(p => p.id === pc1Id);
                const p2 = points.find(p => p.id === pc2Id);
                if (!p1 || !p2) return;
                
                if (p1.fixed && p2.fixed) return;
                if (p1.fixed) {
                    p2.x = p1.x;
                    p2.y = p1.y;
                } else if (p2.fixed) {
                    p1.x = p2.x;
                    p1.y = p2.y;
                } else {
                    const x = (p1.x + p2.x) / 2;
                    const y = (p1.y + p2.y) / 2;
                    p1.x = x; p1.y = y;
                    p2.x = x; p2.y = y;
                }
            }
            else if (c.type === 'distance') {
                const p1 = points.find(p => p.id === c.target1);
                const p2 = points.find(p => p.id === c.target2);
                if (!p1 || !p2) return;
                
                const targetDist = c.value;
                const dx = p2.x - p1.x;
                const dy = p2.y - p1.y;
                const d = Math.hypot(dx, dy);
                if (d === 0) return;
                
                const diff = targetDist - d;
                const ratio = (diff / d) * 0.5;
                const offsetX = dx * ratio;
                const offsetY = dy * ratio;
                
                if (p1.fixed && p2.fixed) return;
                if (p1.fixed) {
                    p2.x += offsetX * 2;
                    p2.y += offsetY * 2;
                } else if (p2.fixed) {
                    p1.x -= offsetX * 2;
                    p1.y -= offsetY * 2;
                } else {
                    p1.x -= offsetX;
                    p1.y -= offsetY;
                    p2.x += offsetX;
                    p2.y += offsetY;
                }
            }
            else if (c.type === 'radius') {
                const circ = circles.find(circ => circ.id === c.target1);
                if (circ) {
                    circ.r = c.value;
                } else {
                    const arc = arcs.find(a => a.id === c.target1);
                    if (arc) {
                        const pS = points.find(p => p.id === arc.pStart);
                        const pE = points.find(p => p.id === arc.pEnd);
                        const pC = points.find(p => p.id === arc.pCenter);
                        if (pS && pE && pC) {
                            const targetDist = c.value;
                            const solvePointDist = (p, pC, targetDist) => {
                                const dx = p.x - pC.x;
                                const dy = p.y - pC.y;
                                const d = Math.hypot(dx, dy);
                                if (d === 0) return;
                                const diff = targetDist - d;
                                const ratio = diff / d;
                                if (!p.fixed) {
                                    p.x += dx * ratio;
                                    p.y += dy * ratio;
                                }
                            };
                            solvePointDist(pS, pC, targetDist);
                            solvePointDist(pE, pC, targetDist);
                        }
                    }
                }
            }
            else if (c.type === 'parallel') {
                const l1 = lines.find(l => l.id === c.target1);
                const l2 = lines.find(l => l.id === c.target2);
                if (!l1 || !l2) return;
                
                const p1 = points.find(p => p.id === l1.p1);
                const p2 = points.find(p => p.id === l1.p2);
                const p3 = points.find(p => p.id === l2.p1);
                const p4 = points.find(p => p.id === l2.p2);
                if (!p1 || !p2 || !p3 || !p4) return;
                
                const theta1 = Math.atan2(p2.y - p1.y, p2.x - p1.x);
                const theta2 = Math.atan2(p4.y - p3.y, p4.x - p3.x);
                
                let diff = theta2 - theta1;
                diff = Math.atan2(Math.sin(diff), Math.cos(diff));
                const thetaAvg = theta1 + diff * 0.5;
                
                // Align L1
                if (!p1.fixed || !p2.fixed) {
                    const cx = (p1.x + p2.x) / 2;
                    const cy = (p1.y + p2.y) / 2;
                    const len = Math.hypot(p2.x - p1.x, p2.y - p1.y) / 2;
                    if (!p1.fixed && !p2.fixed) {
                        p1.x = cx - len * Math.cos(thetaAvg);
                        p1.y = cy - len * Math.sin(thetaAvg);
                        p2.x = cx + len * Math.cos(thetaAvg);
                        p2.y = cy + len * Math.sin(thetaAvg);
                    } else if (p1.fixed) {
                        p2.x = p1.x + len * 2 * Math.cos(thetaAvg);
                        p2.y = p1.y + len * 2 * Math.sin(thetaAvg);
                    } else if (p2.fixed) {
                        p1.x = p2.x - len * 2 * Math.cos(thetaAvg);
                        p1.y = p2.y - len * 2 * Math.sin(thetaAvg);
                    }
                }
                
                // Align L2
                if (!p3.fixed || !p4.fixed) {
                    const cx = (p3.x + p4.x) / 2;
                    const cy = (p3.y + p4.y) / 2;
                    const len = Math.hypot(p4.x - p3.x, p4.y - p3.y) / 2;
                    if (!p3.fixed && !p4.fixed) {
                        p3.x = cx - len * Math.cos(thetaAvg);
                        p3.y = cy - len * Math.sin(thetaAvg);
                        p4.x = cx + len * Math.cos(thetaAvg);
                        p4.y = cy + len * Math.sin(thetaAvg);
                    } else if (p3.fixed) {
                        p4.x = p3.x + len * 2 * Math.cos(thetaAvg);
                        p4.y = p3.y + len * 2 * Math.sin(thetaAvg);
                    } else if (p4.fixed) {
                        p3.x = p4.x - len * 2 * Math.cos(thetaAvg);
                        p3.y = p4.y - len * 2 * Math.sin(thetaAvg);
                    }
                }
            }
            else if (c.type === 'perpendicular') {
                const l1 = lines.find(l => l.id === c.target1);
                const l2 = lines.find(l => l.id === c.target2);
                if (!l1 || !l2) return;
                
                const p1 = points.find(p => p.id === l1.p1);
                const p2 = points.find(p => p.id === l1.p2);
                const p3 = points.find(p => p.id === l2.p1);
                const p4 = points.find(p => p.id === l2.p2);
                if (!p1 || !p2 || !p3 || !p4) return;
                
                const theta1 = Math.atan2(p2.y - p1.y, p2.x - p1.x);
                const theta2 = Math.atan2(p4.y - p3.y, p4.x - p3.x);
                
                let diff = theta2 - (theta1 + Math.PI / 2);
                diff = Math.atan2(Math.sin(diff), Math.cos(diff));
                const targetTheta2 = theta1 + Math.PI / 2 + diff;
                
                if (!p3.fixed || !p4.fixed) {
                    const cx = (p3.x + p4.x) / 2;
                    const cy = (p3.y + p4.y) / 2;
                    const len = Math.hypot(p4.x - p3.x, p4.y - p3.y) / 2;
                    
                    if (!p3.fixed && !p4.fixed) {
                        p3.x = cx - len * Math.cos(targetTheta2);
                        p3.y = cy - len * Math.sin(targetTheta2);
                        p4.x = cx + len * Math.cos(targetTheta2);
                        p4.y = cy + len * Math.sin(targetTheta2);
                    } else if (p3.fixed) {
                        p4.x = p3.x + len * 2 * Math.cos(targetTheta2);
                        p4.y = p3.y + len * 2 * Math.sin(targetTheta2);
                    } else if (p4.fixed) {
                        p3.x = p4.x - len * 2 * Math.cos(targetTheta2);
                        p3.y = p4.y - len * 2 * Math.sin(targetTheta2);
                    }
                }
            }
            else if (c.type === 'equal') {
                const l1 = lines.find(l => l.id === c.target1);
                const l2 = lines.find(l => l.id === c.target2);
                
                if (l1 && l2) {
                    const p1 = points.find(p => p.id === l1.p1);
                    const p2 = points.find(p => p.id === l1.p2);
                    const p3 = points.find(p => p.id === l2.p1);
                    const p4 = points.find(p => p.id === l2.p2);
                    if (!p1 || !p2 || !p3 || !p4) return;
                    
                    const d1 = Math.hypot(p2.x - p1.x, p2.y - p1.y);
                    const d2 = Math.hypot(p4.x - p3.x, p4.y - p3.y);
                    const avg = (d1 + d2) / 2;
                    
                    const solveDist = (pt1, pt2, targetDist) => {
                        const dx = pt2.x - pt1.x;
                        const dy = pt2.y - pt1.y;
                        const d = Math.hypot(dx, dy);
                        if (d === 0) return;
                        const diff = targetDist - d;
                        const ratio = (diff / d) * 0.5;
                        const offsetX = dx * ratio;
                        const offsetY = dy * ratio;
                        
                        if (pt1.fixed && pt2.fixed) return;
                        if (pt1.fixed) { pt2.x += offsetX * 2; pt2.y += offsetY * 2; }
                        else if (pt2.fixed) { pt1.x -= offsetX * 2; pt1.y -= offsetY * 2; }
                        else { pt1.x -= offsetX; pt1.y -= offsetY; pt2.x += offsetX; pt2.y += offsetY; }
                    };
                    solveDist(p1, p2, avg);
                    solveDist(p3, p4, avg);
                } else {
                    const circ1 = circles.find(circ => circ.id === c.target1);
                    const circ2 = circles.find(circ => circ.id === c.target2);
                    const arc1 = arcs.find(a => a.id === c.target1);
                    const arc2 = arcs.find(a => a.id === c.target2);
                    
                    if (circ1 && circ2) {
                        const avg = (circ1.r + circ2.r) / 2;
                        circ1.r = avg;
                        circ2.r = avg;
                    } else if (arc1 && arc2) {
                        const pS1 = points.find(p => p.id === arc1.pStart);
                        const pC1 = points.find(p => p.id === arc1.pCenter);
                        const pS2 = points.find(p => p.id === arc2.pStart);
                        const pC2 = points.find(p => p.id === arc2.pCenter);
                        
                        if (pS1 && pC1 && pS2 && pC2) {
                            const r1 = Math.hypot(pS1.x - pC1.x, pS1.y - pC1.y);
                            const r2 = Math.hypot(pS2.x - pC2.x, pS2.y - pC2.y);
                            const avg = (r1 + r2) / 2;
                            
                            const solveRadius = (pS, pE, pC, targetR) => {
                                const solvePointDist = (p, pC, targetDist) => {
                                    const dx = p.x - pC.x;
                                    const dy = p.y - pC.y;
                                    const d = Math.hypot(dx, dy);
                                    if (d === 0) return;
                                    const diff = targetDist - d;
                                    const ratio = diff / d;
                                    if (!p.fixed) {
                                        p.x += dx * ratio;
                                        p.y += dy * ratio;
                                    }
                                };
                                solvePointDist(pS, pC, targetR);
                                if (pE) solvePointDist(pE, pC, targetR);
                            };
                            const pE1 = points.find(p => p.id === arc1.pEnd);
                            const pE2 = points.find(p => p.id === arc2.pEnd);
                            solveRadius(pS1, pE1, pC1, avg);
                            solveRadius(pS2, pE2, pC2, avg);
                        }
                    } else if (circ1 && arc2) {
                        const pS2 = points.find(p => p.id === arc2.pStart);
                        const pC2 = points.find(p => p.id === arc2.pCenter);
                        if (pS2 && pC2) {
                            const r2 = Math.hypot(pS2.x - pC2.x, pS2.y - pC2.y);
                            const avg = (circ1.r + r2) / 2;
                            circ1.r = avg;
                            
                            const pE2 = points.find(p => p.id === arc2.pEnd);
                            const solvePointDist = (p, pC, targetDist) => {
                                const dx = p.x - pC.x;
                                const dy = p.y - pC.y;
                                const d = Math.hypot(dx, dy);
                                if (d === 0) return;
                                const diff = targetDist - d;
                                const ratio = diff / d;
                                if (!p.fixed) {
                                    p.x += dx * ratio;
                                    p.y += dy * ratio;
                                }
                            };
                            solvePointDist(pS2, pC2, avg);
                            if (pE2) solvePointDist(pE2, pC2, avg);
                        }
                    } else if (arc1 && circ2) {
                        const pS1 = points.find(p => p.id === arc1.pStart);
                        const pC1 = points.find(p => p.id === arc1.pCenter);
                        if (pS1 && pC1) {
                            const r1 = Math.hypot(pS1.x - pC1.x, pS1.y - pC1.y);
                            const avg = (r1 + circ2.r) / 2;
                            circ2.r = avg;
                            
                            const pE1 = points.find(p => p.id === arc1.pEnd);
                            const solvePointDist = (p, pC, targetDist) => {
                                const dx = p.x - pC.x;
                                const dy = p.y - pC.y;
                                const d = Math.hypot(dx, dy);
                                if (d === 0) return;
                                const diff = targetDist - d;
                                const ratio = diff / d;
                                if (!p.fixed) {
                                    p.x += dx * ratio;
                                    p.y += dy * ratio;
                                }
                            };
                            solvePointDist(pS1, pC1, avg);
                            if (pE1) solvePointDist(pE1, pC1, avg);
                        }
                    }
                }
            }
        });
    }
}

// Generate the output standard SVG with all entities drawn cleanly
export function generateCAD_SVG(projectName, points, lines, circles, arcs) {
    let fillsSvg = '';
    let linesSvg = '';
    let circlesSvg = '';
    
    // Find all connected components
    const visitedEntities = new Set();
    const components = [];
    
    const allEntities = [];
    lines.forEach(l => allEntities.push({ type: 'line', id: l.id, item: l }));
    circles.forEach(c => allEntities.push({ type: 'circle', id: c.id, item: c }));
    arcs.forEach(a => allEntities.push({ type: 'arc', id: a.id, item: a }));
    
    allEntities.forEach(ent => {
        const key = ent.type + '_' + ent.id;
        if (visitedEntities.has(key)) return;
        
        const comp = findConnectedPointsAndEntities([ent], points, lines, circles, arcs, []);
        comp.entities.forEach(k => visitedEntities.add(k));
        components.push(comp);
    });
    
    // Generate fills
    components.forEach(comp => {
        const dPath = buildClosedPathD(comp, points, lines, arcs);
        if (dPath) {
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
            if (fill !== 'none') {
                fillsSvg += `  <path d="${dPath}" fill="${fill}" fill-opacity="${opacity}" stroke="none" />\n`;
            }
        }
    });
    
    lines.forEach(l => {
        const p1 = points.find(p => p.id === l.p1);
        const p2 = points.find(p => p.id === l.p2);
        if (p1 && p2) {
            const stroke = l.strokeColor || '#ffffff';
            const width = l.strokeWidth !== undefined ? l.strokeWidth : 3;
            if (width > 0 && stroke !== 'none') {
                linesSvg += `  <line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" fill="none" />\n`;
            }
        }
    });
    
    circles.forEach(c => {
        const pc = points.find(p => p.id === c.pc);
        if (pc) {
            const stroke = c.strokeColor || '#ffffff';
            const width = c.strokeWidth !== undefined ? c.strokeWidth : 3;
            const fill = c.fillColor || 'none';
            const opacity = c.fillOpacity !== undefined ? c.fillOpacity : 0;
            
            const strokeAttr = (width > 0 && stroke !== 'none') ? `stroke="${stroke}" stroke-width="${width}"` : '';
            const fillAttr = fill !== 'none' ? `fill="${fill}" fill-opacity="${opacity}"` : 'fill="none"';
            circlesSvg += `  <circle cx="${pc.x}" cy="${pc.y}" r="${c.r}" ${strokeAttr} ${fillAttr} />\n`;
        }
    });
    
    arcs.forEach(a => {
        const pS = points.find(p => p.id === a.pStart);
        const pE = points.find(p => p.id === a.pEnd);
        const pC = points.find(p => p.id === a.pCenter);
        if (pS && pE && pC) {
            const r = Math.hypot(pS.x - pC.x, pS.y - pC.y);
            const stroke = a.strokeColor || '#ffffff';
            const width = a.strokeWidth !== undefined ? a.strokeWidth : 3;
            const fill = a.fillColor || 'none';
            const opacity = a.fillOpacity !== undefined ? a.fillOpacity : 0;
            
            const strokeAttr = (width > 0 && stroke !== 'none') ? `stroke="${stroke}" stroke-width="${width}"` : '';
            const fillAttr = fill !== 'none' ? `fill="${fill}" fill-opacity="${opacity}"` : 'fill="none"';
            circlesSvg += `  <path d="M ${pS.x} ${pS.y} A ${r} ${r} 0 ${a.largeArcFlag} ${a.sweepFlag} ${pE.x} ${pE.y}" ${strokeAttr} ${fillAttr} />\n`;
        }
    });
    
    const svgStr = `<?xml version="1.0" encoding="utf-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="800" height="600">
  <!-- Solid Fills -->
  <g id="fills">
${fillsSvg}  </g>
  <!-- Sketch Geometry -->
  <g id="lines">
${linesSvg}  </g>
  <g id="circles">
${circlesSvg}  </g>
</svg>`;

    return svgStr;
}

// Format XML helper
export function formatXML(xml) {
    let formatted = '';
    const reg = /(>)(<)(\/*)/g;
    xml = xml.replace(reg, '$1\r\n$2$3');
    let pad = 0;
    xml.split('\r\n').forEach((node) => {
        let indent = 0;
        if (node.match(/.+<\/\w[^>]*>$/)) {
            indent = 0;
        } else if (node.match(/^<\/\w/)) {
            if (pad !== 0) {
                pad -= 1;
            }
        } else if (node.match(/^<\w([^>]*[^\/])?>$/)) {
            indent = 1;
        } else {
            indent = 0;
        }

        let padding = '';
        for (let i = 0; i < pad; i++) {
            padding += '  ';
        }

        formatted += padding + node + '\n';
        pad += indent;
    });

    return formatted.trim();
}

// Relational coincidence tracker
function arePointsCoincident(p1Id, p2Id, constraints) {
    if (p1Id === p2Id) return true;
    const visited = new Set();
    const queue = [p1Id];
    visited.add(p1Id);
    while (queue.length > 0) {
        const curr = queue.shift();
        if (curr === p2Id) return true;
        constraints.forEach(c => {
            if (c.type === 'coincident') {
                if (c.target1 === curr && !visited.has(c.target2)) {
                    visited.add(c.target2);
                    queue.push(c.target2);
                }
                if (c.target2 === curr && !visited.has(c.target1)) {
                    visited.add(c.target1);
                    queue.push(c.target1);
                }
            }
        });
    }
    return false;
}

// Relational entity equality tracker (lines/circles/arcs)
function areEntitiesEqual(id1, id2, constraints) {
    if (id1 === id2) return true;
    const visited = new Set();
    const queue = [id1];
    visited.add(id1);
    while (queue.length > 0) {
        const curr = queue.shift();
        if (curr === id2) return true;
        constraints.forEach(c => {
            if (c.type === 'equal') {
                if (c.target1 === curr && !visited.has(c.target2)) {
                    visited.add(c.target2);
                    queue.push(c.target2);
                }
                if (c.target2 === curr && !visited.has(c.target1)) {
                    visited.add(c.target1);
                    queue.push(c.target1);
                }
            }
        });
    }
    return false;
}

// Direct/Transitive line-to-line parallel & perpendicular checker
function getLineRelation(line1Id, line2Id, constraints) {
    if (line1Id === line2Id) return 'parallel';
    const visited = new Set();
    const queue = [{ id: line1Id, relation: 'parallel' }];
    visited.add(line1Id);
    while (queue.length > 0) {
        const curr = queue.shift();
        if (curr.id === line2Id) return curr.relation;
        constraints.forEach(c => {
            if (c.type === 'parallel') {
                const other = c.target1 === curr.id ? c.target2 : (c.target2 === curr.id ? c.target1 : null);
                if (other && !visited.has(other)) {
                    visited.add(other);
                    queue.push({ id: other, relation: curr.relation });
                }
            } else if (c.type === 'perpendicular') {
                const other = c.target1 === curr.id ? c.target2 : (c.target2 === curr.id ? c.target1 : null);
                if (other && !visited.has(other)) {
                    visited.add(other);
                    const nextRelation = curr.relation === 'parallel' ? 'perpendicular' : 'parallel';
                    queue.push({ id: other, relation: nextRelation });
                }
            }
        });
    }
    return null;
}

// Transitive absolute alignment check (H/V) through parallel/perpendicular chains
function getLineAbsoluteOrientation(lineId, constraints) {
    const visited = new Set();
    const queue = [{ id: lineId, relation: 'parallel' }];
    visited.add(lineId);
    while (queue.length > 0) {
        const curr = queue.shift();
        const directH = constraints.some(c => c.type === 'horizontal' && c.target1 === curr.id);
        const directV = constraints.some(c => c.type === 'vertical' && c.target1 === curr.id);
        if (directH) return curr.relation === 'parallel' ? 'horizontal' : 'vertical';
        if (directV) return curr.relation === 'parallel' ? 'vertical' : 'horizontal';
        constraints.forEach(c => {
            if (c.type === 'parallel') {
                const other = c.target1 === curr.id ? c.target2 : (c.target2 === curr.id ? c.target1 : null);
                if (other && !visited.has(other)) {
                    visited.add(other);
                    queue.push({ id: other, relation: curr.relation });
                }
            } else if (c.type === 'perpendicular') {
                const other = c.target1 === curr.id ? c.target2 : (c.target2 === curr.id ? c.target1 : null);
                if (other && !visited.has(other)) {
                    visited.add(other);
                    const nextRelation = curr.relation === 'parallel' ? 'perpendicular' : 'parallel';
                    queue.push({ id: other, relation: nextRelation });
                }
            }
        });
    }
    return null;
}

// Redundancy and conflict checker for new constraints
export function checkConstraintValidity(newC, constraints, points, lines, circles, arcs) {
    if (newC.type === 'horizontal') {
        const orientation = getLineAbsoluteOrientation(newC.target1, constraints);
        if (orientation === 'horizontal') {
            return { valid: false, reason: "Line is already horizontal (redundant)." };
        }
        if (orientation === 'vertical') {
            return { valid: false, reason: "Line cannot be horizontal because it is vertical (conflict)." };
        }
    }
    else if (newC.type === 'vertical') {
        const orientation = getLineAbsoluteOrientation(newC.target1, constraints);
        if (orientation === 'vertical') {
            return { valid: false, reason: "Line is already vertical (redundant)." };
        }
        if (orientation === 'horizontal') {
            return { valid: false, reason: "Line cannot be vertical because it is horizontal (conflict)." };
        }
    }
    else if (newC.type === 'parallel') {
        const rel = getLineRelation(newC.target1, newC.target2, constraints);
        if (rel === 'parallel') {
            return { valid: false, reason: "Lines are already parallel (redundant)." };
        }
        if (rel === 'perpendicular') {
            return { valid: false, reason: "Lines cannot be parallel because they are perpendicular (conflict)." };
        }
        const o1 = getLineAbsoluteOrientation(newC.target1, constraints);
        const o2 = getLineAbsoluteOrientation(newC.target2, constraints);
        if (o1 && o2) {
            if (o1 === o2) {
                return { valid: false, reason: `Lines are already parallel because both are ${o1} (redundant).` };
            } else {
                return { valid: false, reason: `Lines cannot be parallel because one is ${o1} and the other is ${o2} (conflict).` };
            }
        }
    }
    else if (newC.type === 'perpendicular') {
        const rel = getLineRelation(newC.target1, newC.target2, constraints);
        if (rel === 'perpendicular') {
            return { valid: false, reason: "Lines are already perpendicular (redundant)." };
        }
        if (rel === 'parallel') {
            return { valid: false, reason: "Lines cannot be perpendicular because they are parallel (conflict)." };
        }
        const o1 = getLineAbsoluteOrientation(newC.target1, constraints);
        const o2 = getLineAbsoluteOrientation(newC.target2, constraints);
        if (o1 && o2) {
            if (o1 !== o2) {
                return { valid: false, reason: `Lines are already perpendicular because one is ${o1} and the other is ${o2} (redundant).` };
            } else {
                return { valid: false, reason: `Lines cannot be perpendicular because both are ${o1} (conflict).` };
            }
        }
    }
    else if (newC.type === 'coincident') {
        if (arePointsCoincident(newC.target1, newC.target2, constraints)) {
            return { valid: false, reason: "Points are already coincident (redundant)." };
        }
        const p1 = points.find(p => p.id === newC.target1);
        const p2 = points.find(p => p.id === newC.target2);
        if (p1 && p2 && p1.fixed && p2.fixed) {
            const dist = Math.hypot(p1.x - p2.x, p1.y - p2.y);
            if (dist > 0.1) {
                return { valid: false, reason: "Both points are fixed at different locations and cannot be made coincident (conflict)." };
            }
        }
        const distC = constraints.find(c => 
            c.type === 'distance' && 
            ((c.target1 === newC.target1 && c.target2 === newC.target2) || 
             (c.target1 === newC.target2 && c.target2 === newC.target1))
        );
        if (distC && distC.value > 0) {
            return { valid: false, reason: `Points cannot be coincident because they have a distance constraint of ${distC.value}mm (conflict).` };
        }
    }
    else if (newC.type === 'concentric') {
        const getCenterPtId = (targetId) => {
            const circ = circles.find(circ => circ.id === targetId);
            if (circ) return circ.pc;
            const arc = arcs.find(a => a.id === targetId);
            if (arc) return arc.pCenter;
            return null;
        };
        const pc1 = getCenterPtId(newC.target1);
        const pc2 = getCenterPtId(newC.target2);
        if (pc1 && pc2 && arePointsCoincident(pc1, pc2, constraints)) {
            return { valid: false, reason: "Circles/arcs are already concentric (redundant)." };
        }
    }
    else if (newC.type === 'equal') {
        if (areEntitiesEqual(newC.target1, newC.target2, constraints)) {
            return { valid: false, reason: "Entities are already equal (redundant)." };
        }
    }
    else if (newC.type === 'distance') {
        const existing = constraints.find(c => 
            c.type === 'distance' && 
            ((c.target1 === newC.target1 && c.target2 === newC.target2) || 
             (c.target1 === newC.target2 && c.target2 === newC.target1))
        );
        if (existing) {
            if (existing.value === newC.value) {
                return { valid: false, reason: "A distance constraint of this value already exists (redundant)." };
            } else {
                return { valid: false, reason: `A conflicting distance constraint of ${existing.value}mm already exists (conflict).` };
            }
        }
        if (newC.value > 0 && arePointsCoincident(newC.target1, newC.target2, constraints)) {
            return { valid: false, reason: "Points are coincident and cannot have a distance greater than 0 (conflict)." };
        }
    }
    else if (newC.type === 'radius') {
        const existing = constraints.find(c => c.type === 'radius' && c.target1 === newC.target1);
        if (existing) {
            if (existing.value === newC.value) {
                return { valid: false, reason: "A radius constraint of this value already exists (redundant)." };
            } else {
                return { valid: false, reason: `A conflicting radius constraint of ${existing.value}mm already exists (conflict).` };
            }
        }
    }
    return { valid: true };
}
