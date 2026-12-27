import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { signUp } from "../../services/authService";
import AuthLayout, { Field, Notice, PrimaryButton } from "../../components/layout/AuthLayout";

function Signup() {
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSignup = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!email || !password || !confirmPassword) {
      setError("Please complete all fields.");
      return;
    }
    if (password.length < 6) {
      setError("Your password must be at least 6 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const data = await signUp(email, password);
      if (data?.user && !data?.session) {
        setSuccess("Your account has been created. Please check your email to verify your account.");
      } else {
        navigate("/dashboard");
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      headline="Start with one small step."
      description="Create a free account to add your child, answer ten quick questions and record a short play video. It takes about ten minutes."
    >
      <h2 className="font-[family-name:var(--font-display)] text-3xl font-bold tracking-tight text-ink">
        Create your account
      </h2>
      <p className="mt-1.5 text-sm text-muted">You only need an email and a password.</p>

      <form onSubmit={handleSignup} className="mt-8 space-y-5">
        <Field
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <Field
          label="Password"
          type="password"
          autoComplete="new-password"
          placeholder="Create a password"
          hint="At least 6 characters."
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <Field
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          placeholder="Type it again"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          required
        />

        <Notice>{error}</Notice>
        <Notice type="success">{success}</Notice>

        <PrimaryButton type="submit" loading={loading} loadingText="Creating account...">
          Create account
        </PrimaryButton>
      </form>

      <p className="mt-8 border-t-2 border-line pt-6 text-sm text-muted">
        Already have an account?{" "}
        <Link
          to="/"
          className="font-semibold text-ink underline decoration-2 underline-offset-4 hover:text-brand-dark"
        >
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}

export default Signup;
