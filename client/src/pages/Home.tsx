import React from 'react';
import { useNavigate } from 'react-router-dom';
import Logo from '../components/Logo';

import { clearQueue } from '../api';

const Home: React.FC = () => {
    const navigate = useNavigate();

    const handleClearQueue = async () => {
        if (confirm('Clear active reviews? Your progress history will be saved, and you can resume later by reloading your lists.')) {
            try {
                await clearQueue();
                alert('Queue cleared.');
            } catch (error) {
                console.error('Failed to clear queue:', error);
                alert('Failed to clear queue.');
            }
        }
    };

    return (
        <div className="app-container">
            <Logo style={{ height: '10rem', maxWidth: '100%', display: 'block', margin: '0 auto', filter: 'drop-shadow(0 0 10px rgba(139, 92, 246, 0.3))' }} />
            <div className="card" style={{ marginTop: '2rem', padding: '3rem' }}>
                <p className="text-xl mb-8 opacity-80">
                    Ready to continue your journey?
                </p>

                <button onClick={() => navigate('/practice')} className="btn-primary" style={{ fontSize: '1.5rem', padding: '1rem 3rem', width: '100%', marginBottom: '1rem' }}>
                    Start Practice
                </button>

                <button onClick={() => navigate('/lists')} className="btn-secondary" style={{ width: '100%', marginBottom: '1rem' }}>
                    Manage Word Lists
                </button>

                <button onClick={handleClearQueue} className="btn-secondary" style={{ width: '100%', opacity: 0.8, marginBottom: '1rem' }}>
                    Clear Active Reviews
                </button>

                <button onClick={() => navigate('/settings')} className="btn-secondary" style={{ width: '100%', opacity: 0.6 }}>
                    Settings
                </button>
            </div>
        </div>
    );
};

export default Home;
