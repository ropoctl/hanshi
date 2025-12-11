import React, { useEffect, useState } from 'react';
import { getLists, createList, loadList, deleteList, updateList, getMe } from '../api';
import { useNavigate } from 'react-router-dom';

interface WordList {
    id: string;
    name: string;
    description: string;
    count: number;
    isPublic: boolean;
    owner_id: string;
}

interface User {
    id: string;
    isAdmin: boolean;
}

const Lists: React.FC = () => {
    const navigate = useNavigate();
    const [lists, setLists] = useState<WordList[]>([]);
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);

    // Form State
    const [name, setName] = useState('');
    const [desc, setDesc] = useState('');
    const [text, setText] = useState('');
    const [file, setFile] = useState<File | null>(null);
    const [isPublic, setIsPublic] = useState(false);
    const [creating, setCreating] = useState(false);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        try {
            const [listsData, userData] = await Promise.all([getLists(), getMe()]);
            setLists(listsData);
            setUser(userData);
        } catch (error) {
            console.error('Failed to load data', error);
        } finally {
            setLoading(false);
        }
    };

    const [activeJobId, setActiveJobId] = useState<string | null>(null);
    const [progress, setProgress] = useState({ processed: 0, total: 0 });

    useEffect(() => {
        if (!activeJobId) return;

        const interval = setInterval(async () => {
            try {
                const res = await fetch(`/api/upload/progress/${activeJobId}`);
                const data = await res.json();
                setProgress({ processed: data.processed, total: data.total });

                if (data.status === 'completed' || data.status === 'failed') {
                    clearInterval(interval);
                    setActiveJobId(null);
                    loadData(); // Refresh counts
                    if (data.status === 'completed') alert('Processing complete!');
                }
            } catch (e) {
                console.error(e);
            }
        }, 1000);

        return () => clearInterval(interval);
    }, [activeJobId]);

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!text && !file) {
            alert('Please provide either text or a file.');
            return;
        }

        setCreating(true);
        try {
            const formData = new FormData();
            formData.append('name', name);
            formData.append('description', desc);
            formData.append('text', text);
            if (file) formData.append('file', file);
            if (isPublic) formData.append('isPublic', 'true');

            const res = await createList(formData);

            // Reset form
            setName('');
            setDesc('');
            setText('');
            setFile(null);
            setIsPublic(false);

            if (res.jobId) {
                setActiveJobId(res.jobId);
                await loadData();
            } else {
                await loadData();
                alert('List created successfully!');
            }
        } catch (error) {
            console.error(error);
            alert('Failed to create list');
        } finally {
            setCreating(false);
        }
    };

    const handleLoad = async (id: string) => {
        if (!confirm('Add these words to your library?')) return;
        try {
            const res = await loadList(id);
            alert(`Added ${res.added} new characters to your library!`);
        } catch (error) {
            alert('Failed to load list');
        }
    };

    if (loading) return <div className="p-8 text-center">Loading...</div>;

    return (
        <div className="app-container">
            <header style={{ marginBottom: '2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <button onClick={() => navigate('/')} className="btn-secondary">← Back</button>
                <h1 style={{ margin: 0, background: 'linear-gradient(to right, #c084fc, #db2777)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
                    Word Lists
                </h1>
                <div style={{ width: '80px' }}></div>
            </header>

            {/* Create List Section */}
            <div className="card" style={{ marginBottom: '3rem', textAlign: 'left' }}>
                <h2 style={{ fontSize: '1.5rem', marginBottom: '1.5rem', fontWeight: 'bold' }}>Create New List</h2>
                <form onSubmit={handleCreate}>
                    <div className="form-group">
                        <label className="form-label">List Name</label>
                        <input
                            type="text"
                            value={name}
                            onChange={e => setName(e.target.value)}
                            className="input-field"
                            placeholder="e.g., HSK Level 1"
                            required
                        />
                    </div>
                    <div className="form-group">
                        <label className="form-label">Description</label>
                        <input
                            type="text"
                            value={desc}
                            onChange={e => setDesc(e.target.value)}
                            className="input-field"
                            placeholder="Optional description..."
                        />
                    </div>
                    <div className="form-group">
                        <label className="form-label">Paste Chinese Text OR Upload File</label>
                        <textarea
                            value={text}
                            onChange={e => setText(e.target.value)}
                            className="textarea-field"
                            placeholder="Paste text here..."
                            style={{ marginBottom: '1rem' }}
                        />

                        <div style={{ position: 'relative', overflow: 'hidden', display: 'inline-block' }}>
                            <input
                                type="file"
                                accept=".txt"
                                onChange={e => setFile(e.target.files?.[0] || null)}
                                id="list-file"
                                style={{ display: 'none' }}
                            />
                            <label
                                htmlFor="list-file"
                                className="btn-secondary"
                                style={{ padding: '0.5rem 1rem', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                            >
                                <span>{file ? file.name : 'Choose Text File'}</span>
                                {file && <span onClick={(e) => { e.preventDefault(); setFile(null); }} style={{ opacity: 0.7, marginLeft: '0.5rem' }}>✕</span>}
                            </label>
                        </div>
                    </div>

                    {user?.isAdmin && (
                        <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <input
                                type="checkbox"
                                id="isPublic"
                                checked={isPublic}
                                onChange={e => setIsPublic(e.target.checked)}
                                style={{ width: '1.2rem', height: '1.2rem', accentColor: '#a78bfa' }}
                            />
                            <label htmlFor="isPublic" style={{ cursor: 'pointer' }}>Make Public (Admin)</label>
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={creating}
                        className="btn-primary"
                        style={{ width: '100%', marginTop: '1rem' }}
                    >
                        {creating ? 'Creating...' : 'Create List'}
                    </button>
                </form>
            </div>

            {/* Available Lists */}
            <h2 style={{ fontSize: '1.5rem', marginBottom: '1.5rem', textAlign: 'left', fontWeight: 'bold' }}>Available Lists</h2>
            <div className="list-grid">
                {lists.map(list => (
                    <div key={list.id} className="list-card" style={{ textAlign: 'left' }}>
                        <div style={{ position: 'absolute', top: '1.5rem', right: '1.5rem', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.5rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                {user && list.owner_id === user.id ? (
                                    <>
                                        <button
                                            onClick={async () => {
                                                try {
                                                    await updateList(list.id, { isPublic: !list.isPublic });
                                                    loadData();
                                                } catch (e) {
                                                    alert('Failed to update list visibility');
                                                }
                                            }}
                                            style={{
                                                background: 'none',
                                                border: 'none',
                                                cursor: 'pointer',
                                                fontSize: '0.8rem',
                                                opacity: 0.7,
                                                textDecoration: 'underline',
                                                marginRight: '0.5rem'
                                            }}
                                        >
                                            {list.isPublic ? 'Make Private' : 'Make Public'}
                                        </button>
                                        {list.isPublic ? (
                                            <span className="badge badge-public">Public</span>
                                        ) : (
                                            <span className="badge badge-private">Private</span>
                                        )}
                                    </>
                                ) : (
                                    <span className="badge" style={{ background: 'rgba(255, 255, 255, 0.1)', color: 'var(--text-color)', border: '1px solid rgba(255, 255, 255, 0.2)' }}>
                                        Community
                                    </span>
                                )}
                            </div>
                        </div>

                        <h3 style={{ fontSize: '1.25rem', fontWeight: 'bold', marginBottom: '0.5rem', paddingRight: '8rem' }}>{list.name}</h3>
                        <p style={{ opacity: 0.7, fontSize: '0.9rem', marginBottom: '1rem', minHeight: '1.4em' }}>
                            {list.description || 'No description'}
                        </p>

                        <div className="list-meta">
                            <span className="char-count">
                                {list.count} chars
                            </span>
                            <div style={{ display: 'flex', gap: '0.5rem' }}>
                                {user && list.owner_id === user.id && (
                                    <button
                                        onClick={async () => {
                                            if (!confirm('Are you sure you want to delete this list?')) return;
                                            try {
                                                await deleteList(list.id);
                                                loadData();
                                            } catch (e) {
                                                alert('Failed to delete list');
                                            }
                                        }}
                                        className="btn-secondary"
                                        style={{ padding: '0.4rem 0.8rem', fontSize: '0.9rem', color: '#ef4444', borderColor: 'rgba(239, 68, 68, 0.3)' }}
                                    >
                                        Delete
                                    </button>
                                )}
                                <button
                                    onClick={() => handleLoad(list.id)}
                                    className="btn-secondary"
                                    style={{ padding: '0.4rem 1rem', fontSize: '0.9rem' }}
                                >
                                    Load List
                                </button>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default Lists;
