import React from 'react';
import { useNavigate } from 'react-router-dom';
import Logo from '../components/Logo';

const Home: React.FC = () => {
    const navigate = useNavigate();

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

                <button onClick={() => navigate('/lists')} className="btn-secondary" style={{ width: '100%' }}>
                    Manage Word Lists
                </button>
            </div>
        </div>
    );
};

export default Home;
