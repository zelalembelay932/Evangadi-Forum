/**
 * Route map: public pages live outside `Layout`; forum tools use `Layout` + `ProtectedRoute`.
 * Add new `<Route>` entries here, then wire navigation in `Sidebar.jsx` and
 * `Layout.jsx` (`getTitle` / `getSubtitle`) so the shell stays in sync.
 *
 * Protected feature pages are lazy-loaded so the public landing route does not
 * download the dashboard, question editor, or RAG screens on its first visit.
 */
import React, { Suspense, lazy } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./contexts/AuthContext";
import Layout from "./components/Layout/Layout.jsx";
import ProtectedRoute from "./components/ProtectedRoute/ProtectedRoute";
import Landing from "./pages/Landing/Landing";

const Auth = lazy(() => import("./pages/Auth/Auth"));
const Dashboard = lazy(() => import("./pages/Dashboard/Dashboard.jsx"));
const PostQuestion = lazy(() => import("./pages/PostQuestion/PostQuestion.jsx"));
const QuestionDetail = lazy(() => import("./pages/QuestionDetail/QuestionDetail.jsx"));
const MyQuestions = lazy(() => import("./pages/MyQuestions/MyQuestions.jsx"));
const RagDocuments = lazy(() => import("./pages/RagDocuments/RagDocuments.jsx"));
const ResetPassword = lazy(() => import("./pages/ResetPassword/ResetPassword.jsx"));

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense fallback={<main role="status" aria-live="polite">Loading page...</main>}>
          <Routes>
            {/* Public routes */}
            <Route path="/" element={<Landing />} />
            <Route path="/auth" element={<Auth />} />
            <Route
              path="/reset-password/:token"
              element={<ResetPassword />}
            />

            {/* Protected routes with Layout */}
            <Route element={<Layout />}>
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <Dashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/questions/ask"
                element={
                  <ProtectedRoute>
                    <PostQuestion />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/my-questions"
                element={
                  <ProtectedRoute>
                    <MyQuestions />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/questions/:questionHash"
                element={
                  <ProtectedRoute>
                    <QuestionDetail />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/rag-documents"
                element={
                  <ProtectedRoute>
                    <RagDocuments />
                  </ProtectedRoute>
                }
              />
            </Route>

            {/* Catch-all redirect */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
