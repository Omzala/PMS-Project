import axios from "axios";

let authToken = null;

const api = axios.create({
  baseURL: process.env.REACT_APP_API_URL || "https://apibackend.kanan.co/api",
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 900000,
});

const setAuthorizationHeader = (token) => {
  authToken = token || null;
  if (authToken) {
    api.defaults.headers.common.Authorization = `Bearer ${authToken}`;
  } else {
    delete api.defaults.headers.common.Authorization;
  }
};

export const setAuthToken = (token) => {
  setAuthorizationHeader(token);
};

export const clearAuthData = () => {
  setAuthorizationHeader(null);
  localStorage.removeItem("pms_token");
  localStorage.removeItem("pms_user");
  localStorage.removeItem("token");
  localStorage.removeItem("user");
};

const handleUnauthorized = () => {
  clearAuthData();
  if (window.location.pathname !== "/signin") {
    window.location.replace("/signin");
  }
};

api.interceptors.request.use(
  (config) => {
    if (authToken) {
      config.headers.Authorization = `Bearer ${authToken}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      handleUnauthorized();
    }
    return Promise.reject(error);
  }
);

export const handleAPIError = (error) => {
  if (error.response) {
    return error.response.data.message || "Server error";
  } else if (error.request) {
    return "Network error - could not reach server.";
  } else {
    return "Unexpected error. Please try again.";
  }
};

export const authAPI = {
  signIn: (data) => api.post("/auth/signin", data),
  signUp: (data) => api.post("/auth/signup", data),
  forgotPassword: (data) => api.post("/auth/forgot-password", data),
  resetPassword: (data) => api.post("/auth/reset-password", data),
};

export const userAPI = {
  getProfile: () => api.get("/users/profile"),
  updateProfile: (data) => api.put("/users/profile", data),
  getByDepartment: (departmentId) => api.get(`/users/department/${departmentId}`),
  getNamesByDepartment: (departmentId) => api.get(`/users/department/${departmentId}/names`),
  delete: (userId) => api.delete(`/users/${userId}`),
  list: (params = {}) => api.get("/users", { params }),
  getNameByEmail: (email) => api.get(`/users/email/${encodeURIComponent(email)}`),
};

export const roleAPI = {
  list: () => api.get("/roles"),
  getById: (roleId) => api.get(`/roles/${roleId}`),
};

export const kraAPI = {
  list: () => api.get("/kra"),
  byDepartment: (departmentId) => api.get(`/kra/department/${departmentId}`),
  create: (payload) => api.post("/kra", payload),
  update: (kraId, payload) => api.put(`/kra/${kraId}`, payload),
};

export const assignmentAPI = {
  create: (payload) => api.post("/assignments", payload),
  listByDepartment: (departmentId) => api.get(`/assignments/department/${departmentId}`),
  listMine: () => api.get("/assignments/mine"),
  update: (assignmentId, payload) => api.put(`/assignments/${assignmentId}`, payload),
  remove: (assignmentId) => api.delete(`/assignments/${assignmentId}`),
};

export const notificationsAPI = {
  listHod: () => api.get("/notifications/hod"),
  listAdmin: () => api.get("/notifications/admin"),
  listEmployee: () => api.get("/notifications/employee"),
  markRead: (notificationIds) =>
    api.post("/notifications/read", {
      notificationIds: (Array.isArray(notificationIds) ? notificationIds : [notificationIds]).filter(Boolean),
    }),
  markUnread: (notificationIds) =>
    api.post("/notifications/unread", {
      notificationIds: (Array.isArray(notificationIds) ? notificationIds : [notificationIds]).filter(Boolean),
    }),
};

export const taskAPI = {
  list: (filters = {}) => api.get("/tasks", { params: filters }),
  byUser: (userId) =>
    api.get("/tasks", {
      params: {
        assignedTo: userId,
      },
    }),
  get: (id) => api.get(`/tasks/${id}`),
  create: (taskData) => api.post("/tasks", taskData),
  update: (id, taskData) => api.put(`/tasks/${id}`, taskData),
  delete: (id) => api.delete(`/tasks/${id}`),
  startTimer: (id) => api.post(`/tasks/${id}/timer/start`),
  pauseTimer: (id, payload) => api.post(`/tasks/${id}/timer/pause`, payload),
  stopTimer: (id, payload) => api.post(`/tasks/${id}/timer/stop`, payload),
  approve: (id) => api.post(`/tasks/${id}/approve`),
  reassign: (id, payload) => api.post(`/tasks/${id}/reassign`, payload),
  review: (id, payload) => api.post(`/tasks/${id}/review`, payload),
};

export const kpiAPI = {
  list: (params = {}) => api.get("/kpi", { params }),
  get: (id) => api.get(`/kpi/${id}`),
  create: (data) => api.post("/kpi", data),
  byKra: (kraId, extraParams = {}) =>
    api.get("/kpi", {
      params: {
        kraId,
        ...extraParams,
      },
    }),
  update: (kpiId, payload) => api.put(`/kpi/${kpiId}`, payload),
};

export const taskDueDateHistoryAPI = {
  log: (payload) => api.post('/task-due-history', payload),
  latest: (taskId) => api.get(`/task-due-history/${taskId}/latest`),
};

export const reviewAPI = {
  getTemplates: () => api.get('/reviews/templates'),
  createEmployeeReview: (payload) => api.post('/reviews', payload),
  listMine: () => api.get('/reviews/mine'),
  listByStage: (stageKey, params = {}) => api.get(`/reviews/stage/${stageKey}`, { params }),
  listCompleted: (params = {}) => api.get('/reviews/completed', { params }),
  getById: (id) => api.get(`/reviews/${id}`),
  submitStage: (id, payload) => api.post(`/reviews/${id}/submit`, payload),
  downloadPdf: (id) => api.get(`/reviews/${id}/pdf`, { responseType: 'blob' }),
  assignStageReviewer: (reviewId, stageKey, payload) =>
    api.patch(`/reviews/${reviewId}/stage/${stageKey}/assign`, payload),
  initiateReviewCycle: (payload) => api.post('/reviews/initiate', payload),
};

export const departmentAPI = {
  list: () => api.get('/departments'),
};

export default api;
