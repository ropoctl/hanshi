import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { getJobProgress } from '../api';

const Loading: React.FC = () => {
    const { jobId } = useParams<{ jobId: string }>();
    const navigate = useNavigate();
    const location = useLocation();
    const [progress, setProgress] = useState({ processed: 0, total: 0, status: 'pending' });

    useEffect(() => {
        if (!jobId) return;

        const query = new URLSearchParams(location.search);
        const redirectPath = query.get('redirect') || '/practice';

        const interval = setInterval(async () => {
            try {
                const data = await getJobProgress(jobId);
                setProgress(data);

                if (data.status === 'completed') {
                    clearInterval(interval);
                    setTimeout(() => navigate(redirectPath), 1000);
                } else if (data.status === 'failed') {
                    clearInterval(interval);
                    alert('Processing failed!');
                    navigate('/');
                }
            } catch (error) {
                console.error('Error polling progress:', error);
            }
        }, 1000);

        return () => clearInterval(interval);
    }, [jobId, navigate, location.search]);

    const percentage = progress.total > 0 ? (progress.processed / progress.total) * 100 : 0;

    return (
        <div className="card">
            <h1>Summoning Characters...</h1>
            <p style={{ fontSize: '1.2rem', marginBottom: '1rem' }}>
                {progress.processed} / {progress.total} characters processed
            </p>

            <div className="progress-bar-container">
                <div
                    className="progress-bar-fill"
                    style={{ width: `${percentage}%` }}
                />
            </div>

            <p style={{ marginTop: '1rem', opacity: 0.7 }}>
                Please wait while we fetch magical meanings...
            </p>
        </div>
    );
};

export default Loading;
