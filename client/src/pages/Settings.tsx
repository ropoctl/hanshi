import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { getAuthToken } from '../api';
import Logo from '../components/Logo';

const Settings: React.FC = () => {
    const navigate = useNavigate();
    const [token, setToken] = useState<string | null>(null);
    const [expiresAt, setExpiresAt] = useState<number | null>(null);

    const handleGenerateQR = async () => {
        try {
            const data = await getAuthToken();
            setToken(data.token);
            setExpiresAt(data.expiresAt);
        } catch (error) {
            console.error('Failed to generate token:', error);
            alert('Failed to generate QR code.');
        }
    };

    const connectUrl = token ? `${window.location.origin}/connect?token=${token}` : '';

    return (
        <div className="app-container">
            <div className="header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
                <button onClick={() => navigate('/')} className="btn-icon" aria-label="Back">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M19 12H5M12 19l-7-7 7-7" />
                    </svg>
                </button>
                <Logo style={{ height: '3rem' }} />
                <div style={{ width: '3rem' }}></div>
            </div>

            <div className="card" style={{ marginTop: '2rem', padding: '2rem' }}>
                <h2 className="text-xl font-bold mb-4">Settings</h2>

                <div className="mb-8">
                    <h3 className="text-lg font-semibold mb-2">Connect Another Device</h3>
                    <p className="opacity-70 mb-4">
                        Scan the QR code below with another device to instantly log in to this account.
                    </p>

                    {!token ? (
                        <button onClick={handleGenerateQR} className="btn-primary">
                            Generate QR Code
                        </button>
                    ) : (
                        <div className="flex flex-col items-center">
                            <div className="bg-white p-4 rounded-lg mb-4">
                                <QRCodeSVG value={connectUrl} size={256} />
                            </div>
                            <p className="text-sm opacity-60 mb-2">
                                Expires in {Math.ceil((expiresAt! - Date.now()) / 1000 / 60)} minutes
                            </p>
                            <p className="text-xs opacity-40 break-all text-center max-w-xs">
                                {connectUrl}
                            </p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default Settings;
