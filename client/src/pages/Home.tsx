import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { initAuth, uploadFile } from '../api';
import Logo from '../components/Logo';

const Home: React.FC = () => {
    const [uploading, setUploading] = useState(false);
    const navigate = useNavigate();

    useEffect(() => {
        initAuth(); // Just init auth, don't need ID here
    }, []);

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!e.target.files || e.target.files.length === 0) return;

        setUploading(true);
        try {
            const result = await uploadFile(e.target.files[0]);
            navigate(`/loading/${result.jobId}`);
        } catch (error) {
            console.error('Upload failed:', error);
            alert('Upload failed. Please try again.');
        } finally {
            setUploading(false);
        }
    };

    return (
        <div className="card">
            <div style={{ marginBottom: '2rem' }}>
                <Logo style={{ height: '10rem', maxWidth: '100%', display: 'block', margin: '0 auto', filter: 'drop-shadow(0 0 10px rgba(139, 92, 246, 0.3))' }} />
            </div>
            <p style={{ fontSize: '1.2rem', marginBottom: '2rem', opacity: 0.8 }}>
                Upload your character list to start your magical journey!
            </p>

            <div style={{ marginBottom: '2rem' }}>
                <label className="file-upload-label">
                    {uploading ? 'Uploading...' : 'Choose Text File'}
                    <input
                        type="file"
                        accept=".txt"
                        onChange={handleFileUpload}
                        disabled={uploading}
                    />
                </label>
            </div>

            <button
                className="btn"
                onClick={() => navigate('/practice')}
                style={{ marginTop: '1rem' }}
            >
                Start Practice
            </button>

            <div style={{ marginTop: '3rem', borderTop: '1px solid var(--glass-border)', paddingTop: '2rem' }}>
                <p style={{ marginBottom: '1rem', opacity: 0.7 }}>Or load all existing characters:</p>
                <button
                    className="btn"
                    style={{ background: 'var(--secondary-color)', fontSize: '0.9rem' }}
                    onClick={async () => {
                        if (confirm('Add all cached characters to your study list?')) {
                            try {
                                const res = await fetch('/api/library/load-all', { method: 'POST' });
                                const data = await res.json();
                                alert(`Added ${data.added} new characters!`);
                            } catch (e) {
                                console.error(e);
                                alert('Failed to load characters.');
                            }
                        }
                    }}
                >
                    Load All Cached Characters
                </button>
            </div>
        </div>
    );
};

export default Home;
