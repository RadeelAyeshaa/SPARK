import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { supabase } from "../../services/supabaseClient";
import { calculateAgeInMonths } from "../../utilis/ageUtils";
import { BackLink, Card, DISPLAY, Field, Notice, PrimaryButton } from "../../components/ui";

function AddChild() {
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const ageInMonths = dateOfBirth ? calculateAgeInMonths(dateOfBirth) : null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    if (!name.trim() || !dateOfBirth) {
      setError("Please enter your child's name and date of birth.");
      return;
    }

    const selectedDate = new Date(`${dateOfBirth}T00:00:00`);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (selectedDate > today) {
      setError("Date of birth cannot be in the future.");
      return;
    }

    if (ageInMonths < 12 || ageInMonths > 36) {
      setError("SPARK currently supports children aged 12 to 36 months.");
      return;
    }

    setLoading(true);
    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!user) {
        navigate("/");
        return;
      }

      const { error: insertError } = await supabase.from("children").insert({
        user_id: user.id,
        name: name.trim(),
        date_of_birth: dateOfBirth,
      });
      if (insertError) throw insertError;

      navigate("/dashboard");
    } catch (err) {
      setError(err.message || "Unable to save child information.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="mx-auto max-w-xl px-5 py-10 lg:py-14">
      <BackLink onClick={() => navigate("/dashboard")}>Back to dashboard</BackLink>

      <Card>
        <h1 className={`${DISPLAY} text-3xl font-bold tracking-tight text-ink`}>Add a child</h1>
        <p className="mt-2 text-sm leading-6 text-muted">
          We only need a first name and date of birth. The questions and checks are adjusted to your
          child's age.
        </p>

        <form onSubmit={handleSubmit} className="mt-8 space-y-5">
          <Field
            label="Child's first name"
            placeholder="e.g. Ali"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />

          <Field
            label="Date of birth"
            type="date"
            max={new Date().toISOString().split("T")[0]}
            value={dateOfBirth}
            onChange={(e) => setDateOfBirth(e.target.value)}
            hint={
              ageInMonths !== null && ageInMonths >= 0
                ? `${ageInMonths} months old. SPARK supports 12–36 months.`
                : "SPARK supports children aged 12–36 months."
            }
            required
          />

          <Notice>{error}</Notice>

          <PrimaryButton type="submit" loading={loading} loadingText="Saving...">
            Save child
          </PrimaryButton>
        </form>
      </Card>
    </section>
  );
}

export default AddChild;
