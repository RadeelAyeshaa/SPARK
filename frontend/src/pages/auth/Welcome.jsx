import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { signIn, resetPassword } from "../../services/authService";
import AuthLayout, { Field, Notice, PrimaryButton } from "../../components/layout/AuthLayout";

function Welcome() {
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (event) => {
    event.preventDefault();
    setError("");
    setMessage("");

    if (!email || !password) {
      setError("Please enter your email and password.");
      return;
    }

    setLoading(true);
    try {
      await signIn(email, password);
      navigate("/dashboard");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    setError("");
    setMessage("");

    if (!email) {
      setError("Enter your email above first, then click Forgot password.");
      return;
    }

    try {
      await resetPassword(email);
      setMessage("Password reset email sent. Please check your inbox.");
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <AuthLayout
      headline="Every child grows at their own pace."
      description="SPARK helps parents notice early signs with a short questionnaire and a play video, so you know when it's worth talking to a specialist."
    >
      <h2 className="font-[family-name:var(--font-display)] text-3xl font-bold tracking-tight text-ink">
        Sign in
      </h2>
      <p className="mt-1.5 text-sm text-muted">Welcome back. Pick up where you left off.</p>

      <form onSubmit={handleLogin} className="mt-8 space-y-5">
        <Field
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <div>
          <Field
            label="Password"
            type="password"
            autoComplete="current-password"
            placeholder="Your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <button
            type="button"
            onClick={handleForgotPassword}
            className="mt-2 text-sm font-semibold text-ink underline decoration-2 underline-offset-4 hover:text-brand-dark"
          >
            Forgot password?
          </button>
        </div>

        <Notice>{error}</Notice>
        <Notice type="success">{message}</Notice>

        <PrimaryButton type="submit" loading={loading} loadingText="Signing in...">
          Sign in
        </PrimaryButton>
      </form>

      <p className="mt-8 border-t-2 border-line pt-6 text-sm text-muted">
        New to SPARK?{" "}
        <Link
          to="/signup"
          className="font-semibold text-ink underline decoration-2 underline-offset-4 hover:text-brand-dark"
        >
          Create an account
        </Link>
      </p>
    </AuthLayout>
  );
}

export default Welcome;
