import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, ArrowLeft, CalendarDays, UserRound } from "lucide-react";

import { supabase } from "../../services/supabaseClient";
import AuthLayout from "../../components/layout/AuthLayout";

import familyIllustration from "../../assets/illustrations/welcome-family.png";

function AddChild() {

  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);


  const handleSubmit = async (event) => {

    event.preventDefault();

    setError("");

    if (!name.trim() || !dateOfBirth) {

      setError(
        "Please enter your child's name and date of birth."
      );

      return;
    }

    setLoading(true);

    try {

      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) {
        throw userError;
      }

      if (!user) {

        navigate("/");

        return;

      }


      const { error: insertError } = await supabase
        .from("children")
        .insert({
          user_id: user.id,
          name: name.trim(),
          date_of_birth: dateOfBirth,
        });


      if (insertError) {
        throw insertError;
      }


      navigate("/dashboard");

    } catch (err) {

      setError(err.message);

    } finally {

      setLoading(false);

    }

  };


  return (

    <AuthLayout

      title="Every child"

      highlight="matters."

      description="Add your child's basic information to create their personal SPARK screening profile."

      illustration={familyIllustration}

      showBackButton={true}

    >

      <div className="w-full max-w-[470px] rounded-[34px] border border-white bg-white p-8 shadow-[0_25px_70px_rgba(55,80,120,0.12)] sm:p-10">


        {/* ICON */}

        <div className="mb-6 flex justify-center">

          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#EEF5FF]">

            <UserRound
              size={34}
              strokeWidth={1.8}
              className="text-[#6E9BE5]"
            />

          </div>

        </div>


        {/* TITLE */}

        <div className="text-center">

          <h2 className="font-[Poppins] text-3xl font-bold text-[#243B67]">
            Child information
          </h2>

          <p className="mt-2 text-sm leading-6 text-[#7A889E]">
            Tell us a little about the child
            <br />
            you're screening.
          </p>

        </div>


        {/* FORM */}

        <form
          onSubmit={handleSubmit}
          className="mt-8 space-y-5"
        >


          {/* NAME */}

          <div>

            <label className="mb-2 block text-sm font-bold text-[#354B70]">
              Child's name
            </label>

            <div className="relative">

              <UserRound
                size={19}
                className="absolute left-4 top-1/2 -translate-y-1/2 text-[#7A9AC4]"
              />

              <input
                type="text"
                placeholder="Enter child's name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-14 w-full rounded-2xl border border-[#DCE5F0] bg-[#FAFCFF] pl-12 pr-4 text-sm text-[#243B67] outline-none transition placeholder:text-[#A1ADBD] focus:border-[#76A8E5] focus:ring-4 focus:ring-[#EAF4FF]"
              />

            </div>

          </div>


          {/* DATE */}

          <div>

            <label className="mb-2 block text-sm font-bold text-[#354B70]">
              Date of birth
            </label>

            <div className="relative">

              <CalendarDays
                size={19}
                className="absolute left-4 top-1/2 -translate-y-1/2 text-[#7A9AC4]"
              />

              <input
                type="date"
                value={dateOfBirth}
                onChange={(e) =>
                  setDateOfBirth(e.target.value)
                }
                className="h-14 w-full rounded-2xl border border-[#DCE5F0] bg-[#FAFCFF] pl-12 pr-4 text-sm text-[#243B67] outline-none transition focus:border-[#76A8E5] focus:ring-4 focus:ring-[#EAF4FF]"
              />

            </div>

          </div>


          {/* ERROR */}

          {error && (

            <div className="rounded-2xl bg-[#FFF1F1] px-4 py-3 text-center text-sm font-medium text-red-500">

              {error}

            </div>

          )}


          {/* BUTTON */}

          <button
            type="submit"
            disabled={loading}
            className="flex h-14 w-full items-center justify-center gap-3 rounded-full bg-[#4E8DE3] text-base font-bold text-white shadow-[0_10px_25px_rgba(78,141,227,0.25)] transition hover:bg-[#397CCF] disabled:cursor-not-allowed disabled:opacity-60"
          >

            {loading
              ? "Saving..."
              : "Continue"
            }

            {!loading && <ArrowRight size={19} />}

          </button>


          {/* BACK */}

          <button
            type="button"
            onClick={() => navigate("/dashboard")}
            className="flex w-full items-center justify-center gap-2 text-sm font-bold text-[#66809F] hover:text-[#397CCF]"
          >

            <ArrowLeft size={16} />

            Back to dashboard

          </button>

        </form>

      </div>

    </AuthLayout>

  );
}

export default AddChild;