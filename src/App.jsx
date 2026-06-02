import React, { useState, useEffect } from 'react';
import { CADProvider, useCAD } from './context/CADContext';
import Header from './components/Header';
import ConstraintsShelf from './components/ConstraintsShelf';
import Sidebar from './components/Sidebar';
import Viewport from './components/Viewport';
import Inspector from './components/Inspector';
import PresetsModal from './components/PresetsModal';
import ExportModal from './components/ExportModal';

function CADAppContent() {
    const { undo, redo, deleteSelected } = useCAD();
    const [presetsOpen, setPresetsOpen] = useState(false);
    const [exportOpen, setExportOpen] = useState(false);

    // Global keyboard listener for Undo, Redo, Delete
    useEffect(() => {
        const handleGlobalKeyDown = (e) => {
            if (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA') {
                return;
            }

            const key = e.key.toLowerCase();

            // Undo / Redo
            if (e.ctrlKey) {
                if (key === 'z') {
                    e.preventDefault();
                    undo();
                } else if (key === 'y') {
                    e.preventDefault();
                    redo();
                }
            }

            // Delete selected entities
            if (e.key === 'Delete' || e.key === 'Backspace') {
                e.preventDefault();
                deleteSelected();
            }
        };

        window.addEventListener('keydown', handleGlobalKeyDown);
        return () => window.removeEventListener('keydown', handleGlobalKeyDown);
    }, [undo, redo, deleteSelected]);

    return (
        <div className="flex flex-col h-screen w-screen overflow-hidden bg-bg-primary text-text-primary">
            {/* Header Area */}
            <Header 
                onOpenPresets={() => setPresetsOpen(true)}
                onOpenExport={() => setExportOpen(true)}
            />
            
            {/* Constraint Ribbon shelf */}
            <ConstraintsShelf />
            
            {/* Workspace Area: Sidebar, Viewport, Inspector */}
            <div className="flex flex-1 min-h-0 overflow-hidden relative">
                <Sidebar />
                <Viewport />
                <Inspector />
            </div>

            {/* Modal Panels */}
            <PresetsModal 
                isOpen={presetsOpen} 
                onClose={() => setPresetsOpen(false)} 
            />
            
            <ExportModal 
                isOpen={exportOpen} 
                onClose={() => setExportOpen(false)} 
            />
        </div>
    );
}

export default function App() {
    return (
        <CADProvider>
            <CADAppContent />
        </CADProvider>
    );
}
