import axios from 'axios';

const api = axios.create({
    baseURL: '/api',
});

export const initAuth = async () => {
    const res = await api.post('/auth/init');
    return res.data;
};

export const uploadFile = async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await api.post('/upload', formData);
    return res.data; // { jobId, count }
};

export const getJobProgress = async (jobId: string) => {
    const res = await api.get(`/upload/progress/${jobId}`);
    return res.data; // { processed, total, status }
};

export const getReviewItems = async () => {
    const res = await api.get('/review');
    return res.data;
};

export const submitReview = async (char: string, grade: number, type: 'read' | 'write') => {
    const res = await api.post('/review', { char, grade, type });
    return res.data;
};
