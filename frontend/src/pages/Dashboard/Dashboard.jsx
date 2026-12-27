import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { BookOpen, BrainCircuit, LibraryBig, PenSquare } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { questionService } from "../../services/question/question.service";
import QuestionCard from "../../components/QuestionCard/QuestionCard";
import styles from "./Dashboard.module.css";

// New feature start
const QUESTIONS_PER_PAGE = 5;
// New feature end

export default function Dashboard() {
  const { user } = useAuth();
  const { searchQuery = "" } = useOutletContext() || {};
  const [questions, setQuestions] = useState([]);
  const [allQuestions, setAllQuestions] = useState([]);
  const [answeredByMeQuestions, setAnsweredByMeQuestions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchMode, setSearchMode] = useState("keyword"); // "keyword" | "semantic"
  const [isSemanticLoading, setIsSemanticLoading] = useState(false);
  const [semanticError, setSemanticError] = useState("");
  // New feature start
  const [currentPage, setCurrentPage] = useState(1);
  const [activeFilter, setActiveFilter] = useState("all");
  // New feature end

  const firstName = user?.firstName?.trim();
  const welcomeLine = firstName
    ? `Good to see you, ${firstName}.`
    : "Good to see you.";

  const loadSearch = useCallback(async search => {
    setIsLoading(true);
    setError("");
    setSearchMode("keyword");
    setSemanticError("");
    try {
      const response = await questionService.getQuestions({ search: search.trim() });
      setQuestions(response.data || []);
    } catch (err) {
      setError(err.response?.data?.msg || err.response?.data?.message || "Unable to load questions.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  const runSemanticSearch = useCallback(async query => {
    setIsSemanticLoading(true);
    setSemanticError("");
    setSearchMode("semantic");
    try {
      const response = await questionService.searchQuestionsSemantic(query.trim(), 10);
      setQuestions(response.data || []);
    } catch (err) {
      setSemanticError(
        err.response?.data?.msg ||
          err.response?.data?.message ||
          "Semantic search failed. Try again or refine your keywords.",
      );
    } finally {
      setIsSemanticLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      questionService.getQuestions(),
      questionService.getQuestions({ answeredByMe: true }),
    ])
      .then(([allResponse, answeredByMeResponse]) => {
        if (!mounted) return;
        const all = allResponse.data || [];
        setAllQuestions(all);
        setQuestions(all);
        setAnsweredByMeQuestions(answeredByMeResponse.data || []);
      })
      .catch(err => {
        if (mounted) {
          setError(err.response?.data?.msg || err.response?.data?.message || "Unable to load questions.");
        }
      })
      .finally(() => mounted && setIsLoading(false));
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      // Reset to the full feed whenever the search bar is cleared.
      setQuestions(allQuestions);
      setSearchMode("keyword");
      setSemanticError("");
      setError("");
      return;
    }
    const timeout = window.setTimeout(() => {
      loadSearch(searchQuery);
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [searchQuery, loadSearch, allQuestions]);

  // New feature start
  useEffect(() => {
    setCurrentPage(1);
  }, [questions, searchQuery, activeFilter]);
  // New feature end

  const stats = useMemo(() => ({
    questions: allQuestions.length,
    replies: allQuestions.reduce((total, question) => total + Number(question.answerCount || 0), 0),
    unanswered: allQuestions.filter(question => Number(question.answerCount || 0) === 0).length,
    yours: answeredByMeQuestions.length,
  }), [allQuestions, answeredByMeQuestions]);

  const hasSearched = searchQuery.trim().length > 0;
  const showSemanticButton =
    hasSearched &&
    searchMode === "keyword" &&
    !isLoading &&
    !error &&
    questions.length === 0;
  const isSemanticActive = searchMode === "semantic";

  // New feature start
  const filteredQuestions = useMemo(() => {
    if (activeFilter === "replied") {
      return questions.filter(question => Number(question.answerCount || 0) > 0);
    }
    if (activeFilter === "unanswered") {
      return questions.filter(question => Number(question.answerCount || 0) === 0);
    }
    if (activeFilter === "yours") {
      const answeredQuestionIds = new Set(
        answeredByMeQuestions.map(question => question.id),
      );
      return questions.filter(question => answeredQuestionIds.has(question.id));
    }
    return questions;
  }, [activeFilter, answeredByMeQuestions, questions]);

  const filterHeading = {
    all: "All Questions",
    replied: "Answered Questions",
    unanswered: "Unanswered Questions",
    yours: "Questions You've Answered",
  }[activeFilter];

  const totalPages = Math.ceil(filteredQuestions.length / QUESTIONS_PER_PAGE);
  const safeCurrentPage = Math.min(currentPage, Math.max(totalPages, 1));
  const startIndex = (safeCurrentPage - 1) * QUESTIONS_PER_PAGE;
  const currentQuestions = filteredQuestions.slice(
    startIndex,
    startIndex + QUESTIONS_PER_PAGE,
  );
  const showingStart = filteredQuestions.length === 0 ? 0 : startIndex + 1;
  const showingEnd = Math.min(
    startIndex + QUESTIONS_PER_PAGE,
    filteredQuestions.length,
  );
  // New feature end

  return (
    <div className={styles.page}>
      <section className={`${styles.welcomeCard} ${hasSearched ? styles.filtersOnly : ""}`}>
        {!hasSearched && (
          <>
            <p className={styles.eyebrow}>Forum home</p>
            <h2>{welcomeLine}</h2>
            <p className={styles.subtitle}>
              Start a topic, revisit your own threads, or skim the live feed. Search above works from any page once you are back on Home.
            </p>

            <div className={styles.quickActions}>
              <Link className={styles.quickAction} to="/questions/ask">
                <span className={styles.quickAction__icon}><PenSquare size={20} /></span>
                <span><strong>New question</strong><small>Share context, errors, and what you already tried</small></span>
              </Link>
              <Link className={styles.quickAction} to="/my-questions">
                <span className={styles.quickAction__icon}><LibraryBig size={20} /></span>
                <span><strong>Your topics</strong><small>Filtered list of threads you authored</small></span>
              </Link>
              <Link className={styles.quickAction} to="/rag-documents">
                <span className={styles.quickAction__icon}><BookOpen size={20} /></span>
                <span><strong>Knowledge base</strong><small>Course library, uploads, and retrieval-backed context</small></span>
              </Link>
            </div>

            <p className={styles.feedNote}>
              Figures below describe the newest threads in this feed (up to 100 from the API).
            </p>
          </>
        )}

        {/* New feature start */}
        <div className={styles.stats}>
          <button
            type="button"
            className={`${styles.statButton} ${activeFilter === "all" ? styles.statButtonActive : ""}`}
            onClick={() => setActiveFilter("all")}
            aria-pressed={activeFilter === "all"}
          >
            <span>All Questions</span><strong>{stats.questions}</strong>
          </button>
          <button
            type="button"
            className={`${styles.statButton} ${activeFilter === "replied" ? styles.statButtonActive : ""}`}
            onClick={() => setActiveFilter("replied")}
            aria-pressed={activeFilter === "replied"}
          >
            <span>Replies</span><strong>{stats.replies}</strong>
          </button>
          <button
            type="button"
            className={`${styles.statButton} ${activeFilter === "unanswered" ? styles.statButtonActive : ""}`}
            onClick={() => setActiveFilter("unanswered")}
            aria-pressed={activeFilter === "unanswered"}
          >
            <span>Unanswered</span><strong>{stats.unanswered}</strong>
          </button>
          <button
            type="button"
            className={`${styles.statButton} ${activeFilter === "yours" ? styles.statButtonActive : ""}`}
            onClick={() => setActiveFilter("yours")}
            aria-pressed={activeFilter === "yours"}
          >
            <span>Yours</span><strong>{stats.yours}</strong>
          </button>
        </div>
        {/* New feature end */}
      </section>

      <section className={styles.feedCard}>
        <header className={styles.feedHeader}>
          <div>
            <h3>Discussion feed</h3>
            <p>
              {hasSearched
                ? `${filterHeading} for "${searchQuery.trim()}"`
                : filterHeading}
            </p>
          </div>
          {isSemanticActive && (
            <span className={styles.semanticBadge}><BrainCircuit size={12} /> AI search</span>
          )}
          {!isSemanticActive && (
            <button type="button" className={styles.sortButton}>Newest threads</button>
          )}
        </header>

        {isLoading && <p className={styles.state}>Loading questions...</p>}
        {error && <p className={styles.error} role="alert">{error}</p>}
        {semanticError && <p className={styles.error} role="alert">{semanticError}</p>}
        {!isLoading && !error && !semanticError && filteredQuestions.length === 0 && (
          <div className={styles.empty}>
            <h3>No questions found</h3>
            <p>
              {questions.length === 0
                ? "Try a different search or ask the community a question."
                : `No ${filterHeading.toLowerCase()} match this view.`}
            </p>
            {showSemanticButton && (
              <button
                type="button"
                className={styles.semanticButton}
                onClick={() => runSemanticSearch(searchQuery)}
                disabled={isSemanticLoading}
              >
                <BrainCircuit size={16} />
                {isSemanticLoading ? "Searching..." : "Try AI semantic search"}
              </button>
            )}
            {!showSemanticButton && <Link to="/questions/ask">Ask a question</Link>}
          </div>
        )}
        {!isLoading && filteredQuestions.length > 0 && (
          <>
            <div className={styles.questionList}>
              {currentQuestions.map(question => (
                <QuestionCard
                  key={question.id || question.questionHash}
                  question={question}
                  isYours={Number(question.author?.id) === Number(user?.id)}
                />
              ))}
            </div>

            {/* New feature start */}
            <div className={styles.pagination}>
              <p className={styles.questionsCount}>
                Showing {showingStart}-{showingEnd} of {filteredQuestions.length} questions
              </p>
              <div className={styles.paginationControls}>
                <button
                  type="button"
                  className={styles.paginationButton}
                  onClick={() => setCurrentPage(page => Math.max(page - 1, 1))}
                  disabled={safeCurrentPage === 1}
                >
                  Back
                </button>
                <span className={styles.pageIndicator}>
                  Page {safeCurrentPage} of {totalPages}
                </span>
                <button
                  type="button"
                  className={styles.paginationButton}
                  onClick={() =>
                    setCurrentPage(page => Math.min(page + 1, totalPages))
                  }
                  disabled={safeCurrentPage === totalPages}
                >
                  Next
                </button>
              </div>
            </div>
            {/* New feature end */}
          </>
        )}
      </section>
    </div>
  );
}
