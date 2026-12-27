import { apiClient } from '../core/api.client.js';

export const questionService = {
  // New feature start
  async getQuestions({ search, mine, answeredByMe } = {}) {
    const response = await apiClient.get('/api/questions', {
      params: {
        search: search || undefined,
        mine: mine || undefined,
        answeredByMe: answeredByMe || undefined,
      },
    });
    return response.data;
  },
  // New feature end
  async getSingleQuestion(questionHash) {
    const response = await apiClient.get(`/api/questions/${questionHash}`);
    return response.data;
  },
  async createQuestion(payload) {
    const response = await apiClient.post('/api/questions', payload);
    return response.data;
  },
  async updateQuestion(questionHash, payload) {
    const response = await apiClient.patch(`/api/questions/${questionHash}`, payload);
    return response.data;
  },
  async searchQuestionsSemantic(query, k = 5) {
    const response = await apiClient.get('/api/questions/search', {
      params: { query, k },
    });
    return response.data;
  },
  async getSimilarQuestions(questionHash, k = 5) {
    const response = await apiClient.get(
      `/api/questions/${questionHash}/similar`,
      { params: { k } },
    );
    return response.data;
  },
  async generateQuestionDraftCoach(payload) {
    const response = await apiClient.post('/api/questions/draft-coach', payload, {
      timeout: 120000,
    });
    return response.data;
  },
  async assessAnswerFit(questionHash, answerText) {
    const response = await apiClient.post(
      `/api/questions/${questionHash}/answer-fit`,
      { answerText },
    );
    return response.data;
  },
};
