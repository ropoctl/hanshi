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

export const getMe = async () => {
    const res = await api.get('/auth/me');
    return res.data.user; // { id, isAdmin }
};

export const getLists = async () => {
    const res = await api.get('/lists');
    return res.data;
};

export const createList = async (formData: FormData) => {
    const res = await api.post('/lists', formData);
    return res.data;
};

export const loadList = async (id: string) => {
    const res = await api.post(`/lists/${id}/load`);
    return res.data;
};

export const deleteList = async (id: string) => {
    const res = await api.delete(`/lists/${id}`);
    return res.data;
};

export const updateList = async (id: string, data: { isPublic?: boolean }) => {
    const res = await api.patch(`/lists/${id}`, data);
    return res.data;
};

export const resetProgress = async () => {
    const res = await api.post('/reset');
    return res.data;
};

export const clearQueue = async () => {
    const res = await api.post('/queue/clear');
    return res.data;
};

export const getAuthToken = async () => {
    const res = await api.get('/auth/token');
    return res.data;
};

export const connectDevice = async (token: string) => {
    const res = await api.post('/auth/connect', { token });
    return res.data;
};
