import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Eye, EyeOff, MessageSquare } from "lucide-react";
import { authService } from "../../services/auth/auth.service.js";
import styles from "./ResetPassword.module.css";

export default function ResetPassword() {
  const { token } = useParams();
  const navigate = useNavigate();
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // New feature start
  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!token) {
      setError("This reset link is invalid.");
      return;
    }
    if (!newPassword.trim()) {
      setError("New password is required.");
      return;
    }
    if (newPassword.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const response = await authService.resetPassword(token, newPassword);
      setSuccess(
        response.message ||
          "Password reset successfully. You can now sign in.",
      );
    } catch (err) {
      setError(
        err.message ||
          "This reset link is invalid or has expired. Please request a new one.",
      );
    } finally {
      setLoading(false);
    }
  };
  // New feature end

  return (
    <main className={styles.reset}>
      <section className={styles.reset__card}>
        <div className={styles.reset__brand}>
          <MessageSquare size={22} aria-hidden />
          <span>Evangadi Forum</span>
        </div>
        <h1 className={styles.reset__title}>Choose a new password</h1>
        <p className={styles.reset__subtitle}>
          Enter and confirm a new password for your account.
        </p>

        <form className={styles.reset__form} onSubmit={handleSubmit}>
          <div className={styles.reset__field}>
            <label htmlFor="newPassword">New password</label>
            <div className={styles.reset__passwordWrap}>
              <input
                id="newPassword"
                type={showPassword ? "text" : "password"}
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                placeholder="At least 6 characters"
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <div className={styles.reset__field}>
            <label htmlFor="confirmPassword">Confirm password</label>
            <input
              id="confirmPassword"
              type={showPassword ? "text" : "password"}
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Re-enter your password"
            />
          </div>

          {error && <div className={styles.reset__error}>{error}</div>}
          {success && (
            <div className={styles.reset__success}>{success}</div>
          )}

          {!success && (
            <button
              className={styles.reset__submit}
              type="submit"
              disabled={loading}
            >
              {loading ? "Resetting..." : "Reset Password"}
            </button>
          )}

          {success && (
            <button
              className={styles.reset__submit}
              type="button"
              onClick={() => navigate("/auth")}
            >
              Return to Sign In
            </button>
          )}
        </form>
      </section>
    </main>
  );
}
