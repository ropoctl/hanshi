import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { connectDevice } from '../api';
import Logo from '../components/Logo';

const Connect: React.FC = () => {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const token = searchParams.get('token');
    const [status, setStatus] = useState<'connecting' | 'success' | 'error'>('connecting');
    const [errorMsg, setErrorMsg] = useState('');

    useEffect(() => {
        if (!token) {
            setStatus('error');
            setErrorMsg('No token provided.');
            return;
        }

        const connect = async () => {
            try {
                await connectDevice(token);
                setStatus('success');
                setTimeout(() => {
                    navigate('/');
                }, 2000);
            } catch (error: any) {
                console.error('Connection failed:', error);
                setStatus('error');
                setErrorMsg(error.response?.data?.error || 'Failed to connect.');
            }
        };

        connect();
    }, [token, navigate]);

    return (
        <div className="app-container flex flex-col items-center justify-center h-screen">
            <Logo style={{ height: '8rem', marginBottom: '2rem' }} />

            <div className="card p-8 text-center">
                {status === 'connecting' && (
                    <div>
                        <h2 className="text-xl font-bold mb-2">Connecting...</h2>
                        <p className="opacity-70">Verifying your secure link.</p>
                    </div>
                )}

                {status === 'success' && (
                    <div>
                        <h2 className="text-xl font-bold mb-2 text-green-400">Connected!</h2>
                        <p className="opacity-70">Redirecting to your dashboard...</p>
                    </div>
                )}

                {status === 'error' && (
                    <div>
                        <h2 className="text-xl font-bold mb-2 text-red-400">Connection Failed</h2>
                        <p className="opacity-70 mb-4">{errorMsg}</p>
                        <button onClick={() => navigate('/')} className="btn-secondary">
                            Go Home
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Connect;
